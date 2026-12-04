-- Administrative access only. This does not define lead ownership, allocation,
-- exclusive territories, sales, billing or notifications.
create table public.lead_access_audit (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid not null,
 lead_id uuid not null,
 professional_id uuid not null,
 action text not null check (action in ('granted','revoked')),
 occurred_at timestamptz not null default now()
);
alter table public.lead_access_audit enable row level security;
revoke all on public.lead_access_audit from public, anon, authenticated;
grant all on public.lead_access_audit to service_role;

create schema if not exists render_lead_admin_private;
revoke all on schema render_lead_admin_private from public, anon, authenticated;
grant usage on schema render_lead_admin_private to authenticated;

-- Invoked only inside the narrowly scoped implementations. The admin role is
-- checked against the database at the time of each action, not user metadata.
create function render_lead_admin_private.require_admin() returns uuid
language plpgsql security invoker set search_path = '' as $$
declare actor uuid := auth.uid();
begin
 if actor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not exists (
  select 1 from public.user_roles where user_id=actor and role='admin'
 ) then raise exception 'Admin access requires an authorized multi-factor session' using errcode='42501'; end if;
 return actor;
end $$;
revoke all on function render_lead_admin_private.require_admin() from public, anon, authenticated;

create function render_lead_admin_private.list_leads() returns table(id uuid, lead_type text, city text, state text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
 perform render_lead_admin_private.require_admin();
 return query select l.id,l.lead_type,l.city,l.state,l.created_at from public.leads l order by l.created_at desc,l.id desc limit 100;
end $$;
create function render_lead_admin_private.list_professionals() returns table(user_id uuid, display_name text, email text, roles text[])
language plpgsql stable security definer set search_path = '' as $$
begin
 perform render_lead_admin_private.require_admin();
 return query select r.user_id,coalesce(nullif(trim(p.display_name),''),'Render member'),u.email::text,array_agg(r.role order by r.role)
 from public.user_roles r join auth.users u on u.id=r.user_id left join public.profiles p on p.user_id=r.user_id
 where r.role in ('lender','realtor') group by r.user_id,p.display_name,u.email order by 2,1 limit 100;
end $$;
create function render_lead_admin_private.list_access(p_lead uuid) returns table(user_id uuid, display_name text, email text, granted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
 perform render_lead_admin_private.require_admin();
 if p_lead is null or not exists(select 1 from public.leads where id=p_lead) then raise exception 'Lead unavailable' using errcode='22023'; end if;
 return query select a.user_id,coalesce(nullif(trim(p.display_name),''),'Render member'),u.email::text,a.granted_at
 from public.lead_access a join auth.users u on u.id=a.user_id left join public.profiles p on p.user_id=a.user_id
 where a.lead_id=p_lead and a.revoked_at is null order by a.granted_at desc,a.user_id limit 100;
end $$;
create function render_lead_admin_private.list_audit(p_lead uuid) returns table(actor_id uuid, actor_name text, professional_id uuid, professional_name text, action text, occurred_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
 perform render_lead_admin_private.require_admin();
 if p_lead is null or not exists(select 1 from public.leads where id=p_lead) then raise exception 'Lead unavailable' using errcode='22023'; end if;
 return query select a.actor_id,coalesce(nullif(trim(actor.display_name),''),'Admin'),a.professional_id,
 coalesce(nullif(trim(professional.display_name),''),'Render member'),a.action,a.occurred_at from public.lead_access_audit a
 left join public.profiles actor on actor.user_id=a.actor_id
 left join public.profiles professional on professional.user_id=a.professional_id
 where a.lead_id=p_lead order by a.occurred_at desc,a.id desc limit 100;
end $$;
create function render_lead_admin_private.change_access(p_lead uuid,p_professional uuid,p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := render_lead_admin_private.require_admin(); changed uuid;
begin
 -- Serialize a mutation against removal of the acting admin role.
 perform 1 from public.user_roles where user_id=actor and role='admin' for share;
 if not found then raise exception 'Admin access requires an authorized multi-factor session' using errcode='42501'; end if;
 if p_lead is null or p_professional is null or p_action is null or p_action not in ('grant','revoke')
    or not exists(select 1 from public.leads where id=p_lead) then
  raise exception 'Unable to change lead access' using errcode='22023';
 end if;
 if p_action='grant' then
  perform 1 from public.user_roles where user_id=p_professional and role in ('realtor','lender') for share;
  if not found then
   raise exception 'Unable to change lead access' using errcode='42501';
  end if;
  insert into public.lead_access as a(lead_id,user_id,granted_at,revoked_at) values(p_lead,p_professional,now(),null)
  on conflict (lead_id,user_id) do update set granted_at=now(),revoked_at=null where a.revoked_at is not null
  returning a.user_id into changed;
 else
  update public.lead_access set revoked_at=now() where lead_id=p_lead and user_id=p_professional and revoked_at is null
  returning user_id into changed;
 end if;
 if changed is null then raise exception 'Lead access was not changed' using errcode='22023'; end if;
 insert into public.lead_access_audit(actor_id,lead_id,professional_id,action)
 values(actor,p_lead,p_professional,case when p_action='grant' then 'granted' else 'revoked' end);
end $$;

-- The privileged functions are private; public RPCs remain security invoker.
create function public.admin_access_leads() returns table(id uuid, lead_type text, city text, state text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_lead_admin_private.list_leads() $$;
create function public.admin_access_professionals() returns table(user_id uuid, display_name text, email text, roles text[])
language sql stable security invoker set search_path = '' as $$ select * from render_lead_admin_private.list_professionals() $$;
create function public.admin_lead_access(p_lead uuid) returns table(user_id uuid, display_name text, email text, granted_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_lead_admin_private.list_access(p_lead) $$;
create function public.admin_lead_access_audit(p_lead uuid) returns table(actor_id uuid, actor_name text, professional_id uuid, professional_name text, action text, occurred_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_lead_admin_private.list_audit(p_lead) $$;
create function public.admin_change_lead_access(p_lead uuid,p_professional uuid,p_action text) returns void
language sql security invoker set search_path = '' as $$ select render_lead_admin_private.change_access(p_lead,p_professional,p_action) $$;
revoke all on function render_lead_admin_private.list_leads(),render_lead_admin_private.list_professionals(),render_lead_admin_private.list_access(uuid),render_lead_admin_private.list_audit(uuid),render_lead_admin_private.change_access(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.admin_access_leads(),public.admin_access_professionals(),public.admin_lead_access(uuid),public.admin_lead_access_audit(uuid),public.admin_change_lead_access(uuid,uuid,text) from public,anon,authenticated;
grant execute on function render_lead_admin_private.list_leads(),render_lead_admin_private.list_professionals(),render_lead_admin_private.list_access(uuid),render_lead_admin_private.list_audit(uuid),render_lead_admin_private.change_access(uuid,uuid,text) to authenticated;
grant execute on function public.admin_access_leads(),public.admin_access_professionals(),public.admin_lead_access(uuid),public.admin_lead_access_audit(uuid),public.admin_change_lead_access(uuid,uuid,text) to authenticated;
