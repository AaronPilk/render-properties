-- Synthetic users only; all writes roll back. Requires auth stub and migrations.
begin;
insert into auth.users(id,email) values
 ('50000000-0000-4000-8000-000000000001','admin@example.test'),
 ('50000000-0000-4000-8000-000000000002','lender@example.test'),
 ('50000000-0000-4000-8000-000000000003','agent@example.test'),
 ('50000000-0000-4000-8000-000000000004','unassigned@example.test');
insert into public.user_roles(user_id,role) values
 ('50000000-0000-4000-8000-000000000001','admin'),
 ('50000000-0000-4000-8000-000000000002','lender'),
 ('50000000-0000-4000-8000-000000000003','realtor');
insert into public.profiles(user_id,display_name) values
 ('50000000-0000-4000-8000-000000000002','Test Lender'),
 ('50000000-0000-4000-8000-000000000003','Test Agent');
insert into public.leads(id,lead_type,city) values ('60000000-0000-4000-8000-000000000001','buyer','Test City');
set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","aal":"aal1"}',true);
do $$ begin
 begin perform * from public.admin_access_leads(); raise exception 'aal1 read succeeded'; exception when insufficient_privilege then null; end;
 begin perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','grant'); raise exception 'aal1 write succeeded'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000002","aal":"aal2","user_metadata":{"role":"admin"}}',true);
do $$ begin
 begin perform * from public.admin_access_professionals(); raise exception 'forged admin metadata succeeded'; exception when insufficient_privilege then null; end;
 begin perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','grant'); raise exception 'nonadmin grant succeeded'; exception when insufficient_privilege then null; end;
 begin insert into public.lead_access(lead_id,user_id) values('60000000-0000-4000-8000-000000000001',auth.uid()); raise exception 'direct grant succeeded'; exception when insufficient_privilege then null; end;
 begin perform * from public.lead_access_audit; raise exception 'direct audit read succeeded'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","aal":"aal2"}',true);
do $$ begin
 if (select count(*) from public.admin_access_leads())<>1 then raise exception 'admin lead listing failed'; end if;
 if (select count(*) from public.admin_access_professionals())<>2 then raise exception 'eligible professional listing failed'; end if;
 begin perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000004','grant'); raise exception 'ineligible grant succeeded'; exception when insufficient_privilege then null; end;
 begin perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000099','50000000-0000-4000-8000-000000000002','grant'); raise exception 'unknown lead succeeded'; exception when invalid_parameter_value then null; end;
 begin perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','overwrite'); raise exception 'invalid action succeeded'; exception when invalid_parameter_value then null; end;
 perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','grant');
 if (select count(*) from public.admin_lead_access('60000000-0000-4000-8000-000000000001'))<>1 then raise exception 'active grant not listed'; end if;
 if (select count(*) from public.admin_lead_access_audit('60000000-0000-4000-8000-000000000001') where action='granted' and actor_id=auth.uid())<>1 then raise exception 'grant not audited'; end if;
 begin perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','grant'); raise exception 'duplicate grant succeeded'; exception when invalid_parameter_value then null; end;
 if (select count(*) from public.admin_lead_access_audit('60000000-0000-4000-8000-000000000001'))<>1 then raise exception 'failed action audited as successful'; end if;
end $$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000002","aal":"aal1"}',true);
do $$ begin if not exists(select 1 from public.leads where id='60000000-0000-4000-8000-000000000001') then raise exception 'granted lead not visible'; end if; end $$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","aal":"aal2"}',true);
do $$ begin
 perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','revoke');
 if (select count(*) from public.admin_lead_access('60000000-0000-4000-8000-000000000001'))<>0 then raise exception 'revoked grant listed'; end if;
 if (select count(*) from public.admin_lead_access_audit('60000000-0000-4000-8000-000000000001') where action='revoked' and actor_id=auth.uid())<>1 then raise exception 'revocation not audited'; end if;
 begin perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','revoke'); raise exception 'duplicate revoke succeeded'; exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000002","aal":"aal1"}',true);
do $$ begin if exists(select 1 from public.leads where id='60000000-0000-4000-8000-000000000001') then raise exception 'revocation did not remove access'; end if; end $$;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","aal":"aal2"}',true);
do $$ begin
 perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','grant');
 if (select count(*) from public.admin_lead_access_audit('60000000-0000-4000-8000-000000000001') where action='granted')<>2 then raise exception 'regrant audit missing'; end if;
 if (select count(*) from public.admin_lead_access('60000000-0000-4000-8000-000000000001'))<>1 then raise exception 'regrant missing'; end if;
end $$;
reset role;
delete from public.user_roles where user_id='50000000-0000-4000-8000-000000000001' and role='admin';
set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"50000000-0000-4000-8000-000000000001","aal":"aal2"}',true);
do $$ begin begin perform * from public.admin_access_leads(); raise exception 'revoked admin role retained access'; exception when insufficient_privilege then null; end; end $$;
reset role;
set local role anon;
do $$ begin begin perform public.admin_change_lead_access('60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','grant'); raise exception 'anonymous grant succeeded'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin
 if has_schema_privilege('anon','render_lead_admin_private','usage') then raise exception 'anon private schema access'; end if;
 if has_table_privilege('authenticated','public.lead_access_audit','select') then raise exception 'direct audit privilege'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'admin%lead%access%' and p.prosecdef) then raise exception 'exposed security definer'; end if;
end $$;
rollback;
