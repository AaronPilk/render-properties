-- Disposable local database only; no provider calls, all data synthetic.
begin;
insert into auth.users(id,email) values
 ('93000000-0000-4000-8000-000000000001','admin@example.test'),
 ('93000000-0000-4000-8000-000000000002','target@example.test');
insert into public.user_roles(user_id,role) values ('93000000-0000-4000-8000-000000000001','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.request_highlevel_provisioning('93000000-0000-4000-8000-000000000002');
reset role;
select set_config('test.context_id',(select id::text from public.highlevel_provisioning where target_user_id='93000000-0000-4000-8000-000000000002'),true);
set local role authenticated;
do $$
begin
  begin perform public.highlevel_claim_context(current_setting('test.context_id')::uuid,'00000000-0000-4000-8000-000000000000'); raise exception 'authenticated user obtained claim context'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
do $$
declare item uuid := current_setting('test.context_id')::uuid; attempt uuid;
begin
  attempt := public.claim_highlevel_provisioning(item);
  if public.highlevel_claim_context(item,attempt) <> '93000000-0000-4000-8000-000000000002'::uuid then raise exception 'claim target incorrect'; end if;
  begin perform public.highlevel_claim_context(item,'00000000-0000-4000-8000-000000000000'); raise exception 'incorrect claim accepted'; exception when insufficient_privilege then null; end;
  perform public.complete_highlevel_provisioning(item,attempt,'unknown',null);
  begin perform public.highlevel_claim_context(item,attempt); raise exception 'completed claim still accessible'; exception when insufficient_privilege then null; end;
end $$;
rollback;
