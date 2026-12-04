-- Synthetic identities, with all changes rolled back.
begin;
insert into auth.users(id,email) values
 ('10000000-0000-4000-8000-000000000001','admin@example.test'),
 ('10000000-0000-4000-8000-000000000002','lender@example.test'),
 ('10000000-0000-4000-8000-000000000003','realtor@example.test'),
 ('10000000-0000-4000-8000-000000000004','other@example.test'),
 ('10000000-0000-4000-8000-000000000005','next@example.test');
insert into public.user_roles(user_id,role) values
 ('10000000-0000-4000-8000-000000000001','admin'),
 ('10000000-0000-4000-8000-000000000002','lender'),
 ('10000000-0000-4000-8000-000000000003','realtor'),
 ('10000000-0000-4000-8000-000000000004','realtor'),
 ('10000000-0000-4000-8000-000000000005','lender');
insert into public.leads(id,lead_type) values ('20000000-0000-4000-8000-000000000001','buyer');
insert into public.matches(requester_id,recipient_id,status) values
 ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','accepted'),
 ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','pending');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 begin perform public.admin_allocate_lead('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'); raise exception 'AAL1 allocated'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.admin_allocate_lead('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002');
do $$ begin if (select count(*) from public.admin_lead_workflow_audit('20000000-0000-4000-8000-000000000001'))<>1 then raise exception 'allocation not audited'; end if; end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 if (select count(*) from public.leads)<>1 then raise exception 'owner cannot see allocated lead'; end if;
 if (select count(*) from public.assignable_realtors('20000000-0000-4000-8000-000000000001'))<>1 then raise exception 'unexpected candidates'; end if;
 begin perform public.assign_lead_realtor('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004'); raise exception 'pending realtor assigned'; exception when insufficient_privilege then null; end;
 begin perform public.update_lead_status('20000000-0000-4000-8000-000000000001','invented'); raise exception 'invalid status accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.add_lead_note('20000000-0000-4000-8000-000000000001','   '); raise exception 'blank note accepted'; exception when invalid_parameter_value then null; end;
end $$;
select public.assign_lead_realtor('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003');
select public.update_lead_status('20000000-0000-4000-8000-000000000001','in_progress');
select public.add_lead_note('20000000-0000-4000-8000-000000000001','owner private note');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if (select count(*) from public.leads where status='in_progress')<>1 then raise exception 'assigned realtor cannot see lead'; end if;
 if (select count(*) from public.list_lead_notes('20000000-0000-4000-8000-000000000001'))<>0 then raise exception 'owner note visible to realtor'; end if;
 begin perform public.update_lead_status('20000000-0000-4000-8000-000000000001','closed'); raise exception 'realtor changed status'; exception when insufficient_privilege then null; end;
 begin perform public.admin_allocate_lead('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005'); raise exception 'non-admin allocated'; exception when insufficient_privilege then null; end;
end $$;
select public.add_lead_note('20000000-0000-4000-8000-000000000001','realtor private note');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin if (select count(*) from public.list_lead_notes('20000000-0000-4000-8000-000000000001'))<>1 then raise exception 'notes leaked or missing'; end if; end $$;
reset role;
delete from public.user_roles where user_id='10000000-0000-4000-8000-000000000002' and role='lender';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if (select count(*) from public.leads)<>0 then raise exception 'realtor retained access after lender role removal'; end if;
 begin perform public.add_lead_note('20000000-0000-4000-8000-000000000001','not permitted'); raise exception 'realtor wrote after lender role removal'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.user_roles(user_id,role) values ('10000000-0000-4000-8000-000000000002','lender');
update public.matches set status='declined' where requester_id='10000000-0000-4000-8000-000000000002' and recipient_id='10000000-0000-4000-8000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
 if (select count(*) from public.leads)<>0 then raise exception 'disconnected realtor retained access'; end if;
 begin perform public.list_lead_notes('20000000-0000-4000-8000-000000000001'); raise exception 'disconnected realtor read notes'; exception when insufficient_privilege then null; end;
end $$;
reset role;
delete from public.user_roles where user_id='10000000-0000-4000-8000-000000000002' and role='lender';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select count(*) from public.leads)<>0 then raise exception 'removed lender role retained access'; end if;
 begin perform public.add_lead_note('20000000-0000-4000-8000-000000000001','not permitted'); raise exception 'removed lender wrote note'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.user_roles(user_id,role) values ('10000000-0000-4000-8000-000000000002','lender');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.admin_allocate_lead('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005');
do $$ begin
 if (select realtor_id from public.admin_lead_workflow_state('20000000-0000-4000-8000-000000000001')) is not null then raise exception 'reallocation kept old realtor'; end if;
 if (select count(*) from public.admin_lead_workflow_audit('20000000-0000-4000-8000-000000000001'))<>4 then raise exception 'workflow audit incomplete'; end if;
end $$;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$ begin
 if (select count(*) from public.leads)<>0 then raise exception 'previous owner retained lead'; end if;
 begin perform public.list_lead_notes('20000000-0000-4000-8000-000000000001'); raise exception 'previous owner read notes'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin begin perform public.lead_workflow_state('20000000-0000-4000-8000-000000000001'); raise exception 'anon accessed workflow'; exception when insufficient_privilege then null; end; end $$;
rollback;
