-- Local-only, manually requested provisioning. A target is provisionally one
-- Render user; product ownership, eligibility and billing rules are undecided.
create table public.highlevel_provisioning (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null unique references auth.users(id) on delete restrict,
  requested_by uuid references auth.users(id) on delete set null,
  state text not null default 'requested' check (state in ('requested','processing','active','rejected','reconciliation_required')),
  provider_location_id text unique check (provider_location_id is null or provider_location_id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  attempt_id uuid,
  attempt_count integer not null default 0 check (attempt_count between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((state = 'active') = (provider_location_id is not null)),
  check ((state = 'processing') = (attempt_id is not null))
);
create table public.highlevel_provisioning_audit (
  id uuid primary key default gen_random_uuid(),
  provisioning_id uuid not null references public.highlevel_provisioning(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete set null,
  actor_kind text not null check (actor_kind in ('admin','service')),
  from_state text,
  to_state text not null,
  created_at timestamptz not null default now()
);
create index highlevel_provisioning_audit_record_idx on public.highlevel_provisioning_audit (provisioning_id, created_at);
alter table public.highlevel_provisioning enable row level security;
alter table public.highlevel_provisioning_audit enable row level security;
revoke all on public.highlevel_provisioning, public.highlevel_provisioning_audit from public, anon, authenticated, service_role;

create schema if not exists render_highlevel_private;
revoke all on schema render_highlevel_private from public, anon, authenticated, service_role;
grant usage on schema render_highlevel_private to authenticated, service_role;

create function render_highlevel_private.require_admin() returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or (select auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'Admin access requires an authorized multi-factor session' using errcode = '42501';
  end if;
  perform 1 from public.user_roles r where r.user_id = actor and r.role = 'admin' for update;
  if not found then raise exception 'Admin access requires an authorized multi-factor session' using errcode = '42501'; end if;
  return actor;
end;
$$;
revoke all on function render_highlevel_private.require_admin() from public, anon, authenticated, service_role;

create function render_highlevel_private.request_provisioning(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := render_highlevel_private.require_admin(); item_id uuid;
begin
  if target is null or not exists (select 1 from auth.users where id = target) then
    raise exception 'Unable to request provisioning' using errcode = '42501';
  end if;
  insert into public.highlevel_provisioning(target_user_id, requested_by) values (target, actor) returning id into item_id;
  insert into public.highlevel_provisioning_audit(provisioning_id, actor_id, actor_kind, to_state) values (item_id, actor, 'admin', 'requested');
  return item_id;
exception when unique_violation then raise exception 'Provisioning already exists for this target' using errcode = '23505';
end;
$$;
create function render_highlevel_private.provisioning_queue()
returns table(id uuid, target_user_id uuid, display_name text, email text, state text, provider_location_id text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or (select auth.jwt() ->> 'aal') is distinct from 'aal2' or not exists
    (select 1 from public.user_roles where user_id = actor and role = 'admin') then
    raise exception 'Admin access requires an authorized multi-factor session' using errcode = '42501';
  end if;
  return query select h.id, h.target_user_id,
    coalesce(nullif(pg_catalog.btrim(p.display_name), ''), 'Render member'), u.email::text,
    h.state, h.provider_location_id, h.created_at
    from public.highlevel_provisioning h join auth.users u on u.id = h.target_user_id
    left join public.profiles p on p.user_id = h.target_user_id
    order by h.created_at desc, h.id desc limit 50;
end;
$$;
create function render_highlevel_private.mark_uncertain(provisioning_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := render_highlevel_private.require_admin();
begin
  update public.highlevel_provisioning set state = 'reconciliation_required', attempt_id = null, updated_at = now()
    where id = provisioning_id and state = 'processing';
  if not found then raise exception 'Unable to mark provisioning uncertain' using errcode = '42501'; end if;
  insert into public.highlevel_provisioning_audit(provisioning_id, actor_id, actor_kind, from_state, to_state)
    values (provisioning_id, actor, 'admin', 'processing', 'reconciliation_required');
end;
$$;
-- A manual operator assertion only, after independently checking the provider.
-- "confirmed_absent" blocks automatic retry; no action requeues a record.
create function render_highlevel_private.resolve_uncertain(provisioning_id uuid, resolution text, location_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := render_highlevel_private.require_admin(); next_state text;
begin
  if resolution = 'confirmed_created' and location_id ~ '^[a-zA-Z0-9_-]{1,100}$' then next_state := 'active';
  elsif resolution = 'confirmed_absent' and location_id is null then next_state := 'rejected';
  else raise exception 'Unable to reconcile provisioning' using errcode = '22023'; end if;
  update public.highlevel_provisioning set state = next_state, provider_location_id = location_id, updated_at = now()
    where id = provisioning_id and state = 'reconciliation_required';
  if not found then raise exception 'Unable to reconcile provisioning' using errcode = '42501'; end if;
  insert into public.highlevel_provisioning_audit(provisioning_id, actor_id, actor_kind, from_state, to_state)
    values (provisioning_id, actor, 'admin', 'reconciliation_required', next_state);
end;
$$;

-- Service-only claim and completion. The claim is a single atomic transition;
-- duplicate claims fail and an incomplete claim is never automatically retried.
create function render_highlevel_private.claim_provisioning(provisioning_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare claim uuid := gen_random_uuid();
begin
  update public.highlevel_provisioning set state = 'processing', attempt_id = claim, attempt_count = attempt_count + 1, updated_at = now()
    where id = provisioning_id and state = 'requested' and attempt_count = 0;
  if not found then raise exception 'Unable to claim provisioning' using errcode = '42501'; end if;
  insert into public.highlevel_provisioning_audit(provisioning_id, actor_kind, from_state, to_state)
    values (provisioning_id, 'service', 'requested', 'processing');
  return claim;
end;
$$;
create function render_highlevel_private.complete_provisioning(provisioning_id uuid, claim_id uuid, outcome text, location_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare next_state text;
begin
  if outcome = 'created' and location_id ~ '^[a-zA-Z0-9_-]{1,100}$' then next_state := 'active';
  elsif outcome = 'rejected' and location_id is null then next_state := 'rejected';
  elsif outcome = 'unknown' and location_id is null then next_state := 'reconciliation_required';
  else raise exception 'Invalid provisioning outcome' using errcode = '22023'; end if;
  update public.highlevel_provisioning set state = next_state, attempt_id = null, provider_location_id = location_id, updated_at = now()
    where id = provisioning_id and state = 'processing' and attempt_id = claim_id;
  if not found then raise exception 'Unable to complete provisioning' using errcode = '42501'; end if;
  insert into public.highlevel_provisioning_audit(provisioning_id, actor_kind, from_state, to_state)
    values (provisioning_id, 'service', 'processing', next_state);
end;
$$;

create function public.request_highlevel_provisioning(target uuid) returns uuid
language sql security invoker set search_path = '' as $$ select render_highlevel_private.request_provisioning(target) $$;
create function public.highlevel_provisioning_queue()
returns table(id uuid, target_user_id uuid, display_name text, email text, state text, provider_location_id text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_highlevel_private.provisioning_queue() $$;
create function public.mark_highlevel_uncertain(provisioning_id uuid) returns void
language sql security invoker set search_path = '' as $$ select render_highlevel_private.mark_uncertain(provisioning_id) $$;
create function public.resolve_highlevel_uncertain(provisioning_id uuid, resolution text, location_id text) returns void
language sql security invoker set search_path = '' as $$ select render_highlevel_private.resolve_uncertain(provisioning_id, resolution, location_id) $$;
create function public.claim_highlevel_provisioning(provisioning_id uuid) returns uuid
language sql security invoker set search_path = '' as $$ select render_highlevel_private.claim_provisioning(provisioning_id) $$;
create function public.complete_highlevel_provisioning(provisioning_id uuid, claim_id uuid, outcome text, location_id text) returns void
language sql security invoker set search_path = '' as $$ select render_highlevel_private.complete_provisioning(provisioning_id, claim_id, outcome, location_id) $$;
revoke all on function render_highlevel_private.request_provisioning(uuid), render_highlevel_private.provisioning_queue(), render_highlevel_private.mark_uncertain(uuid), render_highlevel_private.resolve_uncertain(uuid,text,text), render_highlevel_private.claim_provisioning(uuid), render_highlevel_private.complete_provisioning(uuid,uuid,text,text) from public, anon, authenticated, service_role;
revoke all on function public.request_highlevel_provisioning(uuid), public.highlevel_provisioning_queue(), public.mark_highlevel_uncertain(uuid), public.resolve_highlevel_uncertain(uuid,text,text), public.claim_highlevel_provisioning(uuid), public.complete_highlevel_provisioning(uuid,uuid,text,text) from public, anon, authenticated, service_role;
grant execute on function render_highlevel_private.request_provisioning(uuid), render_highlevel_private.provisioning_queue(), render_highlevel_private.mark_uncertain(uuid), render_highlevel_private.resolve_uncertain(uuid,text,text) to authenticated;
grant execute on function public.request_highlevel_provisioning(uuid), public.highlevel_provisioning_queue(), public.mark_highlevel_uncertain(uuid), public.resolve_highlevel_uncertain(uuid,text,text) to authenticated;
grant execute on function render_highlevel_private.claim_provisioning(uuid), render_highlevel_private.complete_provisioning(uuid,uuid,text,text) to service_role;
grant execute on function public.claim_highlevel_provisioning(uuid), public.complete_highlevel_provisioning(uuid,uuid,text,text) to service_role;
