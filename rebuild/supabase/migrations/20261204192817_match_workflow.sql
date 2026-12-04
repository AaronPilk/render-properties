-- Local-only provisional workflow. Role assignment remains trusted-server-only.
-- Eligibility, territory, subscriptions and notifications need product decisions.
create table public.matching_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  discoverable boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.matching_preferences enable row level security;
revoke all on public.matching_preferences from public, anon, authenticated;
grant select, insert (user_id, discoverable), update (discoverable) on public.matching_preferences to authenticated;
grant all on public.matching_preferences to service_role;
create policy matching_preferences_read_own on public.matching_preferences for select to authenticated
using (user_id = (select auth.uid()));
create policy matching_preferences_insert_own on public.matching_preferences for insert to authenticated
with check (user_id = (select auth.uid()));
create policy matching_preferences_update_own on public.matching_preferences for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create trigger matching_preferences_set_updated_at before update on public.matching_preferences
for each row execute function public.set_profile_updated_at();

-- Preserve uniqueness in both directions, including concurrent requests.
create unique index matches_active_pair_idx on public.matches
  (least(requester_id, recipient_id), greatest(requester_id, recipient_id))
  where status in ('pending', 'accepted');

-- The non-exposed schema contains the privileged implementations. Narrow
-- public SECURITY INVOKER wrappers provide the RPC surface. Each implementation
-- checks the current identity and uses a fixed empty search_path.
create schema if not exists render_match_private;
revoke all on schema render_match_private from public, anon, authenticated;
grant usage on schema render_match_private to authenticated;
create function render_match_private.match_candidates() returns table(user_id uuid, display_name text, role text)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not exists (select 1 from public.user_roles r where r.user_id = actor and r.role in ('realtor','lender')) then
    raise exception 'Unable to access matching' using errcode = '42501';
  end if;
  return query
    select distinct pref.user_id, coalesce(nullif(trim(p.display_name), ''), 'Render member'), r.role
    from public.matching_preferences pref
    join public.user_roles r on r.user_id = pref.user_id and r.role in ('realtor','lender')
    left join public.profiles p on p.user_id = pref.user_id
    where pref.discoverable and pref.user_id <> actor
      and exists (select 1 from public.user_roles mine where mine.user_id = actor
        and ((mine.role = 'realtor' and r.role = 'lender') or (mine.role = 'lender' and r.role = 'realtor')))
    order by 2, 1 limit 50;
end;
$$;
create function render_match_private.request_match(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); result_id uuid;
begin
  if actor is null or target is null or actor = target or not exists (
    select 1 from public.user_roles mine
    join public.user_roles theirs on theirs.user_id = target
    join public.matching_preferences pref on pref.user_id = target and pref.discoverable
    where mine.user_id = actor and
      ((mine.role = 'realtor' and theirs.role = 'lender') or (mine.role = 'lender' and theirs.role = 'realtor'))
  ) then
    raise exception 'Unable to request this connection' using errcode = '42501';
  end if;
  begin
    insert into public.matches (requester_id, recipient_id, status) values (actor, target, 'pending') returning id into result_id;
  exception when unique_violation then
    raise exception 'Connection already exists or is pending' using errcode = '23505';
  end;
  return result_id;
end;
$$;
create function render_match_private.my_match_connections() returns table(id uuid, counterpart_id uuid, counterpart_name text, direction text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Unable to access matching' using errcode = '42501'; end if;
  return query select m.id, case when m.requester_id = actor then m.recipient_id else m.requester_id end,
    coalesce(nullif(trim(p.display_name), ''), 'Render member'),
    case when m.requester_id = actor then 'sent' else 'received' end, m.status, m.created_at
    from public.matches m
    left join public.profiles p on p.user_id = case when m.requester_id = actor then m.recipient_id else m.requester_id end
    where m.requester_id = actor or m.recipient_id = actor
    order by m.created_at desc limit 50;
end;
$$;
create function render_match_private.respond_to_match(match_id uuid, decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or decision not in ('accepted','declined') or decision is null or not exists (
    select 1 from public.user_roles where user_id = actor and role in ('realtor', 'lender')
  ) then
    raise exception 'Unable to update this connection' using errcode = '42501';
  end if;
  update public.matches set status = decision, updated_at = now()
    where id = match_id and recipient_id = actor and status = 'pending';
  if not found then raise exception 'Unable to update this connection' using errcode = '42501'; end if;
end;
$$;
create function public.match_candidates() returns table(user_id uuid, display_name text, role text)
language sql stable security invoker set search_path = '' as $$ select * from render_match_private.match_candidates() $$;
create function public.request_match(target uuid) returns uuid
language sql security invoker set search_path = '' as $$ select render_match_private.request_match(target) $$;
create function public.my_match_connections() returns table(id uuid, counterpart_id uuid, counterpart_name text, direction text, status text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_match_private.my_match_connections() $$;
create function public.respond_to_match(match_id uuid, decision text) returns void
language sql security invoker set search_path = '' as $$ select render_match_private.respond_to_match(match_id, decision) $$;
revoke all on function render_match_private.match_candidates(), render_match_private.request_match(uuid), render_match_private.my_match_connections(), render_match_private.respond_to_match(uuid, text) from public, anon, authenticated;
revoke all on function public.match_candidates(), public.request_match(uuid), public.my_match_connections(), public.respond_to_match(uuid, text) from public, anon, authenticated;
grant execute on function render_match_private.match_candidates(), render_match_private.request_match(uuid), render_match_private.my_match_connections(), render_match_private.respond_to_match(uuid, text) to authenticated;
grant execute on function public.match_candidates(), public.request_match(uuid), public.my_match_connections(), public.respond_to_match(uuid, text) to authenticated;
