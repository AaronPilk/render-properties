-- Administrative ZIP availability records only. They do not charge money,
-- assign leads, make a pricing decision, or authorize contact disclosure.
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create table public.territories (
 id uuid primary key default gen_random_uuid(),
 postal_code text not null unique check (postal_code ~ '^[0-9]{5}$'),
 name text not null check (char_length(trim(name)) between 1 and 120),
 exclusive boolean not null,
 created_at timestamptz not null default now(),
 unique(id,exclusive)
);
create table public.territory_grants (
 id uuid primary key default gen_random_uuid(),
 territory_id uuid not null,
 exclusive boolean not null,
 lender_id uuid not null references auth.users(id) on delete restrict,
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 revoked_at timestamptz,
 effective_period tstzrange generated always as (
   case when revoked_at is not null and revoked_at <= starts_at then 'empty'::tstzrange
   else tstzrange(starts_at,least(ends_at,coalesce(revoked_at,ends_at)),'[)') end
 ) stored,
 created_at timestamptz not null default now(),
 constraint territory_grant_mode_fkey foreign key(territory_id,exclusive) references public.territories(id,exclusive) on update restrict on delete restrict,
 check (isfinite(starts_at) and isfinite(ends_at) and starts_at < ends_at),
 constraint exclusive_territory_no_overlap exclude using gist (territory_id with =, effective_period with &&) where (exclusive),
 constraint lender_territory_no_overlap exclude using gist (territory_id with =, lender_id with =, effective_period with &&)
);
create index territory_grants_member_idx on public.territory_grants(lender_id,territory_id) where revoked_at is null;
create table public.territory_audit (
 id uuid primary key default gen_random_uuid(),
 territory_id uuid not null references public.territories(id) on delete restrict,
 grant_id uuid references public.territory_grants(id) on delete restrict,
 lender_id uuid references auth.users(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,
 action text not null check(action in ('created','granted','revoked')),
 occurred_at timestamptz not null default now()
);
create index territory_audit_territory_idx on public.territory_audit(territory_id,occurred_at desc,id desc);
alter table public.territories enable row level security;
alter table public.territory_grants enable row level security;
alter table public.territory_audit enable row level security;
revoke all on public.territories,public.territory_grants,public.territory_audit from public,anon,authenticated,service_role;
create policy require_verified_mfa on public.territories as restrictive for all to authenticated using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));
create policy require_verified_mfa on public.territory_grants as restrictive for all to authenticated using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));
create policy require_verified_mfa on public.territory_audit as restrictive for all to authenticated using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));
create schema render_territory_private;
revoke all on schema render_territory_private from public,anon,authenticated,service_role;
grant usage on schema render_territory_private to authenticated;
create function render_territory_private.require_admin() returns uuid
language plpgsql security invoker set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not render_security_private.assurance_satisfied() then raise exception 'Admin access required' using errcode='42501'; end if;
 perform 1 from public.user_roles r where r.user_id=actor and r.role='admin' for share;
 if not found then raise exception 'Admin access required' using errcode='42501'; end if;
 return actor;
end $$;
revoke all on function render_territory_private.require_admin() from public,anon,authenticated,service_role;
create function render_territory_private.check_admin() returns void
language plpgsql stable security invoker set search_path='' as $$
begin
 if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not render_security_private.assurance_satisfied() or not exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='admin') then raise exception 'Admin access required' using errcode='42501'; end if;
