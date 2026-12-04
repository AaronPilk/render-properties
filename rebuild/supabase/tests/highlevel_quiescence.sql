-- Synthetic only: unknown outcomes cannot be closed while fresh.
begin;
insert into auth.users(id,email) values
 ('b2000000-0000-4000-8000-000000000001','queue-admin@example.test'),
 ('b2000000-0000-4000-8000-000000000002','queue-member@example.test');
insert into public.user_roles(user_id,role) values ('b2000000-0000-4000-8000-000000000001','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','b2000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.request_highlevel_provisioning('b2000000-0000-4000-8000-000000000002') as item_id \gset
reset role;
set local role service_role;
select public.claim_highlevel_provisioning(:'item_id') as attempt \gset
reset role;
set local role authenticated;
select set_config('test.quiescence_id',:'item_id',true);
do $$ begin
 begin perform public.mark_highlevel_uncertain(current_setting('test.quiescence_id')::uuid); raise exception 'fresh processing marked uncertain'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.highlevel_provisioning set updated_at=now()-interval '11 minutes' where id=:'item_id';
set local role authenticated;
select public.mark_highlevel_uncertain(:'item_id');
do $$ begin
 begin perform public.resolve_highlevel_uncertain(current_setting('test.quiescence_id')::uuid,'confirmed_absent',null); raise exception 'fresh uncertain outcome resolved'; exception when insufficient_privilege then null; end;
end $$;
reset role;
update public.highlevel_provisioning set updated_at=now()-interval '11 minutes' where id=:'item_id';
set local role authenticated;
select public.resolve_highlevel_uncertain(:'item_id','confirmed_absent',null);
reset role;
set local role service_role;
do $$ begin
 begin perform public.claim_highlevel_provisioning(current_setting('test.quiescence_id')::uuid); raise exception 'resolved job retried'; exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
