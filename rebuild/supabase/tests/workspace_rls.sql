-- Run only against an isolated, disposable local database after the migration.
-- All fixtures and changes are rolled back.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'one@example.test'),
  ('00000000-0000-4000-8000-000000000002', 'two@example.test'),
  ('00000000-0000-4000-8000-000000000003', 'three@example.test');
insert into public.profiles (user_id, display_name) values
  ('00000000-0000-4000-8000-000000000001', 'One'),
  ('00000000-0000-4000-8000-000000000002', 'Two');
insert into public.user_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000000001', 'lender'),
  ('00000000-0000-4000-8000-000000000002', 'realtor');
insert into public.organizations (id, name) values
  ('10000000-0000-4000-8000-000000000001', 'First Org'),
  ('10000000-0000-4000-8000-000000000002', 'Second Org');
insert into public.organization_memberships (organization_id, user_id, membership_role) values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'member'),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 'member');
insert into public.leads (id, lead_type) values
  ('20000000-0000-4000-8000-000000000001', 'buyer'),
  ('20000000-0000-4000-8000-000000000002', 'seller'),
  ('20000000-0000-4000-8000-000000000003', 'refinance');
insert into public.lead_access (lead_id, user_id, revoked_at) values
  ('20000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', null),
  ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', null),
  ('20000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000001', now());
insert into public.matches (id, requester_id, recipient_id) values
  ('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.profiles) <> 1 then raise exception 'profile isolation failed'; end if;
  if (select count(*) from public.user_roles) <> 1 then raise exception 'role isolation failed'; end if;
  if (select count(*) from public.organizations) <> 1 then raise exception 'organization isolation failed'; end if;
  if (select count(*) from public.organization_memberships) <> 1 then raise exception 'membership isolation failed'; end if;
  if (select count(*) from public.leads) <> 1 then raise exception 'lead grant or revocation isolation failed'; end if;
  if not exists (select 1 from public.leads where id = '20000000-0000-4000-8000-000000000001') then
    raise exception 'granted lead not visible';
  end if;
  if (select count(*) from public.matches) <> 1 then raise exception 'match participant visibility failed'; end if;
  update public.profiles set display_name = 'Updated' where user_id = '00000000-0000-4000-8000-000000000001';
  if not found then raise exception 'self profile update failed'; end if;
  update public.profiles set display_name = 'Unauthorized' where user_id = '00000000-0000-4000-8000-000000000002';
  if found then raise exception 'cross-user profile update succeeded'; end if;
  begin
    update public.profiles set user_id = '00000000-0000-4000-8000-000000000002';
    raise exception 'profile ownership transfer succeeded';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set avatar_path = 'another-user/private.jpg';
    raise exception 'client changed a server-managed avatar reference';
  exception when insufficient_privilege then null; end;
  begin
    update public.profiles set bio = repeat('x', 5001);
    raise exception 'unbounded profile bio accepted';
  exception when check_violation then null; end;
  begin
    insert into public.user_roles (user_id, role) values ('00000000-0000-4000-8000-000000000001', 'admin');
    raise exception 'self-granted admin role';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.lead_access (lead_id, user_id) values ('20000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001');
    raise exception 'self-granted access to lead';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.organization_memberships (organization_id, user_id, membership_role) values
      ('10000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000001', 'admin');
    raise exception 'self-granted organization membership';
  exception when insufficient_privilege then null; end;
  begin
    update public.matches set status = 'accepted';
    raise exception 'client changed a match';
  exception when insufficient_privilege then null; end;
  begin
    update public.leads set status = 'closed';
    raise exception 'client changed a lead';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.profiles (user_id) values ('00000000-0000-4000-8000-000000000003');
    raise exception 'cross-user profile creation succeeded';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.leads) <> 1 or not exists
    (select 1 from public.leads where id = '20000000-0000-4000-8000-000000000002')
  then raise exception 'second-user lead isolation failed'; end if;
  if (select count(*) from public.matches) <> 1 then raise exception 'recipient match visibility failed'; end if;
  if (select count(*) from public.organizations) <> 1 or not exists
    (select 1 from public.organizations where id = '10000000-0000-4000-8000-000000000002')
  then raise exception 'second-user organization isolation failed'; end if;
end $$;

-- Removing an explicit grant takes effect on the next read without waiting for
-- the user's session/JWT to refresh.
reset role;
update public.lead_access set revoked_at = now()
where lead_id = '20000000-0000-4000-8000-000000000001'
  and user_id = '00000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
do $$
begin
  if (select count(*) from public.leads) <> 0 then raise exception 'grant revocation not effective'; end if;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-000000000003","role":"authenticated"}', true);
insert into public.profiles (user_id, display_name) values ('00000000-0000-4000-8000-000000000003', 'Three');
do $$
begin
  if (select count(*) from public.leads) <> 0 then raise exception 'ungranted lead visible'; end if;
  if (select count(*) from public.matches) <> 0 then raise exception 'nonparticipant match visible'; end if;
  if (select count(*) from public.organizations) <> 0 then raise exception 'nonmember organization visible'; end if;
end $$;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claims', '{}', true);
do $$
begin
  if (select count(*) from public.profiles) <> 0 then raise exception 'profile visible with no identity'; end if;
  if (select count(*) from public.leads) <> 0 then raise exception 'lead visible with no identity'; end if;
end $$;
reset role;
set local role anon;
do $$
begin
  begin
    perform * from public.leads;
    raise exception 'anonymous lead read succeeded';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.profiles;
    raise exception 'anonymous profile read succeeded';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$
begin
  if has_table_privilege('anon', 'public.profiles', 'select') then raise exception 'anonymous profile access granted'; end if;
  if has_table_privilege('anon', 'public.leads', 'select') then raise exception 'anonymous lead access granted'; end if;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname in ('profiles','user_roles','organizations','organization_memberships','leads','lead_access','matches') and not c.relrowsecurity)
  then raise exception 'RLS is disabled on a foundation table'; end if;
end $$;
rollback;