end $$;
revoke all on function render_territory_private.check_admin() from public,anon,authenticated,service_role;
create function render_territory_private.create_territory(p_postal_code text,p_name text,p_exclusive boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_territory_private.require_admin(); item uuid;
begin
 if p_postal_code is null or p_postal_code !~ '^[0-9]{5}$' or p_name is null or char_length(trim(p_name)) not between 1 and 120 or p_exclusive is null then raise exception 'Invalid territory' using errcode='22023'; end if;
 insert into public.territories(postal_code,name,exclusive) values(p_postal_code,trim(p_name),p_exclusive) returning id into item;
 insert into public.territory_audit(territory_id,actor_id,action) values(item,actor,'created');
 return item;
end $$;
create function render_territory_private.grant_territory(p_territory uuid,p_lender uuid,p_start timestamptz,p_end timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_territory_private.require_admin(); mode boolean; item uuid;
begin
 if p_territory is null or p_lender is null or p_start is null or p_end is null or not isfinite(p_start) or not isfinite(p_end) or p_start>=p_end then raise exception 'Invalid territory grant' using errcode='22023'; end if;
 select t.exclusive into mode from public.territories t where t.id=p_territory for share;
 if not found then raise exception 'Territory unavailable' using errcode='22023'; end if;
 perform 1 from public.user_roles r where r.user_id=p_lender and r.role='lender' for share;
 if not found then raise exception 'Lender unavailable' using errcode='42501'; end if;
 insert into public.territory_grants(territory_id,exclusive,lender_id,starts_at,ends_at) values(p_territory,mode,p_lender,p_start,p_end) returning id into item;
 insert into public.territory_audit(territory_id,grant_id,lender_id,actor_id,action) values(p_territory,item,p_lender,actor,'granted');
 return item;
end $$;
create function render_territory_private.revoke_territory(p_grant uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_territory_private.require_admin(); item public.territory_grants%rowtype;
begin
 update public.territory_grants g set revoked_at=now() where g.id=p_grant and g.revoked_at is null returning g.* into item;
 if not found then raise exception 'Territory grant unavailable' using errcode='22023'; end if;
 insert into public.territory_audit(territory_id,grant_id,lender_id,actor_id,action) values(item.territory_id,item.id,item.lender_id,actor,'revoked');
end $$;
create function render_territory_private.admin_territories(p_search text) returns table(id uuid,postal_code text,name text,exclusive boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 perform render_territory_private.check_admin();
 if p_search is not null and p_search !~ '^[0-9]{0,5}$' then raise exception 'Invalid ZIP search' using errcode='22023'; end if;
 return query select t.id,t.postal_code,t.name,t.exclusive from public.territories t where p_search is null or t.postal_code like p_search || '%' order by t.postal_code,t.id limit 100;
end $$;
create function render_territory_private.admin_grants(p_territory uuid)
returns table(id uuid,lender_id uuid,display_name text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform render_territory_private.check_admin();
 return query select g.id,g.lender_id,coalesce(nullif(trim(p.display_name),''),'Render member'),g.starts_at,g.ends_at,g.revoked_at
 from public.territory_grants g left join public.profiles p on p.user_id=g.lender_id where g.territory_id=p_territory order by g.created_at desc,g.id limit 100;
end $$;
create function render_territory_private.admin_audit(p_territory uuid)
returns table(actor_id uuid,action text,grant_id uuid,lender_id uuid,occurred_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform render_territory_private.check_admin();
 return query select a.actor_id,a.action,a.grant_id,a.lender_id,a.occurred_at from public.territory_audit a where a.territory_id=p_territory order by a.occurred_at desc,a.id desc limit 100;
end $$;
create function render_territory_private.member_territories()
returns table(postal_code text,name text,exclusive boolean,starts_at timestamptz,ends_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not render_security_private.assurance_satisfied() then raise exception 'Sign in required' using errcode='42501'; end if;
 return query select t.postal_code,t.name,t.exclusive,g.starts_at,g.ends_at from public.territory_grants g join public.territories t on t.id=g.territory_id
 where g.lender_id=auth.uid() and g.revoked_at is null and g.starts_at<=now() and g.ends_at>now()
 and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='lender')
 order by t.postal_code,g.starts_at limit 100;
end $$;
create function public.admin_create_territory(p_postal_code text,p_name text,p_exclusive boolean) returns uuid language sql security invoker set search_path='' as $$ select render_territory_private.create_territory(p_postal_code,p_name,p_exclusive) $$;
create function public.admin_grant_territory(p_territory uuid,p_lender uuid,p_start timestamptz,p_end timestamptz) returns uuid language sql security invoker set search_path='' as $$ select render_territory_private.grant_territory(p_territory,p_lender,p_start,p_end) $$;
create function public.admin_revoke_territory(p_grant uuid) returns void language sql security invoker set search_path='' as $$ select render_territory_private.revoke_territory(p_grant) $$;
create function public.admin_territories(p_search text default null) returns table(id uuid,postal_code text,name text,exclusive boolean) language sql stable security invoker set search_path='' as $$ select * from render_territory_private.admin_territories(p_search) $$;
create function public.admin_territory_grants(p_territory uuid) returns table(id uuid,lender_id uuid,display_name text,starts_at timestamptz,ends_at timestamptz,revoked_at timestamptz) language sql stable security invoker set search_path='' as $$ select * from render_territory_private.admin_grants(p_territory) $$;
create function public.admin_territory_audit(p_territory uuid) returns table(actor_id uuid,action text,grant_id uuid,lender_id uuid,occurred_at timestamptz) language sql stable security invoker set search_path='' as $$ select * from render_territory_private.admin_audit(p_territory) $$;
create function public.member_territories() returns table(postal_code text,name text,exclusive boolean,starts_at timestamptz,ends_at timestamptz) language sql stable security invoker set search_path='' as $$ select * from render_territory_private.member_territories() $$;
revoke all on function render_territory_private.create_territory(text,text,boolean),render_territory_private.grant_territory(uuid,uuid,timestamptz,timestamptz),render_territory_private.revoke_territory(uuid),render_territory_private.admin_territories(text),render_territory_private.admin_grants(uuid),render_territory_private.admin_audit(uuid),render_territory_private.member_territories() from public,anon,authenticated,service_role;
revoke all on function public.admin_create_territory(text,text,boolean),public.admin_grant_territory(uuid,uuid,timestamptz,timestamptz),public.admin_revoke_territory(uuid),public.admin_territories(text),public.admin_territory_grants(uuid),public.admin_territory_audit(uuid),public.member_territories() from public,anon,authenticated,service_role;
grant execute on function render_territory_private.create_territory(text,text,boolean),render_territory_private.grant_territory(uuid,uuid,timestamptz,timestamptz),render_territory_private.revoke_territory(uuid),render_territory_private.admin_territories(text),render_territory_private.admin_grants(uuid),render_territory_private.admin_audit(uuid),render_territory_private.member_territories() to authenticated;
grant execute on function public.admin_create_territory(text,text,boolean),public.admin_grant_territory(uuid,uuid,timestamptz,timestamptz),public.admin_revoke_territory(uuid),public.admin_territories(text),public.admin_territory_grants(uuid),public.admin_territory_audit(uuid),public.member_territories() to authenticated;
