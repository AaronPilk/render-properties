-- Synthetic users only. Run on a disposable database after both migrations.
begin;
insert into auth.users(id,email) values
 ('40000000-0000-4000-8000-000000000001','lender@example.test'),
 ('40000000-0000-4000-8000-000000000002','agent@example.test'),
 ('40000000-0000-4000-8000-000000000003','other@example.test'),
 ('40000000-0000-4000-8000-000000000004','unassigned@example.test');
insert into public.user_roles(user_id,role) values
 ('40000000-0000-4000-8000-000000000001','lender'),
 ('40000000-0000-4000-8000-000000000002','realtor'),
 ('40000000-0000-4000-8000-000000000003','realtor');
insert into public.profiles(user_id,display_name) values
 ('40000000-0000-4000-8000-000000000001','Lender'),
 ('40000000-0000-4000-8000-000000000002','Agent'),
 ('40000000-0000-4000-8000-000000000003','Private Agent');
insert into public.matching_preferences(user_id,discoverable) values
 ('40000000-0000-4000-8000-000000000001',true),
 ('40000000-0000-4000-8000-000000000002',true),
 ('40000000-0000-4000-8000-000000000003',false);
set local role authenticated;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000001',true);
do $$
declare mid uuid;
begin
 if (select count(*) from public.match_candidates()) <> 1 then raise exception 'directory opt-in or role isolation failed'; end if;
 if exists (select 1 from public.match_candidates() where user_id='40000000-0000-4000-8000-000000000003') then raise exception 'private profile exposed'; end if;
 begin perform public.request_match('40000000-0000-4000-8000-000000000003'); raise exception 'private target accepted'; exception when insufficient_privilege then null; end;
 begin perform public.request_match('40000000-0000-4000-8000-000000000001'); raise exception 'self match accepted'; exception when insufficient_privilege then null; end;
 begin update public.matching_preferences set discoverable=true where user_id='40000000-0000-4000-8000-000000000003'; if found then raise exception 'changed another user opt-in'; end if; end;
 begin insert into public.matches(requester_id,recipient_id,status) values ('40000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','accepted'); raise exception 'forged match created'; exception when insufficient_privilege then null; end;
 mid := public.request_match('40000000-0000-4000-8000-000000000002');
 if not exists(select 1 from public.matches where id=mid and requester_id=auth.uid() and status='pending') then raise exception 'requester spoofing or wrong status'; end if;
 begin perform public.respond_to_match(mid,'accepted'); raise exception 'sender accepted own request'; exception when insufficient_privilege then null; end;
 begin perform public.request_match('40000000-0000-4000-8000-000000000002'); raise exception 'duplicate allowed'; exception when unique_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000003',true);
do $$
begin
 if (select count(*) from public.my_match_connections()) <> 0 then raise exception 'nonparticipant saw a match'; end if;
 begin perform public.respond_to_match((select id from public.matches limit 1),'accepted'); raise exception 'nonparticipant accepted match'; exception when insufficient_privilege then null; end;
 begin perform public.request_match('40000000-0000-4000-8000-000000000002'); raise exception 'same-role match allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000002',true);
do $$
declare mid uuid;
begin
 select id into mid from public.my_match_connections() where direction='received' and status='pending';
 if mid is null then raise exception 'recipient cannot see pending request'; end if;
 begin perform public.respond_to_match(mid,'forged'); raise exception 'invalid status allowed'; exception when insufficient_privilege then null; end;
 perform public.respond_to_match(mid,'accepted');
 if not exists(select 1 from public.my_match_connections() where id=mid and status='accepted') then raise exception 'accept failed'; end if;
 begin perform public.respond_to_match(mid,'declined'); raise exception 'terminal request changed'; exception when insufficient_privilege then null; end;
 begin perform public.request_match('40000000-0000-4000-8000-000000000001'); raise exception 'reverse duplicate allowed'; exception when unique_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000004',true);
do $$
begin
 -- Regression: creating and updating the preference use only granted columns.
 insert into public.matching_preferences(user_id,discoverable) values (auth.uid(),true);
 update public.matching_preferences set discoverable=false where user_id=auth.uid();
 if not found or not exists(select 1 from public.matching_preferences where user_id=auth.uid() and discoverable=false) then raise exception 'own preference update failed'; end if;
 begin update public.matching_preferences set user_id='40000000-0000-4000-8000-000000000003' where user_id=auth.uid(); raise exception 'preference ownership change allowed'; exception when insufficient_privilege then null; end;
 begin perform * from public.match_candidates(); raise exception 'unassigned role accessed directory'; exception when insufficient_privilege then null; end;
 begin perform public.request_match('40000000-0000-4000-8000-000000000001'); raise exception 'unassigned role requested match'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000003',true);
update public.matching_preferences set discoverable=true where user_id=auth.uid();
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000001',true);
select public.request_match('40000000-0000-4000-8000-000000000003');
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000003',true);
do $$ declare mid uuid; begin
 select id into mid from public.my_match_connections() where direction='received' and status='pending';
 perform public.respond_to_match(mid,'declined');
 if not exists(select 1 from public.my_match_connections() where id=mid and status='declined') then raise exception 'decline failed'; end if;
end $$;
select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000001',true);
select public.request_match('40000000-0000-4000-8000-000000000003');
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 begin perform * from public.my_match_connections(); raise exception 'missing identity accessed matches'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform * from public.match_candidates(); raise exception 'anonymous directory access'; exception when insufficient_privilege then null; end;
 begin perform public.request_match('40000000-0000-4000-8000-000000000001'); raise exception 'anonymous request'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
 if has_schema_privilege('anon','render_match_private','usage') then raise exception 'private schema accessible to anon'; end if;
 if has_function_privilege('anon','public.request_match(uuid)','execute') then raise exception 'anonymous RPC execute'; end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('match_candidates','request_match','my_match_connections','respond_to_match') and p.prosecdef) then raise exception 'exposed security definer'; end if;
end $$;
rollback;
