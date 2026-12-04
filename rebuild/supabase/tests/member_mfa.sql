begin;
insert into auth.users(id) values ('e3000000-0000-4000-8000-000000000001');
insert into public.profiles(user_id,display_name) values ('e3000000-0000-4000-8000-000000000001','Synthetic MFA');
insert into auth.mfa_factors(user_id,status) values ('e3000000-0000-4000-8000-000000000001','verified');
set local role authenticated;
select set_config('request.jwt.claim.sub','e3000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1","role":"authenticated"}',true);
do $$ begin
 if exists(select 1 from public.profiles) then raise exception 'AAL1 read allowed'; end if;
 begin
   perform render_security_private.enforce_request_assurance();
   raise exception 'AAL1 RPC entry allowed';
 exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{}',true);
do $$ begin
 if render_security_private.assurance_satisfied() is distinct from false then raise exception 'missing assurance accepted'; end if;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2","role":"authenticated"}',true);
do $$ begin
 perform render_security_private.enforce_request_assurance();
 if (select count(*) from public.profiles) <> 1 then raise exception 'AAL2 read denied'; end if;
end $$;
reset role;
update auth.mfa_factors set status='unverified' where user_id='e3000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 perform render_security_private.enforce_request_assurance();
 if (select count(*) from public.profiles) <> 1 then raise exception 'unenrolled user denied'; end if;
end $$;
rollback;
