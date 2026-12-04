-- Disposable local database only. Synthetic fixtures are rolled back.
begin;
insert into auth.users (id, email) values
 ('40000000-0000-4000-8000-000000000001', 'admin@example.test'),
 ('40000000-0000-4000-8000-000000000002', 'member@example.test');
insert into public.profiles (user_id, display_name) values
 ('40000000-0000-4000-8000-000000000001', 'Admin'),
 ('40000000-0000-4000-8000-000000000002', 'Member');
insert into public.user_roles (user_id, role) values
 ('40000000-0000-4000-8000-000000000001', 'admin'),
 ('40000000-0000-4000-8000-000000000002', 'lender');
insert into public.leads (id, lead_type, city) values
 ('50000000-0000-4000-8000-000000000001', 'buyer', 'Test City'),
 ('50000000-0000-4000-8000-000000000002', 'seller', 'Sample City');
insert into public.matches (requester_id, recipient_id) values
 ('40000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","aal":"aal1"}', true);
do $$
begin
  if (select count(*) from public.leads) <> 0 then raise exception 'AAL1 admin can read other leads'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'AAL1 admin can read other profiles'; end if;
  begin
    perform public.admin_dashboard();
    raise exception 'AAL1 admin read dashboard';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","aal":"aal2"}', true);
do $$
declare dashboard jsonb;
begin
  dashboard := public.admin_dashboard();
  if (dashboard ->> 'profiles')::int <> 2 or (dashboard ->> 'leads')::int <> 2
     or (dashboard ->> 'matches')::int <> 1 or jsonb_array_length(dashboard -> 'recentLeads') <> 2
  then raise exception 'admin aggregate is incomplete'; end if;
  begin
    update public.leads set status = 'changed';
    raise exception 'admin modified lead through read-only API';
  exception when insufficient_privilege then null; end;
end $$;

-- A user who can satisfy MFA but lacks the admin role cannot access the data.
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000002","aal":"aal2", "user_metadata":{"role":"admin"}}', true);
do $$
begin
  if (select count(*) from public.leads) <> 0 then raise exception 'non-admin can read other leads'; end if;
  if (select count(*) from public.profiles) <> 1 then raise exception 'non-admin can read other profiles'; end if;
  begin
    perform public.admin_dashboard();
    raise exception 'non-admin or user metadata bypassed authorization';
  exception when insufficient_privilege then null; end;
end $$;

-- Role removal is enforced from the database immediately, without JWT refresh.
reset role;
delete from public.user_roles where user_id = '40000000-0000-4000-8000-000000000001' and role = 'admin';
set local role authenticated;
select set_config('request.jwt.claim.sub', '40000000-0000-4000-8000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","aal":"aal2"}', true);
do $$
begin
  if (select count(*) from public.leads) <> 0 then raise exception 'revoked admin retains lead access'; end if;
  begin
    perform public.admin_dashboard();
    raise exception 'revoked admin retains dashboard access';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin
    perform public.admin_dashboard();
    raise exception 'anonymous user read dashboard';
  exception when insufficient_privilege then null; end;
end $$;
rollback;
