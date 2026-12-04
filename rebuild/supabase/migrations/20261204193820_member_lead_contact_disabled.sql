-- Member disclosure is disabled until a reviewed sharing-consent model exists.
-- The current inquiry-contact-v1 form only authorizes Render to contact the
-- person about their inquiry; manual assignment is not consent to disclosure.
create schema if not exists render_member_contact_private;
revoke all on schema render_member_contact_private from public, anon, authenticated;
grant usage on schema render_member_contact_private to authenticated;

create function render_member_contact_private.lead_contact(p_lead uuid)
returns table(contact_name text, contact_email text, contact_phone text, consent_version text, consented_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or p_lead is null then raise exception 'Lead contact unavailable' using errcode = '42501'; end if;
  -- The role and grant predicates are evaluated with the data lookup in one
  -- database statement, independent of client-provided roles or admin access.
  return query
    select i.contact_name, i.contact_email, i.contact_phone, i.consent_version, i.consented_at
    from public.inquiry_lead_conversions c
    join public.consumer_inquiries i on i.id=c.inquiry_id
    where c.lead_id=p_lead
      -- Deliberately unconditional: a future reviewed migration must replace
      -- this condition with a verified sharing-consent policy. No client input
      -- or environment setting can turn disclosure on in this migration.
      and false
      and exists(select 1 from public.user_roles r where r.user_id=actor and r.role in ('realtor','lender'))
      and exists(select 1 from public.lead_access a where a.lead_id=c.lead_id and a.user_id=actor and a.revoked_at is null);
end $$;
create function public.member_lead_contact(p_lead uuid)
returns table(contact_name text, contact_email text, contact_phone text, consent_version text, consented_at timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from render_member_contact_private.lead_contact(p_lead) $$;
revoke all on function render_member_contact_private.lead_contact(uuid) from public, anon, authenticated, service_role;
revoke all on function public.member_lead_contact(uuid) from public, anon, authenticated, service_role;
grant execute on function render_member_contact_private.lead_contact(uuid) to authenticated;
grant execute on function public.member_lead_contact(uuid) to authenticated;
