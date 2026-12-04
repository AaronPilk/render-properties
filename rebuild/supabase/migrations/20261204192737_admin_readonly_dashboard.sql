-- The verified role is stored in user_roles, not in editable user metadata.
-- Admin data access requires a current admin role AND a MFA-assured session.
-- These policies add read access only; existing self-service write rules stay unchanged.
create policy profiles_admin_read on public.profiles for select to authenticated
using (
  (select auth.jwt() ->> 'aal') = 'aal2'
  and exists (select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'admin')
);
create policy leads_admin_read on public.leads for select to authenticated
using (
  (select auth.jwt() ->> 'aal') = 'aal2'
  and exists (select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'admin')
);
create policy matches_admin_read on public.matches for select to authenticated
using (
  (select auth.jwt() ->> 'aal') = 'aal2'
  and exists (select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'admin')
);

-- SECURITY INVOKER keeps the RLS policies above in force. Check the role in
-- this same statement as the data reads to fail closed if the role is revoked.
create function public.admin_dashboard() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  result jsonb;
begin
  if (select auth.uid()) is null
     or (select auth.jwt() ->> 'aal') is distinct from 'aal2'
     or not exists (select 1 from public.user_roles r
                    where r.user_id = (select auth.uid()) and r.role = 'admin') then
    raise exception 'Admin access requires an authorized multi-factor session' using errcode = '42501';
  end if;

  select pg_catalog.jsonb_build_object(
    'profiles', (select count(*) from public.profiles),
    'leads', (select count(*) from public.leads),
    'matches', (select count(*) from public.matches),
    'recentLeads', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', l.id, 'type', l.lead_type, 'status', l.status,
        'city', l.city, 'state', l.state, 'createdAt', l.created_at
      ) order by l.created_at desc, l.id desc)
      from (select id, lead_type, status, city, state, created_at
            from public.leads order by created_at desc, id desc limit 10) l
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_dashboard() from public, anon, authenticated;
grant execute on function public.admin_dashboard() to authenticated;
