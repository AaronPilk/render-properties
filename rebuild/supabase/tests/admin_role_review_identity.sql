-- Disposable database only. Synthetic data; all work rolls back.
begin;
insert into auth.users (id,email) values
 ('91000000-0000-4000-8000-000000000001','admin@example.test'),
 ('91000000-0000-4000-8000-000000000002','applicant@example.test'),
 ('91000000-0000-4000-8000-000000000003','other@example.test'),
 ('91000000-0000-4000-8000-000000000004',null);
insert into public.user_roles (user_id,role) values ('91000000-0000-4000-8000-000000000001','admin');
insert into public.profiles (user_id, display_name, first_name, last_name) values
 ('91000000-0000-4000-8000-000000000002','Synthetic applicant',null,null),
 ('91000000-0000-4000-8000-000000000004',null,'Synthetic','Fallback');
set local role authenticated;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select public.request_professional_role('lender');
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000004',true);
select public.request_professional_role('vendor');
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2","user_metadata":{"role":"admin"}}',true);
do $$
begin
  begin perform public.pending_professional_role_requests(); raise exception 'non-admin obtained applicant identity'; exception when insufficient_privilege then null; end;
  if exists(select 1 from public.my_professional_role_requests()) then raise exception 'other member accessed requests'; end if;
end $$;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$
begin
  begin perform public.pending_professional_role_requests(); raise exception 'AAL1 admin obtained applicant identity'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$
begin
  if not exists(select 1 from public.pending_professional_role_requests()
    where requester_id='91000000-0000-4000-8000-000000000002'
      and display_name='Synthetic applicant' and email='applicant@example.test')
  then raise exception 'admin did not receive applicant name and email'; end if;
  if not exists(select 1 from public.pending_professional_role_requests()
    where requester_id='91000000-0000-4000-8000-000000000004'
      and display_name='Synthetic Fallback' and email is null)
  then raise exception 'missing email and fallback name were not handled'; end if;
end $$;
reset role;
-- This migration does not alter member discovery's public return columns.
do $$
begin
  if pg_catalog.pg_get_function_result('public.match_candidates()'::regprocedure) ilike '%email%' then
    raise exception 'member discovery exposes email';
  end if;
end $$;
delete from public.user_roles where user_id='91000000-0000-4000-8000-000000000001' and role='admin';
set local role authenticated;
do $$
begin
  begin perform public.pending_professional_role_requests(); raise exception 'revoked admin retained identity access'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin perform public.pending_professional_role_requests(); raise exception 'anonymous user obtained applicant identity'; exception when insufficient_privilege then null; end;
end $$;
rollback;
