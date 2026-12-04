begin;
insert into auth.users(id,email) values
 ('41000000-0000-4000-8000-000000000001','lender@example.test'),
 ('41000000-0000-4000-8000-000000000002','realtor@example.test'),
 ('41000000-0000-4000-8000-000000000003','other@example.test');
insert into public.user_roles(user_id,role) values
 ('41000000-0000-4000-8000-000000000001','lender'),
 ('41000000-0000-4000-8000-000000000002','realtor'),
 ('41000000-0000-4000-8000-000000000003','realtor');
insert into public.matching_preferences(user_id,discoverable) values
 ('41000000-0000-4000-8000-000000000001',true),
 ('41000000-0000-4000-8000-000000000002',true);
insert into public.leads(id,lead_type) values ('42000000-0000-4000-8000-000000000001','buyer');

set local role authenticated;
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select set_config('test.connection',public.request_match('41000000-0000-4000-8000-000000000002')::text,true);
do $$ begin
 begin perform public.respond_to_match(current_setting('test.connection')::uuid,'accepted'); raise exception 'sender accepted request'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000003',true);
do $$ begin
 begin perform public.end_connection(current_setting('test.connection')::uuid,'cancel'); raise exception 'third party cancelled'; exception when insufficient_privilege then null; end;
 begin perform public.respond_to_match(current_setting('test.connection')::uuid,'accepted'); raise exception 'third party accepted'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin perform public.end_connection(current_setting('test.connection')::uuid,'cancel'); raise exception 'recipient cancelled'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
select public.end_connection(current_setting('test.connection')::uuid,'cancel');
do $$ begin
 if not exists(select 1 from public.my_match_connections() where id=current_setting('test.connection')::uuid and status='cancelled') then raise exception 'cancellation failed'; end if;
 begin perform public.end_connection(current_setting('test.connection')::uuid,'cancel'); raise exception 'cancel repeated'; exception when insufficient_privilege then null; end;
end $$;
select set_config('test.connection',public.request_match('41000000-0000-4000-8000-000000000002')::text,true);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000002',true);
select public.respond_to_match(current_setting('test.connection')::uuid,'accepted');
reset role;
insert into public.lead_workflow_owners(lead_id,lender_id,realtor_id) values
 ('42000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000001','41000000-0000-4000-8000-000000000002');
set local role authenticated;
insert into public.member_messages(match_id,content) values (current_setting('test.connection')::uuid,'synthetic test');
do $$ begin
 if not exists(select 1 from public.leads where id='42000000-0000-4000-8000-000000000001') then raise exception 'assigned realtor lacks access'; end if;
end $$;
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000003',true);
do $$ begin
 begin perform public.end_connection(current_setting('test.connection')::uuid,'disconnect'); raise exception 'third party disconnected'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000001',true);
do $$ begin
 begin perform public.end_connection(current_setting('test.connection')::uuid,null); raise exception 'null action disconnected'; exception when insufficient_privilege then null; end;
end $$;
select public.end_connection(current_setting('test.connection')::uuid,'disconnect');
do $$ begin
 if exists(select 1 from public.member_messages where match_id=current_setting('test.connection')::uuid) then raise exception 'disconnected message visible'; end if;
 begin insert into public.member_messages(match_id,content) values(current_setting('test.connection')::uuid,'not allowed'); raise exception 'disconnected message sent'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from public.member_messages where match_id=current_setting('test.connection')::uuid) then raise exception 'message history removed'; end if;
 if exists(select 1 from public.lead_workflow_owners where lead_id='42000000-0000-4000-8000-000000000001' and realtor_id is not null) then raise exception 'lead assignment retained'; end if;
 if not exists(select 1 from public.lead_workflow_audit where lead_id='42000000-0000-4000-8000-000000000001' and action='realtor_assignment' and previous_value='41000000-0000-4000-8000-000000000002' and new_value is null) then raise exception 'lead removal not audited'; end if;
 if not exists(select 1 from public.match_transition_audit where match_id=current_setting('test.connection')::uuid and previous_status='accepted' and new_status='disconnected' and actor_id='41000000-0000-4000-8000-000000000001') then raise exception 'disconnect not audited'; end if;
end $$;
set local role authenticated;
select set_config('test.connection',public.request_match('41000000-0000-4000-8000-000000000002')::text,true);
select set_config('request.jwt.claim.sub','41000000-0000-4000-8000-000000000002',true);
select public.respond_to_match(current_setting('test.connection')::uuid,'accepted');
do $$ begin
 if exists(select 1 from public.leads where id='42000000-0000-4000-8000-000000000001') then raise exception 'reconnection restored old lead access'; end if;
end $$;
reset role;
rollback;
