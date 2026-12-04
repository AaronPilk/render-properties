-- Synthetic queue and profiles; no provider calls, rollback all records.
begin;
insert into auth.users(id,email) values
 ('f1000000-0000-4000-8000-000000000001','jobs-admin@example.test'),
 ('f1000000-0000-4000-8000-000000000002','jobs-member@example.test'),
 ('f1000000-0000-4000-8000-000000000003','jobs-unrelated@example.test');
insert into public.user_roles(user_id,role) values ('f1000000-0000-4000-8000-000000000001','admin');
insert into public.profiles(user_id,display_name,company_name) values ('f1000000-0000-4000-8000-000000000002','Synthetic Member','Synthetic Brokerage');
set local role authenticated;
select set_config('request.jwt.claim.sub','f1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.request_highlevel_provisioning('f1000000-0000-4000-8000-000000000002') as job_id \gset
-- Even an admin cannot inspect the service-only job queue or claim-scoped name.
do $$ begin
 begin perform public.pending_highlevel_jobs(); raise exception 'admin inspected service queue'; exception when insufficient_privilege then null; end;
 begin perform public.highlevel_provisioning_name('f1000000-0000-4000-8000-000000000002'); raise exception 'admin inspected claim name'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
do $$ begin
 if (select count(*) from public.pending_highlevel_jobs())<>1 then raise exception 'requested queue entry missing'; end if;
 begin perform public.highlevel_provisioning_name('f1000000-0000-4000-8000-000000000002'); raise exception 'unclaimed name exposed'; exception when insufficient_privilege then null; end;
 begin perform public.highlevel_provisioning_name('f1000000-0000-4000-8000-000000000003'); raise exception 'unrelated name exposed'; exception when insufficient_privilege then null; end;
end $$;
select public.claim_highlevel_provisioning(:'job_id') as claim_id \gset
do $$ begin
 if (select count(*) from public.pending_highlevel_jobs())<>0 then raise exception 'claimed job still in queue'; end if;
 if public.highlevel_provisioning_name('f1000000-0000-4000-8000-000000000002') <> 'Synthetic Brokerage' then raise exception 'incorrect claimed profile'; end if;
end $$;
select public.complete_highlevel_provisioning(:'job_id',:'claim_id','unknown',null);
do $$ begin
 if (select count(*) from public.pending_highlevel_jobs())<>0 then raise exception 'uncertain job was retried'; end if;
 begin perform public.highlevel_provisioning_name('f1000000-0000-4000-8000-000000000002'); raise exception 'completed claim exposed name'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.pending_highlevel_jobs(); raise exception 'anonymous inspected queue'; exception when insufficient_privilege then null; end;
 begin perform public.highlevel_provisioning_name('f1000000-0000-4000-8000-000000000002'); raise exception 'anonymous inspected name'; exception when insufficient_privilege then null; end;
end $$;
rollback;
