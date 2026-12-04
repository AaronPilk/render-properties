begin;
insert into auth.users(id) values ('e2000000-0000-4000-8000-000000000001'),('e2000000-0000-4000-8000-000000000002'),('e2000000-0000-4000-8000-000000000003');
insert into public.user_roles(user_id,role) values ('e2000000-0000-4000-8000-000000000001','lender'),('e2000000-0000-4000-8000-000000000002','realtor');
insert into public.matches(id,requester_id,recipient_id) values ('e2000000-0000-4000-8000-000000000010','e2000000-0000-4000-8000-000000000001','e2000000-0000-4000-8000-000000000002');
update public.matches set status='accepted' where id='e2000000-0000-4000-8000-000000000010';
select set_config('request.jwt.claim.sub','e2000000-0000-4000-8000-000000000001',true);
insert into public.member_messages(match_id,sender_id,content) values ('e2000000-0000-4000-8000-000000000010','e2000000-0000-4000-8000-000000000001','Synthetic test message');
set local role authenticated;
select set_config('request.jwt.claim.sub','e2000000-0000-4000-8000-000000000002',true);
do $$ declare note uuid; begin
  if (select count(*) from public.member_notifications) <> 2 then raise exception 'recipient should see request and message'; end if;
  select id into note from public.member_notifications where event_kind='message_received';
  if not public.mark_notification_read(note) then raise exception 'own mark read failed'; end if;
  if (select read_at from public.member_notifications where id=note) is null then raise exception 'read timestamp absent'; end if;
  begin
    insert into public.member_notifications(user_id,event_kind,entity_id) values (auth.uid(),'message_received',gen_random_uuid());
    raise exception 'notification forging allowed';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','e2000000-0000-4000-8000-000000000003',true);
do $$ begin
  if exists(select 1 from public.member_notifications) then raise exception 'unrelated user can see notifications'; end if;
  if public.mark_notification_read('e2000000-0000-4000-8000-000000000010') then raise exception 'unknown notification writable'; end if;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.member_notifications where user_id='e2000000-0000-4000-8000-000000000001' and event_kind='match_accepted') <> 1 then raise exception 'acceptance notice absent'; end if;
end $$;
rollback;
