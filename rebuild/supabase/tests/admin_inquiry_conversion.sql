-- Disposable PostgreSQL only; all fixture values are synthetic and rolled back.
begin;
insert into auth.users(id,email) values
 ('94000000-0000-4000-8000-000000000001','admin@example.test'),
 ('94000000-0000-4000-8000-000000000002','member@example.test');
insert into public.user_roles(user_id,role) values
 ('94000000-0000-4000-8000-000000000001','admin'),
 ('94000000-0000-4000-8000-000000000002','lender');
insert into public.consumer_inquiries(id,kind,contact_name,contact_email,city,state,consent_version) values
 ('95000000-0000-4000-8000-000000000001','buyer','Synthetic Person','person@example.test','Test City','NC','inquiry-contact-v1');
set local role authenticated;
select set_config('request.jwt.claim.sub','94000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal2","user_metadata":{"role":"admin"}}',true);
do $$
begin
  begin perform public.admin_inquiry_inbox(); raise exception 'member obtained inbox'; exception when insufficient_privilege then null; end;
  begin perform public.admin_convert_inquiry('95000000-0000-4000-8000-000000000001'); raise exception 'member converted inquiry'; exception when insufficient_privilege then null; end;
  begin perform * from public.inquiry_lead_conversions; raise exception 'member read conversion audit'; exception when insufficient_privilege then null; end;
  begin perform * from public.consumer_inquiries; raise exception 'member read raw inquiries'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','94000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$
begin
  begin perform public.admin_inquiry_inbox(); raise exception 'AAL1 admin accessed inbox'; exception when insufficient_privilege then null; end;
  begin perform public.admin_convert_inquiry('95000000-0000-4000-8000-000000000001'); raise exception 'AAL1 admin converted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$
declare first_lead uuid; repeated_lead uuid;
begin
  if not exists(select 1 from public.admin_inquiry_inbox() where id='95000000-0000-4000-8000-000000000001' and contact_email='person@example.test' and lead_id is null) then raise exception 'admin inbox missing fixture'; end if;
  first_lead := public.admin_convert_inquiry('95000000-0000-4000-8000-000000000001');
  repeated_lead := public.admin_convert_inquiry('95000000-0000-4000-8000-000000000001');
  if first_lead is distinct from repeated_lead then raise exception 'conversion was not idempotent'; end if;
  if not exists(select 1 from public.admin_inquiry_inbox() where lead_id=first_lead) then raise exception 'converted state missing'; end if;
end $$;
reset role;
do $$
begin
  if (select count(*) from public.leads where city='Test City') <> 1 then raise exception 'duplicate leads created'; end if;
  if (select count(*) from public.inquiry_lead_conversions where converted_by='94000000-0000-4000-8000-000000000001') <> 1 then raise exception 'conversion audit missing or duplicated'; end if;
  if exists(select 1 from public.lead_access) then raise exception 'conversion granted access automatically'; end if;
end $$;
delete from public.user_roles where user_id='94000000-0000-4000-8000-000000000001' and role='admin';
set local role authenticated;
do $$
begin
  begin perform public.admin_inquiry_inbox(); raise exception 'revoked admin retained access'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform public.admin_inquiry_inbox(); raise exception 'anonymous user obtained inbox'; exception when insufficient_privilege then null; end;
end $$;
rollback;
