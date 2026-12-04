-- Disposable database: all identities and ZIPs are synthetic.
begin;
insert into auth.users(id,email) values
 ('c1000000-0000-4000-8000-000000000001','territory-admin@example.test'),
 ('c1000000-0000-4000-8000-000000000002','territory-lender1@example.test'),
 ('c1000000-0000-4000-8000-000000000003','territory-lender2@example.test'),
 ('c1000000-0000-4000-8000-000000000004','territory-realtor@example.test');
insert into public.user_roles(user_id,role) values
 ('c1000000-0000-4000-8000-000000000001','admin'),
 ('c1000000-0000-4000-8000-000000000002','lender'),
 ('c1000000-0000-4000-8000-000000000003','lender'),
 ('c1000000-0000-4000-8000-000000000004','realtor');
set local role authenticated;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin begin perform public.admin_create_territory('00001','Test ZIP',true); raise exception 'AAL1 created territory'; exception when insufficient_privilege then null; end; end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.admin_create_territory('00001','Exclusive ZIP',true) as exclusive_id \gset
select public.admin_create_territory('00002','Shared ZIP',false) as shared_id \gset
select public.admin_grant_territory(:'exclusive_id','c1000000-0000-4000-8000-000000000002',now()-interval '1 hour',now()+interval '1 hour') as grant_id \gset
select set_config('test.territory_exclusive',:'exclusive_id',true);
select set_config('test.territory_shared',:'shared_id',true);
select set_config('test.territory_grant',:'grant_id',true);
do $$ begin
 if (select count(*) from public.admin_territories())<>2 then raise exception 'admin list unavailable'; end if;
 if (select count(*) from public.admin_territories('00001'))<>1 then raise exception 'ZIP search failed'; end if;
 begin perform public.admin_territories('bad'); raise exception 'invalid ZIP search accepted'; exception when invalid_parameter_value then null; end;
 if (select count(*) from public.admin_territory_grants(current_setting('test.territory_exclusive')::uuid))<>1 then raise exception 'admin grants missing'; end if;
 begin perform public.admin_grant_territory(current_setting('test.territory_exclusive')::uuid,'c1000000-0000-4000-8000-000000000003',now(),now()+interval '1 hour'); raise exception 'exclusive overlap accepted'; exception when exclusion_violation then null; end;
 begin perform public.admin_grant_territory(current_setting('test.territory_shared')::uuid,'c1000000-0000-4000-8000-000000000004',now(),now()+interval '1 hour'); raise exception 'realtor granted territory'; exception when insufficient_privilege then null; end;
 begin perform public.admin_create_territory('1234','Invalid ZIP',true); raise exception 'invalid ZIP accepted'; exception when invalid_parameter_value then null; end;
end $$;
select public.admin_grant_territory(:'shared_id','c1000000-0000-4000-8000-000000000002',now()-interval '1 hour',now()+interval '1 hour');
select public.admin_grant_territory(:'shared_id','c1000000-0000-4000-8000-000000000003',now()-interval '1 hour',now()+interval '1 hour');
do $$ begin
 begin perform public.admin_grant_territory(current_setting('test.territory_shared')::uuid,'c1000000-0000-4000-8000-000000000002',now(),now()+interval '1 hour'); raise exception 'duplicate shared grant accepted'; exception when exclusion_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 if (select count(*) from public.member_territories())<>2 then raise exception 'lender current grants missing'; end if;
 begin perform public.admin_create_territory('00003','Forbidden',false); raise exception 'member created territory'; exception when insufficient_privilege then null; end;
 begin perform * from public.territory_grants; raise exception 'direct territory grant read allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.admin_revoke_territory(:'grant_id');
-- A replacement begins at revocation; historical prior access remains in the audit.
select public.admin_grant_territory(:'exclusive_id','c1000000-0000-4000-8000-000000000003',now(),now()+interval '1 hour');
do $$ begin
 if (select count(*) from public.admin_territory_audit(current_setting('test.territory_exclusive')::uuid))<>4 then raise exception 'audit missing'; end if;
 begin perform public.admin_grant_territory(current_setting('test.territory_exclusive')::uuid,'c1000000-0000-4000-8000-000000000003',now()-interval '30 minutes',now()); raise exception 'historical exclusive overlap accepted'; exception when exclusion_violation then null; end;
end $$;
reset role;
delete from public.user_roles where user_id='c1000000-0000-4000-8000-000000000003' and role='lender';
set local role authenticated;
select set_config('request.jwt.claim.sub','c1000000-0000-4000-8000-000000000003',true);
do $$ begin if (select count(*) from public.member_territories())<>0 then raise exception 'removed lender retained territories'; end if; end $$;
reset role;
set local role anon;
do $$ begin begin perform public.member_territories(); raise exception 'anonymous saw territories'; exception when insufficient_privilege then null; end; end $$;
rollback;
