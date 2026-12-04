-- Add applicant identity only to the already admin-only, MFA-gated review queue.
-- A return type change requires replacing both the invoker wrapper and the
-- private implementation. No new grants on auth.users or member discovery.
drop function public.pending_professional_role_requests();
drop function render_onboarding_private.pending_professional_role_requests();

create function render_onboarding_private.pending_professional_role_requests()
returns table(id uuid, requester_id uuid, display_name text, email text, requested_role text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or (select auth.jwt() ->> 'aal') is distinct from 'aal2'
    or not exists (select 1 from public.user_roles r where r.user_id = actor and r.role = 'admin') then
    raise exception 'Admin access requires an authorized multi-factor session' using errcode = '42501';
  end if;
  return query
    select r.id, r.requester_id,
      coalesce(nullif(pg_catalog.btrim(p.display_name), ''),
        nullif(pg_catalog.btrim(pg_catalog.concat_ws(' ', p.first_name, p.last_name)), ''), 'Render member'),
      u.email::text, r.requested_role, r.created_at
    from public.professional_role_requests r
    join auth.users u on u.id = r.requester_id
    left join public.profiles p on p.user_id = r.requester_id
    where r.status = 'pending' order by r.created_at, r.id limit 50;
end;
$$;
create function public.pending_professional_role_requests()
returns table(id uuid, requester_id uuid, display_name text, email text, requested_role text, created_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_onboarding_private.pending_professional_role_requests() $$;
revoke all on function render_onboarding_private.pending_professional_role_requests() from public, anon, authenticated;
revoke all on function public.pending_professional_role_requests() from public, anon, authenticated;
grant execute on function render_onboarding_private.pending_professional_role_requests() to authenticated;
grant execute on function public.pending_professional_role_requests() to authenticated;
