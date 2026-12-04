begin;
insert into auth.users(id) values ('e5000000-0000-4000-8000-000000000001'),('e5000000-0000-4000-8000-000000000002'),('e5000000-0000-4000-8000-000000000003');
insert into public.user_roles(user_id,role) values ('e5000000-0000-4000-8000-000000000001','admin'),('e5000000-0000-4000-8000-000000000002','lender'),('e5000000-0000-4000-8000-000000000003','realtor');
insert into public.consumer_inquiries(id,kind,contact_name,contact_email,consent_version)
values('e5000000-0000-4000-8000-000000000010','buyer','Synthetic inquiry','synthetic@example.com','inquiry-contact-v1');
insert into public.leads(id,lead_type) values ('e5000000-0000-4000-8000-000000000011','buyer');
insert into public.inquiry_lead_conversions(inquiry_id,lead_id,converted_by)
values('e5000000-0000-4000-8000-000000000010','e5000000-0000-4000-8000-000000000011','e5000000-0000-4000-8000-000000000001');
insert into public.lead_access(lead_id,user_id) values ('e5000000-0000-4000-8000-000000000011','e5000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','e5000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 if exists(select 1 from public.member_lead_contact('e5000000-0000-4000-8000-000000000011')) then raise exception 'assignment leaked contacts'; end if;
 begin
  perform public.admin_set_contact_permission('e5000000-0000-4000-8000-000000000011',auth.uid(),true,'Synthetic evidence');
  raise exception 'member approved their own access';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','e5000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.admin_set_contact_permission('e5000000-0000-4000-8000-000000000011','e5000000-0000-4000-8000-000000000002',true,'Synthetic verified permission evidence');
do $$ begin
 if (select count(*) from public.admin_contact_permissions('e5000000-0000-4000-8000-000000000011'))<>1 then raise exception 'admin audit view failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','e5000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 if (select count(*) from public.member_lead_contact('e5000000-0000-4000-8000-000000000011'))<>1 then raise exception 'verified contact unavailable'; end if;
end $$;
select set_config('request.jwt.claim.sub','e5000000-0000-4000-8000-000000000003',true);
do $$ begin
 if exists(select 1 from public.member_lead_contact('e5000000-0000-4000-8000-000000000011')) then raise exception 'unapproved professional sees contact'; end if;
end $$;
reset role;
update public.lead_access set revoked_at=now() where user_id='e5000000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','e5000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.member_lead_contact('e5000000-0000-4000-8000-000000000011')) then raise exception 'revoked lead retains contact'; end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from public.lead_contact_permission_audit where lead_id='e5000000-0000-4000-8000-000000000011')<>1 then raise exception 'permission not audited'; end if;
end $$;
rollback;
