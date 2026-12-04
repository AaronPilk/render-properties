begin;
insert into auth.users(id,email) values
 ('43000000-0000-4000-8000-000000000001','lender@example.test'),
 ('43000000-0000-4000-8000-000000000002','realtor@example.test');
insert into public.user_roles(user_id,role) values
 ('43000000-0000-4000-8000-000000000001','lender'),
 ('43000000-0000-4000-8000-000000000002','realtor');
insert into public.matching_preferences(user_id,discoverable) values
 ('43000000-0000-4000-8000-000000000001',true),
 ('43000000-0000-4000-8000-000000000002',true);
insert into public.matches(id,requester_id,recipient_id,status) values
 ('44000000-0000-4000-8000-000000000001','43000000-0000-4000-8000-000000000001','43000000-0000-4000-8000-000000000002','accepted');
set local role authenticated;
select set_config('request.jwt.claim.sub','43000000-0000-4000-8000-000000000001',true);
insert into public.member_messages(match_id,content) values('44000000-0000-4000-8000-000000000001','Synthetic message');
reset role;
delete from public.user_roles where user_id='43000000-0000-4000-8000-000000000002' and role='realtor';
set local role authenticated;
do $$ begin
 if exists(select 1 from public.member_messages) then raise exception 'remaining professional read message after partner role revoked'; end if;
 begin insert into public.member_messages(match_id,content) values('44000000-0000-4000-8000-000000000001','Denied');raise exception 'message after partner role revoke';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.my_match_connections() where id='44000000-0000-4000-8000-000000000001' and status='inactive' and counterpart_name='Unavailable member') then raise exception 'history not masked'; end if;
end $$;
select set_config('request.jwt.claim.sub','43000000-0000-4000-8000-000000000002',true);
do $$ begin
 if exists(select 1 from public.member_messages) then raise exception 'revoked professional read message'; end if;
 begin insert into public.member_messages(match_id,content) values('44000000-0000-4000-8000-000000000001','Denied');raise exception 'revoked professional sent';exception when insufficient_privilege then null;end;
 begin perform * from public.my_match_connections();raise exception 'revoked professional accessed directory';exception when insufficient_privilege then null;end;
 if not exists(select 1 from public.matches where id='44000000-0000-4000-8000-000000000001') then raise exception 'own match history lost';end if;
end $$;
reset role;
insert into public.user_roles(user_id,role) values ('43000000-0000-4000-8000-000000000002','realtor');
update public.matches set status='disconnected' where id='44000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','43000000-0000-4000-8000-000000000001',true);
select set_config('test.pending',public.request_match('43000000-0000-4000-8000-000000000002')::text,true);
reset role;
delete from public.user_roles where user_id='43000000-0000-4000-8000-000000000001' and role='lender';
set local role authenticated;
select set_config('request.jwt.claim.sub','43000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin perform public.respond_to_match(current_setting('test.pending')::uuid,'accepted');raise exception 'accepted after requester role removed';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin
 if not exists(select 1 from public.member_messages where match_id='44000000-0000-4000-8000-000000000001') then raise exception 'history deleted';end if;
end $$;
rollback;
