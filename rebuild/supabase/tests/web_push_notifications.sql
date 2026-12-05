-- Synthetic subscriptions and sessions only; all changes rollback.
begin;
insert into auth.users(id,email) values ('b9000000-0000-4000-8000-000000000001','push-one@example.test'),('b9000000-0000-4000-8000-000000000002','push-two@example.test');
insert into auth.sessions(id,user_id) values ('b9100000-0000-4000-8000-000000000001','b9000000-0000-4000-8000-000000000001'),('b9100000-0000-4000-8000-000000000002','b9000000-0000-4000-8000-000000000002');
insert into public.user_roles(user_id,role) select id,'realtor' from auth.users where id::text like 'b9000000%';
set local role authenticated;
select set_config('request.jwt.claim.sub','b9000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"b9100000-0000-4000-8000-000000000001"}',true);
do $$ begin
 begin perform public.enroll_push_device('https://evil.example/a',repeat('A',87),repeat('A',22),null); raise exception 'arbitrary provider allowed'; exception when invalid_parameter_value then null; end;
 begin perform public.enroll_push_device('https://fcm.googleapis.com.evil.example/a',repeat('A',87),repeat('A',22),null); raise exception 'spoofed provider allowed'; exception when invalid_parameter_value then null; end;
 perform public.enroll_push_device('https://fcm.googleapis.com/fcm/send/synthetic:token',repeat('A',87),repeat('A',22),null);
 if not public.push_device_enabled('https://fcm.googleapis.com/fcm/send/synthetic:token') then raise exception 'enrollment not visible to owner'; end if;
 begin perform * from render_push_private.subscriptions; raise exception 'private subscriptions exposed'; exception when insufficient_privilege then null; end;
 begin perform * from public.claim_push_deliveries(); raise exception 'member can claim deliveries'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','b9000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"session_id":"b9100000-0000-4000-8000-000000000002"}',true);
do $$ begin
 if public.push_device_enabled('https://fcm.googleapis.com/fcm/send/synthetic:token') then raise exception 'device ownership exposed'; end if;
 perform public.unenroll_push_device('https://fcm.googleapis.com/fcm/send/synthetic:token');
 begin perform public.enroll_push_device('https://fcm.googleapis.com/fcm/send/synthetic:token',repeat('A',87),repeat('A',22),null); raise exception 'cross-account endpoint takeover allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into public.member_notifications(user_id,event_kind,entity_id) values ('b9000000-0000-4000-8000-000000000001','message_received',gen_random_uuid());
set local role service_role;
do $$ declare claimed record; begin
 select * into claimed from public.claim_push_deliveries();
 if claimed.endpoint is distinct from 'https://fcm.googleapis.com/fcm/send/synthetic:token' then raise exception 'eligible device not claimed'; end if;
 if exists(select 1 from public.claim_push_deliveries()) then raise exception 'concurrent duplicate claim'; end if;
 perform public.finish_push_delivery(claimed.delivery_id,claimed.claim_id,'accepted');
end $$;
reset role;
insert into public.member_notifications(user_id,event_kind,entity_id)
select 'b9000000-0000-4000-8000-000000000001','message_received',gen_random_uuid() from generate_series(1,25);
set local role service_role;
do $$ declare item record; claimed integer:=0; begin
 for item in select * from public.claim_push_deliveries() loop
   claimed:=claimed+1; perform public.finish_push_delivery(item.delivery_id,item.claim_id,'accepted');
 end loop;
 if claimed<>20 then raise exception 'expected bounded 20-delivery batch, got %',claimed; end if;
end $$;
reset role;
delete from public.user_roles where user_id='b9000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','b9000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"session_id":"b9100000-0000-4000-8000-000000000001"}',true);
do $$ begin if public.push_device_enabled('https://fcm.googleapis.com/fcm/send/synthetic:token') then raise exception 'revoked role still sees device enabled'; end if; end $$;
set local role service_role;
do $$ begin if exists(select 1 from public.claim_push_deliveries()) then raise exception 'revoked role can still receive push'; end if; end $$;
reset role;
insert into public.user_roles(user_id,role) values('b9000000-0000-4000-8000-000000000001','realtor');
delete from auth.sessions where id='b9100000-0000-4000-8000-000000000001';
set local role service_role;
do $$ begin if exists(select 1 from public.claim_push_deliveries()) then raise exception 'revoked session can still receive push'; end if; end $$;
rollback;
