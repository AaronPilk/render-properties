begin;
insert into auth.users(id,email) values
 ('e3000000-0000-4000-8000-000000000001','admin@example.test'),
 ('e3000000-0000-4000-8000-000000000002','vendor@example.test');
insert into public.user_roles(user_id,role) values
 ('e3000000-0000-4000-8000-000000000001','admin'),
 ('e3000000-0000-4000-8000-000000000002','vendor');
insert into auth.users(id,email)
select ('e4000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid, 'fixture'||lpad(i::text,3,'0')||'@example.test'
from generate_series(1,60) i;
insert into public.user_roles(user_id,role)
select ('e4000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,case when i<=30 then 'lender' else 'realtor' end
from generate_series(1,60) i;
insert into public.profiles(user_id,display_name)
select ('e4000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'Fixture Member '||lpad(i::text,3,'0')
from generate_series(1,60) i;
set local role authenticated;
select set_config('request.jwt.claim.sub','e3000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"e3000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
do $$ begin
 begin perform * from public.admin_search_professionals('fixture',null);raise exception 'AAL1 search allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claims','{"sub":"e3000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
do $$ begin
 if (select count(*) from public.admin_search_professionals('example.test',null))<>50 then raise exception 'bound or role filter failed';end if;
 if (select count(*) from public.admin_search_professionals('fixture','lender'))<>30 then raise exception 'lender filter failed';end if;
 if exists(select 1 from public.admin_search_professionals('fixture','realtor') where not ('realtor'=any(roles))) then raise exception 'incorrect role';end if;
 if (select count(*) from public.admin_search_professionals('FIXTURE MEMBER 045',null))<>1 then raise exception 'name search failed';end if;
 if (select count(*) from public.admin_search_professionals('fixture059@example.test',null))<>1 then raise exception 'email search failed';end if;
 if exists(select 1 from public.admin_search_professionals('%_',null)) then raise exception 'wildcard treated as pattern';end if;
 if exists(select 1 from public.admin_search_professionals('vendor@example.test',null)) then raise exception 'nonprofessional included';end if;
 begin perform * from public.admin_search_professionals('a',null);raise exception 'short query accepted';exception when invalid_parameter_value then null;end;
 begin perform * from public.admin_search_professionals(repeat('x',101),null);raise exception 'long query accepted';exception when invalid_parameter_value then null;end;
 begin perform * from public.admin_search_professionals('fixture','admin');raise exception 'invalid role accepted';exception when invalid_parameter_value then null;end;
 begin perform * from public.admin_search_professionals(E'bad\nquery',null);raise exception 'control chars accepted';exception when invalid_parameter_value then null;end;
end $$;
reset role;
delete from public.user_roles where user_id='e4000000-0000-4000-8000-000000000059';
set local role authenticated;
do $$ begin
 if exists(select 1 from public.admin_search_professionals('fixture059@example.test',null)) then raise exception 'revoked role returned';end if;
end $$;
select set_config('request.jwt.claim.sub','e3000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"e3000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
do $$ begin
 begin perform * from public.admin_search_professionals('fixture',null);raise exception 'nonadmin search allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform * from public.admin_search_professionals('fixture',null);raise exception 'anonymous search allowed';exception when insufficient_privilege then null;end;
end $$;
rollback;
