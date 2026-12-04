-- Disposable local PostgreSQL only. All identifiers and accounts are synthetic.
begin;
insert into auth.users(id,email) values
 ('92000000-0000-4000-8000-000000000001','admin@example.test'),
 ('92000000-0000-4000-8000-000000000002','member@example.test'),
 ('92000000-0000-4000-8000-000000000003','other@example.test');
insert into public.user_roles(user_id,role) values ('92000000-0000-4000-8000-000000000001','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','92000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2","user_metadata":{"role":"admin"}}',true);
do $$
begin
  begin perform public.request_highlevel_provisioning('92000000-0000-4000-8000-000000000002'); raise exception 'non-admin request accepted'; exception when insufficient_privilege then null; end;
  begin perform public.highlevel_provisioning_queue(); raise exception 'non-admin queue access'; exception when insufficient_privilege then null; end;
  begin perform public.claim_highlevel_provisioning('00000000-0000-4000-8000-000000000000'); raise exception 'member claimed a job'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','92000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$
begin
  begin perform public.request_highlevel_provisioning('92000000-0000-4000-8000-000000000002'); raise exception 'AAL1 request accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.request_highlevel_provisioning('92000000-0000-4000-8000-000000000002');
do $$
begin
  begin perform public.request_highlevel_provisioning('92000000-0000-4000-8000-000000000002'); raise exception 'duplicate target accepted'; exception when unique_violation then null; end;
end $$;
reset role;
select set_config('test.highlevel_id', (select id::text from public.highlevel_provisioning where target_user_id='92000000-0000-4000-8000-000000000002'), true);
set local role service_role;
do $$
declare item uuid := current_setting('test.highlevel_id')::uuid; claim uuid;
begin
  claim := public.claim_highlevel_provisioning(item);
  begin perform public.claim_highlevel_provisioning(item); raise exception 'duplicate claim accepted'; exception when insufficient_privilege then null; end;
  begin perform public.complete_highlevel_provisioning(item,'00000000-0000-4000-8000-000000000000','created','synthetic_location'); raise exception 'wrong claim accepted'; exception when insufficient_privilege then null; end;
  perform public.complete_highlevel_provisioning(item,claim,'unknown',null);
  begin perform public.claim_highlevel_provisioning(item); raise exception 'ambiguous outcome was retried'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
begin
  if not exists(select 1 from public.highlevel_provisioning where id=current_setting('test.highlevel_id')::uuid and state='reconciliation_required' and provider_location_id is null and attempt_count=1) then raise exception 'ambiguous state missing'; end if;
  if (select count(*) from public.highlevel_provisioning_audit where provisioning_id=current_setting('test.highlevel_id')::uuid) <> 3 then raise exception 'audit transition missing'; end if;
end $$;
update public.highlevel_provisioning set updated_at=now()-interval '11 minutes' where id=current_setting('test.highlevel_id')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub','92000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.resolve_highlevel_uncertain(current_setting('test.highlevel_id')::uuid,'confirmed_created','synthetic_location');
reset role;
do $$
begin
  if not exists(select 1 from public.highlevel_provisioning where id=current_setting('test.highlevel_id')::uuid and state='active' and provider_location_id='synthetic_location') then raise exception 'manual reconciliation missing'; end if;
  if (select count(*) from public.highlevel_provisioning_audit where provisioning_id=current_setting('test.highlevel_id')::uuid) <> 4 then raise exception 'reconciliation not audited'; end if;
end $$;
delete from public.user_roles where user_id='92000000-0000-4000-8000-000000000001' and role='admin';
set local role authenticated;
do $$
begin
  begin perform public.highlevel_provisioning_queue(); raise exception 'revoked admin saw queue'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform public.highlevel_provisioning_queue(); raise exception 'anonymous queue access'; exception when insufficient_privilege then null; end;
end $$;
rollback;
