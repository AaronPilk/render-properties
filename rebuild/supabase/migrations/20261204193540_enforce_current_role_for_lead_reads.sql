-- An explicit grant is not enough if the professional role has since been
-- removed. Evaluate current roles on every read, rather than JWT metadata.
-- Separate AAL2 admin policies remain unchanged.
alter policy lead_access_select_self on public.lead_access
using (
  user_id = (select auth.uid())
  and exists (select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role in ('realtor', 'lender'))
);

alter policy leads_select_explicit_grant on public.leads
using (
  exists (select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role in ('realtor', 'lender'))
  and exists (select 1 from public.lead_access a
    where a.lead_id = leads.id and a.user_id = (select auth.uid()) and a.revoked_at is null)
);
