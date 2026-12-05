-- Commercial package records and explicit routing policy. No charge is made.
-- Default routing is off; source scope and activation require an MFA admin.
create table public.territory_packages (
 id uuid primary key default gen_random_uuid(),
 name text not null check(char_length(trim(name)) between 1 and 120),
 lender_id uuid not null references auth.users(id) on delete restrict,
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now()
);
alter table public.territory_grants add column package_id uuid references public.territory_packages(id) on delete restrict;
create index territory_grants_package_idx on public.territory_grants(package_id) where package_id is not null;
alter table public.territory_packages enable row level security;
revoke all on public.territory_packages from public,anon,authenticated,service_role;

create table public.territory_routing_policy (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 source_scope text not null default 'render_inquiries' check(source_scope in ('render_inquiries','all_unowned')),
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id) on delete restrict
);
insert into public.territory_routing_policy(singleton) values(true);
create table public.territory_routing_policy_audit (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null references auth.users(id),
 enabled boolean not null, source_scope text not null, occurred_at timestamptz not null default now()
);
create table public.territory_lead_routes (
 lead_id uuid primary key references public.leads(id) on delete restrict,
 grant_id uuid not null references public.territory_grants(id) on delete restrict,
 lender_id uuid not null references auth.users(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,
 source_scope text not null, routed_at timestamptz not null default now()
);
create index territory_lead_routes_grant_idx on public.territory_lead_routes(grant_id);
create index territory_lead_routes_lender_idx on public.territory_lead_routes(lender_id);
alter table public.territory_routing_policy enable row level security;
alter table public.territory_routing_policy_audit enable row level security;
alter table public.territory_lead_routes enable row level security;
revoke all on public.territory_routing_policy, public.territory_routing_policy_audit, public.territory_lead_routes from public,anon,authenticated,service_role;

create function render_territory_private.grant_package(p_name text,p_lender uuid,p_zips text[],p_start timestamptz,p_end timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_territory_private.require_admin(); result uuid; zip text; territory uuid; grant_id uuid;
begin
 if p_name is null or char_length(trim(p_name)) not between 1 and 120 or p_lender is null
  or p_zips is null or cardinality(p_zips) not between 1 and 200 or array_ndims(p_zips)<>1
  or exists(select 1 from unnest(p_zips) z where z is null or z !~ '^[0-9]{5}$')
  or (select count(distinct z) from unnest(p_zips) z)<>cardinality(p_zips)
  or p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_start>=p_end then
  raise exception 'Invalid territory package' using errcode='22023';
 end if;
 perform 1 from public.user_roles where user_id=p_lender and role='lender' for share;
 if not found then raise exception 'Lender unavailable' using errcode='42501'; end if;
 insert into public.territory_packages(name,lender_id,created_by) values(trim(p_name),p_lender,actor) returning id into result;
 -- Sorted locks plus existing exclusion constraints make a package all-or-nothing.
 for zip in select z from unnest(p_zips) z order by z loop
  select t.id into territory from public.territories t where t.postal_code=zip and t.exclusive for share;
  if not found then raise exception 'Every ZIP must be an existing exclusive territory' using errcode='22023'; end if;
  grant_id:=render_territory_private.grant_territory(territory,p_lender,p_start,p_end);
  update public.territory_grants set package_id=result where id=grant_id;
 end loop;
 return result;
end $$;
create function render_territory_private.packages()
returns table(id uuid,name text,lender_name text,postal_codes text[],starts_at timestamptz,ends_at timestamptz,active_grants bigint,total_grants bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 perform render_territory_private.check_admin();
 return query select p.id,p.name,coalesce(nullif(trim(u.display_name),''),'Render member'),array_agg(t.postal_code order by t.postal_code),min(g.starts_at),max(g.ends_at),
  count(*) filter(where g.revoked_at is null and g.starts_at<=now() and g.ends_at>now()),count(*)
 from public.territory_packages p join public.territory_grants g on g.package_id=p.id
 join public.territories t on t.id=g.territory_id left join public.profiles u on u.user_id=p.lender_id
 group by p.id,u.display_name order by p.created_at desc,p.id limit 100;
end $$;
create function render_territory_private.revoke_package(p_package uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_territory_private.require_admin(); item uuid;
begin
 perform 1 from public.territory_packages where id=p_package for update;
 if not found then raise exception 'Package unavailable' using errcode='22023'; end if;
 for item in select g.id from public.territory_grants g where g.package_id=p_package and g.revoked_at is null order by g.territory_id,g.id for update loop
  perform render_territory_private.revoke_territory(item);
 end loop;
end $$;
create function render_territory_private.routing_policy() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform render_territory_private.check_admin();
 return (select jsonb_build_object('enabled',p.enabled,'source_scope',p.source_scope,'updated_at',p.updated_at) from public.territory_routing_policy p where singleton);
end $$;
create function render_territory_private.save_routing_policy(p_enabled boolean,p_source_scope text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_territory_private.require_admin();
begin
 if p_enabled is null or p_source_scope is null or p_source_scope not in ('render_inquiries','all_unowned') then raise exception 'Invalid routing policy' using errcode='22023'; end if;
 update public.territory_routing_policy set enabled=p_enabled,source_scope=p_source_scope,updated_at=now(),updated_by=actor where singleton;
 insert into public.territory_routing_policy_audit(actor_id,enabled,source_scope) values(actor,p_enabled,p_source_scope);
end $$;

-- Called by MFA-admin RPC or reviewed inquiry conversion. Existing ownership
-- is never reassigned. Territory rights do not disclose consumer contact data.
create function render_territory_private.route_lead(p_lead uuid,p_apply boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_territory_private.require_admin(); item public.leads%rowtype;
 policy public.territory_routing_policy%rowtype; grant_row public.territory_grants%rowtype;
 received_at timestamptz; source_is_render boolean; owner_id uuid; lender_name text;
begin
 select l.* into item from public.leads l where l.id=p_lead for update;
 if not found then raise exception 'Lead unavailable' using errcode='22023'; end if;
 select w.lender_id into owner_id from public.lead_workflow_owners w where w.lead_id=p_lead;
 if owner_id is not null then return jsonb_build_object('status','already_owned'); end if;
 if item.status<>'new' then return jsonb_build_object('status','review_required'); end if;
 select p.* into policy from public.territory_routing_policy p where singleton for share;
 select i.created_at into received_at from public.inquiry_lead_conversions c join public.consumer_inquiries i on i.id=c.inquiry_id where c.lead_id=p_lead;
 source_is_render:=found;
 if policy.source_scope='render_inquiries' and not source_is_render then return jsonb_build_object('status','outside_scope'); end if;
 received_at:=coalesce(received_at,item.created_at);
 if item.postal_code is null or item.postal_code !~ '^[0-9]{5}(-[0-9]{4})?$' then return jsonb_build_object('status','missing_zip'); end if;
 select g.* into grant_row from public.territories t join public.territory_grants g on g.territory_id=t.id
 where t.postal_code=left(item.postal_code,5) and t.exclusive and g.exclusive
  and g.revoked_at is null and g.starts_at<=received_at and g.ends_at>received_at
  and g.starts_at<=clock_timestamp() and g.ends_at>clock_timestamp()
 order by g.id limit 1 for share of t,g;
 if not found then return jsonb_build_object('status','no_active_owner'); end if;
 perform 1 from public.user_roles where user_id=grant_row.lender_id and role='lender' for share;
 if not found then return jsonb_build_object('status','owner_ineligible'); end if;
 select coalesce(nullif(trim(p.display_name),''),'Render member') into lender_name from public.profiles p where p.user_id=grant_row.lender_id;
 if not p_apply or not policy.enabled then return jsonb_build_object('status',case when policy.enabled then 'ready' else 'disabled' end,'lender_name',coalesce(lender_name,'Render member'),'postal_code',left(item.postal_code,5)); end if;
 -- Recheck after any waits; an expired grant cannot be applied.
 if grant_row.ends_at<=clock_timestamp() then return jsonb_build_object('status','no_active_owner'); end if;
 perform render_lead_workflow_private.allocate(p_lead,grant_row.lender_id);
 insert into public.territory_lead_routes(lead_id,grant_id,lender_id,actor_id,source_scope) values(p_lead,grant_row.id,grant_row.lender_id,actor,policy.source_scope);
 return jsonb_build_object('status','routed','lender_name',coalesce(lender_name,'Render member'),'postal_code',left(item.postal_code,5));
end $$;

create or replace function render_inquiry_review_private.convert_inquiry(p_inquiry uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_territory_private.require_admin(); item public.consumer_inquiries%rowtype; result_id uuid;
begin
 if p_inquiry is null then raise exception 'Inquiry unavailable' using errcode='22023'; end if;
 select i.* into item from public.consumer_inquiries i where i.id=p_inquiry for update;
 if not found then raise exception 'Inquiry unavailable' using errcode='22023'; end if;
 select c.lead_id into result_id from public.inquiry_lead_conversions c where c.inquiry_id=item.id;
 if result_id is not null then return result_id; end if;
 insert into public.leads(lead_type,city,state,postal_code) values(item.kind,item.city,item.state,item.postal_code) returning id into result_id;
 insert into public.inquiry_lead_conversions(inquiry_id,lead_id,converted_by) values(item.id,result_id,actor);
 perform render_territory_private.route_lead(result_id,true);
 return result_id;
end $$;

create function public.admin_grant_territory_package(p_name text,p_lender uuid,p_zips text[],p_start timestamptz,p_end timestamptz) returns uuid language sql security invoker set search_path='' as $$ select render_territory_private.grant_package(p_name,p_lender,p_zips,p_start,p_end) $$;
create function public.admin_territory_packages() returns table(id uuid,name text,lender_name text,postal_codes text[],starts_at timestamptz,ends_at timestamptz,active_grants bigint,total_grants bigint) language sql stable security invoker set search_path='' as $$ select * from render_territory_private.packages() $$;
create function public.admin_revoke_territory_package(p_package uuid) returns void language sql security invoker set search_path='' as $$ select render_territory_private.revoke_package(p_package) $$;
create function public.admin_territory_routing_policy() returns jsonb language sql stable security invoker set search_path='' as $$ select render_territory_private.routing_policy() $$;
create function public.admin_save_territory_routing_policy(p_enabled boolean,p_source_scope text) returns void language sql security invoker set search_path='' as $$ select render_territory_private.save_routing_policy(p_enabled,p_source_scope) $$;
create function public.admin_preview_territory_route(p_lead uuid) returns jsonb language sql security invoker set search_path='' as $$ select render_territory_private.route_lead(p_lead,false) $$;
create function public.admin_route_lead_by_territory(p_lead uuid) returns jsonb language sql security invoker set search_path='' as $$ select render_territory_private.route_lead(p_lead,true) $$;

revoke all on function render_territory_private.grant_package(text,uuid,text[],timestamptz,timestamptz),render_territory_private.packages(),render_territory_private.revoke_package(uuid),render_territory_private.routing_policy(),render_territory_private.save_routing_policy(boolean,text),render_territory_private.route_lead(uuid,boolean) from public,anon,authenticated,service_role;
revoke all on function public.admin_grant_territory_package(text,uuid,text[],timestamptz,timestamptz),public.admin_territory_packages(),public.admin_revoke_territory_package(uuid),public.admin_territory_routing_policy(),public.admin_save_territory_routing_policy(boolean,text),public.admin_preview_territory_route(uuid),public.admin_route_lead_by_territory(uuid) from public,anon,authenticated,service_role;
grant execute on function render_territory_private.grant_package(text,uuid,text[],timestamptz,timestamptz),render_territory_private.packages(),render_territory_private.revoke_package(uuid),render_territory_private.routing_policy(),render_territory_private.save_routing_policy(boolean,text),render_territory_private.route_lead(uuid,boolean) to authenticated;
grant execute on function public.admin_grant_territory_package(text,uuid,text[],timestamptz,timestamptz),public.admin_territory_packages(),public.admin_revoke_territory_package(uuid),public.admin_territory_routing_policy(),public.admin_save_territory_routing_policy(boolean,text),public.admin_preview_territory_route(uuid),public.admin_route_lead_by_territory(uuid) to authenticated;
