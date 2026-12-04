-- A lead assignment alone never grants contact disclosure. An MFA admin must
-- record independently verified permission for each specific professional.
create table public.lead_contact_permissions (
 lead_id uuid not null references public.leads(id) on delete restrict,
 professional_id uuid not null references auth.users(id) on delete restrict,
 allowed boolean not null,
 evidence text not null check(char_length(trim(evidence)) between 10 and 1000),
 reviewed_by uuid not null references auth.users(id) on delete restrict,
 reviewed_at timestamptz not null default now(),
 primary key(lead_id, professional_id)
);
create table public.lead_contact_permission_audit (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references public.leads(id) on delete restrict,
 professional_id uuid not null references auth.users(id) on delete restrict,
 allowed boolean not null, evidence text not null,
 actor_id uuid not null references auth.users(id) on delete restrict,
 occurred_at timestamptz not null default now()
);
create index lead_contact_audit_lead_idx on public.lead_contact_permission_audit(lead_id,occurred_at desc);
alter table public.lead_contact_permissions enable row level security;
alter table public.lead_contact_permission_audit enable row level security;
revoke all on public.lead_contact_permissions,public.lead_contact_permission_audit from public,anon,authenticated,service_role;
create policy require_verified_mfa on public.lead_contact_permissions as restrictive for all to authenticated
using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));
create policy require_verified_mfa on public.lead_contact_permission_audit as restrictive for all to authenticated
using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));

create function render_member_contact_private.set_permission(p_lead uuid,p_professional uuid,p_allowed boolean,p_evidence text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not render_security_private.assurance_satisfied() then
  raise exception 'Admin verification required' using errcode='42501'; end if;
 perform 1 from public.user_roles where user_id=actor and role='admin' for share;
 if not found then raise exception 'Admin verification required' using errcode='42501'; end if;
 if p_lead is null or p_professional is null or p_allowed is null or p_evidence is null or char_length(trim(p_evidence)) not between 10 and 1000 then
  raise exception 'Permission evidence required' using errcode='22023'; end if;
 perform 1 from public.leads where id=p_lead for update;
 if not found then raise exception 'Lead unavailable' using errcode='22023'; end if;
 if not exists(select 1 from public.inquiry_lead_conversions where lead_id=p_lead) then
  raise exception 'This lead has no inquiry contact' using errcode='22023'; end if;
 if p_allowed then
  perform 1 from public.user_roles where user_id=p_professional and role in ('lender','realtor') for share;
  if not found then raise exception 'Professional unavailable' using errcode='22023'; end if;
 end if;
 insert into public.lead_contact_permissions(lead_id,professional_id,allowed,evidence,reviewed_by)
 values(p_lead,p_professional,p_allowed,trim(p_evidence),actor)
 on conflict(lead_id,professional_id) do update set allowed=excluded.allowed,evidence=excluded.evidence,reviewed_by=actor,reviewed_at=now();
 insert into public.lead_contact_permission_audit(lead_id,professional_id,allowed,evidence,actor_id)
 values(p_lead,p_professional,p_allowed,trim(p_evidence),actor);
end $$;
create function render_member_contact_private.permissions(p_lead uuid)
returns table(professional_id uuid,display_name text,allowed boolean,evidence text,reviewed_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not render_security_private.assurance_satisfied()
 or not exists(select 1 from public.user_roles where user_id=auth.uid() and role='admin') then
  raise exception 'Admin verification required' using errcode='42501'; end if;
 return query select cp.professional_id,coalesce(p.display_name,'Render member'),cp.allowed,cp.evidence,cp.reviewed_at
 from public.lead_contact_permissions cp left join public.profiles p on p.user_id=cp.professional_id
 where cp.lead_id=p_lead order by cp.reviewed_at desc limit 100;
end $$;
create or replace function render_member_contact_private.lead_contact(p_lead uuid)
returns table(contact_name text,contact_email text,contact_phone text,consent_version text,consented_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or p_lead is null or not render_security_private.assurance_satisfied() then
  raise exception 'Lead contact unavailable' using errcode='42501'; end if;
 return query select i.contact_name,i.contact_email,i.contact_phone,i.consent_version,i.consented_at
 from public.inquiry_lead_conversions c join public.consumer_inquiries i on i.id=c.inquiry_id
 join public.lead_contact_permissions cp on cp.lead_id=c.lead_id and cp.professional_id=actor and cp.allowed
 where c.lead_id=p_lead
 and exists(select 1 from public.user_roles r where r.user_id=actor and r.role in ('lender','realtor'))
 and (render_lead_workflow_private.can_read(c.lead_id) or exists(select 1 from public.lead_access a where a.lead_id=c.lead_id and a.user_id=actor and a.revoked_at is null));
end $$;
create function public.admin_set_contact_permission(p_lead uuid,p_professional uuid,p_allowed boolean,p_evidence text) returns void
language sql security invoker set search_path='' as $$ select render_member_contact_private.set_permission(p_lead,p_professional,p_allowed,p_evidence); $$;
create function public.admin_contact_permissions(p_lead uuid)
returns table(professional_id uuid,display_name text,allowed boolean,evidence text,reviewed_at timestamptz)
language sql stable security invoker set search_path='' as $$ select * from render_member_contact_private.permissions(p_lead); $$;
revoke all on function render_member_contact_private.set_permission(uuid,uuid,boolean,text),render_member_contact_private.permissions(uuid),public.admin_set_contact_permission(uuid,uuid,boolean,text),public.admin_contact_permissions(uuid) from public,anon,authenticated,service_role;
grant execute on function render_member_contact_private.set_permission(uuid,uuid,boolean,text),render_member_contact_private.permissions(uuid),public.admin_set_contact_permission(uuid,uuid,boolean,text),public.admin_contact_permissions(uuid) to authenticated;
