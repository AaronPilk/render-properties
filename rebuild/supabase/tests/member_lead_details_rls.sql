-- Synthetic details only; requires workspace, admin and current-role migrations.
begin;
insert into auth.users(id,email) values
 ('a0000000-0000-4000-8000-000000000001','agent@example.test'),
 ('a0000000-0000-4000-8000-000000000002','other@example.test'),
 ('a0000000-0000-4000-8000-000000000003','admin@example.test');
insert into public.user_roles(user_id,role) values
 ('a0000000-0000-4000-8000-000000000001','lender'),
 ('a0000000-0000-4000-8000-000000000002','realtor'),
 ('a0000000-0000-4000-8000-000000000003','admin');
insert into public.leads(id,lead_type,status,city,state,postal_code) values
 ('b0000000-0000-4000-8000-000000000001','buyer','new','Charlotte','NC','28202'),
 ('b0000000-0000-4000-8000-000000000002','seller','new','Raleigh','NC','27601');
insert into public.lead_access(lead_id,user_id) values
 ('b0000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 if not exists(select 1 from public.leads where id='b0000000-0000-4000-8000-000000000001' and lead_type='buyer' and postal_code='28202') then raise exception 'assigned details missing'; end if;
 if exists(select 1 from public.leads where id='b0000000-0000-4000-8000-000000000002') then raise exception 'unassigned details visible'; end if;
end $$;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000002',true);
do $$ begin if exists(select 1 from public.leads where id='b0000000-0000-4000-8000-000000000001') then raise exception 'other professional saw details'; end if; end $$;
reset role;
update public.lead_access set revoked_at=now() where lead_id='b0000000-0000-4000-8000-000000000001' and user_id='a0000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
do $$ begin if exists(select 1 from public.leads where id='b0000000-0000-4000-8000-000000000001') then raise exception 'revoked details visible'; end if; end $$;
reset role;
update public.lead_access set revoked_at=null where lead_id='b0000000-0000-4000-8000-000000000001' and user_id='a0000000-0000-4000-8000-000000000001';
delete from public.user_roles where user_id='a0000000-0000-4000-8000-000000000001' and role='lender';
set local role authenticated;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000001',true);
do $$ begin if exists(select 1 from public.leads where id='b0000000-0000-4000-8000-000000000001') then raise exception 'role removal left details visible'; end if; end $$;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ begin if not exists(select 1 from public.leads where id='b0000000-0000-4000-8000-000000000001') then raise exception 'AAL2 admin policy unexpectedly removed'; end if; end $$;
reset role;
set local role anon;
do $$ begin begin perform * from public.leads; raise exception 'anonymous lead read'; exception when insufficient_privilege then null; end; end $$;
rollback;
