-- Professional access requests only. Approval grants no paid entitlement,
-- organization membership, territory, lead access, or administrative role.
create table public.professional_role_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  requested_role text not null check (requested_role in ('realtor','lender','vendor')),
  status text not null default 'pending' check (status in ('pending','approved','denied')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  check ((status = 'pending' and decided_at is null and decided_by is null)
    or (status in ('approved','denied') and decided_at is not null))
);
create unique index professional_role_requests_one_pending_idx
  on public.professional_role_requests (requester_id) where status = 'pending';
create index professional_role_requests_pending_idx
  on public.professional_role_requests (created_at, id) where status = 'pending';
create table public.professional_role_review_audit (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.professional_role_requests(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  requester_id uuid references auth.users(id) on delete set null,
  requested_role text not null check (requested_role in ('realtor','lender','vendor')),
  decision text not null check (decision in ('approved','denied')),
  created_at timestamptz not null default now(),
  unique (request_id)
);
-- No client table privileges. Only checked RPCs may read/write these tables.
alter table public.professional_role_requests enable row level security;
alter table public.professional_role_review_audit enable row level security;
revoke all on public.professional_role_requests, public.professional_role_review_audit from public, anon, authenticated;

create schema if not exists render_onboarding_private;
revoke all on schema render_onboarding_private from public, anon, authenticated;
grant usage on schema render_onboarding_private to authenticated;

create function render_onboarding_private.request_professional_role(requested_role text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); result_id uuid;
begin
  if actor is null or requested_role is null or requested_role not in ('realtor','lender','vendor') then
    raise exception 'Unable to request this role' using errcode = '42501';
  end if;
  if exists (select 1 from public.user_roles r where r.user_id = actor and r.role = requested_role) then
    raise exception 'Role already granted' using errcode = '23505';
  end if;
  insert into public.professional_role_requests(requester_id, requested_role)
    values (actor, requested_role) returning id into result_id;
  return result_id;
exception when unique_violation then raise exception 'A role request is already pending' using errcode = '23505';
end;
$$;
create function render_onboarding_private.my_professional_role_requests()
returns table(id uuid, requested_role text, status text, created_at timestamptz, decided_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Unable to access role requests' using errcode = '42501'; end if;
  return query select r.id, r.requested_role, r.status, r.created_at, r.decided_at
    from public.professional_role_requests r where r.requester_id = actor
    order by r.created_at desc, r.id desc limit 25;
end;
$$;
create function render_onboarding_private.pending_professional_role_requests()
returns table(id uuid, requester_id uuid, display_name text, requested_role text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or (select auth.jwt() ->> 'aal') is distinct from 'aal2'
    or not exists (select 1 from public.user_roles r where r.user_id = actor and r.role = 'admin') then
    raise exception 'Admin access requires an authorized multi-factor session' using errcode = '42501';
  end if;
  return query select r.id, r.requester_id, coalesce(nullif(trim(p.display_name), ''), 'Render member'), r.requested_role, r.created_at
    from public.professional_role_requests r left join public.profiles p on p.user_id = r.requester_id
    where r.status = 'pending' order by r.created_at, r.id limit 50;
end;
$$;
create function render_onboarding_private.review_professional_role_request(request_id uuid, decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); item public.professional_role_requests%rowtype;
begin
  if actor is null or (select auth.jwt() ->> 'aal') is distinct from 'aal2'
    or decision is null or decision not in ('approved','denied') then
    raise exception 'Unable to review role request' using errcode = '42501';
  end if;
  -- The lock makes concurrent admin-role revocation wait until this decision commits.
  perform 1 from public.user_roles r where r.user_id = actor and r.role = 'admin' for update;
  if not found then raise exception 'Unable to review role request' using errcode = '42501'; end if;
  select r.* into item from public.professional_role_requests r where r.id = request_id for update;
  if not found or item.status <> 'pending' or item.requester_id = actor then
    raise exception 'Unable to review role request' using errcode = '42501';
  end if;
  update public.professional_role_requests set status = decision, decided_by = actor, decided_at = now() where id = item.id;
  if decision = 'approved' then
    insert into public.user_roles(user_id, role) values (item.requester_id, item.requested_role) on conflict do nothing;
  end if;
  insert into public.professional_role_review_audit(request_id, actor_id, requester_id, requested_role, decision)
    values (item.id, actor, item.requester_id, item.requested_role, decision);
end;
$$;

create function public.request_professional_role(requested_role text) returns uuid
language sql security invoker set search_path = '' as $$ select render_onboarding_private.request_professional_role(requested_role) $$;
create function public.my_professional_role_requests()
returns table(id uuid, requested_role text, status text, created_at timestamptz, decided_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_onboarding_private.my_professional_role_requests() $$;
create function public.pending_professional_role_requests()
returns table(id uuid, requester_id uuid, display_name text, requested_role text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_onboarding_private.pending_professional_role_requests() $$;
create function public.review_professional_role_request(request_id uuid, decision text) returns void
language sql security invoker set search_path = '' as $$ select render_onboarding_private.review_professional_role_request(request_id, decision) $$;
revoke all on function render_onboarding_private.request_professional_role(text), render_onboarding_private.my_professional_role_requests(), render_onboarding_private.pending_professional_role_requests(), render_onboarding_private.review_professional_role_request(uuid,text) from public, anon, authenticated;
revoke all on function public.request_professional_role(text), public.my_professional_role_requests(), public.pending_professional_role_requests(), public.review_professional_role_request(uuid,text) from public, anon, authenticated;
grant execute on function render_onboarding_private.request_professional_role(text), render_onboarding_private.my_professional_role_requests(), render_onboarding_private.pending_professional_role_requests(), render_onboarding_private.review_professional_role_request(uuid,text) to authenticated;
grant execute on function public.request_professional_role(text), public.my_professional_role_requests(), public.pending_professional_role_requests(), public.review_professional_role_request(uuid,text) to authenticated;
