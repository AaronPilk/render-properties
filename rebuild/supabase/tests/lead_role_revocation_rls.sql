-- Synthetic identities only, in a disposable local database. Roll back all fixtures.
begin;
insert into auth.users (id, email) values
 ('80000000-0000-4000-8000-000000000001','pro@example.test'),
 ('80000000-0000-4000-8000-000000000002','admin@example.test');
insert into public.user_roles(user_id, role) values
 ('80000000-0000-4000-8000-000000000001','lender'),
 ('80000000-0000-4000-8000-000000000002','admin');
insert into public.leads(id,lead_type) values ('90000000-0000-4000-8000-000000000001','buyer');
insert into public.lead_access(lead_id,user_id) values
 ('90000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
do $$ begin
 if (select count(*) from public.leads) <> 1 or (select count(*) from public.lead_access) <> 1 then
   raise exception 'eligible professional cannot read their explicitly granted lead'; end if;
end $$;
reset role;
delete from public.user_roles where user_id='80000000-0000-4000-8000-000000000001' and role='lender';
set local role authenticated;
do $$ begin
 if (select count(*) from public.leads) <> 0 or (select count(*) from public.lead_access) <> 0 then
   raise exception 'revoked professional role retained lead visibility'; end if;
end $$;
select set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000002","aal":"aal2"}',true);
do $$ begin
 if (select count(*) from public.leads) <> 1 then raise exception 'AAL2 admin access was lost'; end if;
end $$;
select set_config('request.jwt.claims','{"sub":"80000000-0000-4000-8000-000000000002","aal":"aal1"}',true);
do $$ begin
 if (select count(*) from public.leads) <> 0 then raise exception 'AAL1 admin gained lead access'; end if;
end $$;
reset role;
rollback;
