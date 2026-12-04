-- Disposable PostgreSQL test only; all identities are synthetic and rolled back.
begin;
insert into auth.users (id,email) values
 ('70000000-0000-4000-8000-000000000001','admin@example.test'),
 ('70000000-0000-4000-8000-000000000002','applicant@example.test'),
 ('70000000-0000-4000-8000-000000000003','other@example.test');
insert into public.profiles (user_id,display_name) values ('70000000-0000-4000-8000-000000000002','Synthetic member');
insert into public.user_roles (user_id,role) values ('70000000-0000-4000-8000-000000000001','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"aal":"aal1"}', true);
do $$
begin
  begin perform public.request_professional_role('admin'); raise exception 'admin self-request accepted'; exception when insufficient_privilege then null; end;
  begin insert into public.user_roles(user_id,role) values (auth.uid(),'admin'); raise exception 'direct role grant accepted'; exception when insufficient_privilege then null; end;
  perform public.request_professional_role('lender');
  begin perform public.request_professional_role('vendor'); raise exception 'duplicate pending allowed'; exception when unique_violation then null; end;
  if (select count(*) from public.my_professional_role_requests()) <> 1 then raise exception 'request not visible to owner'; end if;
  begin perform public.pending_professional_role_requests(); raise exception 'non-admin saw queue'; exception when insufficient_privilege then null; end;
  begin perform public.review_professional_role_request('00000000-0000-4000-8000-000000000000','approved'); raise exception 'non-admin reviewed request'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"aal":"aal2","user_metadata":{"role":"admin"}}', true);
do $$
begin
  if (select count(*) from public.my_professional_role_requests()) <> 0 then raise exception 'request leaked to other member'; end if;
  begin perform public.pending_professional_role_requests(); raise exception 'editable metadata granted admin'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"aal":"aal1"}', true);
do $$
begin
  begin perform public.pending_professional_role_requests(); raise exception 'AAL1 admin saw queue'; exception when insufficient_privilege then null; end;
  begin perform public.review_professional_role_request('00000000-0000-4000-8000-000000000000','approved'); raise exception 'AAL1 admin reviewed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"aal":"aal2"}', true);
do $$
declare target uuid; self_request uuid;
begin
  select id into target from public.pending_professional_role_requests() where requester_id = '70000000-0000-4000-8000-000000000002';
  if target is null then raise exception 'admin cannot see request'; end if;
  perform public.review_professional_role_request(target,'approved');
  begin perform public.review_professional_role_request(target,'approved'); raise exception 'repeated decision accepted'; exception when insufficient_privilege then null; end;
  self_request := public.request_professional_role('vendor');
  begin perform public.review_professional_role_request(self_request,'approved'); raise exception 'admin approved own request'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
begin
  if not exists(select 1 from public.user_roles where user_id='70000000-0000-4000-8000-000000000002' and role='lender') then raise exception 'professional role not granted'; end if;
  if exists(select 1 from public.user_roles where user_id='70000000-0000-4000-8000-000000000002' and role='admin') then raise exception 'unexpected admin grant'; end if;
  if (select count(*) from public.professional_role_review_audit where actor_id='70000000-0000-4000-8000-000000000001' and decision='approved') <> 1 then raise exception 'audit missing or duplicated'; end if;
end $$;
delete from public.user_roles where user_id='70000000-0000-4000-8000-000000000001' and role='admin';
set local role authenticated;
do $$
begin
  begin perform public.pending_professional_role_requests(); raise exception 'revoked admin retains queue access'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform public.request_professional_role('vendor'); raise exception 'anonymous request allowed'; exception when insufficient_privilege then null; end;
end $$;
rollback;
