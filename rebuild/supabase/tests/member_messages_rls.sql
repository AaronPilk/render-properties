-- Run only in an isolated synthetic database. Fixtures are rolled back.
begin;
insert into auth.users (id, email) values
 ('60000000-0000-4000-8000-000000000001', 'first@example.test'),
 ('60000000-0000-4000-8000-000000000002', 'second@example.test'),
 ('60000000-0000-4000-8000-000000000003', 'other@example.test');
insert into public.user_roles(user_id,role) values
 ('60000000-0000-4000-8000-000000000001','lender'),
 ('60000000-0000-4000-8000-000000000002','realtor'),
 ('60000000-0000-4000-8000-000000000003','realtor');
insert into public.matches (id, requester_id, recipient_id, status) values
 ('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'accepted'),
 ('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', 'pending');

set local role authenticated;
select set_config('request.jwt.claim.sub', '60000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.member_messages (match_id, content) values ('70000000-0000-4000-8000-000000000001', 'A synthetic note');
do $$
begin
  if not exists (select 1 from public.member_messages where sender_id = '60000000-0000-4000-8000-000000000001') then raise exception 'sender was not derived from auth'; end if;
  begin
    insert into public.member_messages (match_id, sender_id, content) values ('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'spoof');
    raise exception 'sender spoof succeeded';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.member_messages (match_id, content) values ('70000000-0000-4000-8000-000000000002', 'pending match');
    raise exception 'pending match accepted message';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.member_messages (match_id, content) values ('70000000-0000-4000-8000-000000000001', repeat('x', 4001));
    raise exception 'oversize content accepted';
  exception when check_violation then null; end;
  begin
    insert into public.member_messages (match_id, content) values ('70000000-0000-4000-8000-000000000001', E' \n\t ');
    raise exception 'blank content accepted';
  exception when check_violation then null; end;
  begin
    update public.member_messages set content = 'edited';
    raise exception 'message update succeeded';
  exception when insufficient_privilege then null; end;
  begin
    delete from public.member_messages;
    raise exception 'message deletion succeeded';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', '60000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$ begin if (select count(*) from public.member_messages) <> 1 then raise exception 'other participant cannot read'; end if; end $$;
insert into public.member_messages (match_id, content) values ('70000000-0000-4000-8000-000000000001', 'A synthetic reply');

select set_config('request.jwt.claim.sub', '60000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.member_messages) <> 0 then raise exception 'nonparticipant read messages'; end if;
  begin
    insert into public.member_messages (match_id, content) values ('70000000-0000-4000-8000-000000000001', 'intrusion');
    raise exception 'nonparticipant sent a message';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
update public.matches set status = 'declined' where id = '70000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '60000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"60000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.member_messages) <> 0 then raise exception 'revoked match can still read history'; end if;
  begin
    insert into public.member_messages (match_id, content) values ('70000000-0000-4000-8000-000000000001', 'after revocation');
    raise exception 'revoked match accepted message';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  begin perform * from public.member_messages; raise exception 'anonymous message read';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
