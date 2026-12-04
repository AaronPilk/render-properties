-- Disposable database, synthetic provider IDs, no Stripe calls.
begin;
insert into auth.users(id,email) values
 ('d1000000-0000-4000-8000-000000000001','billing-admin@example.test'),
 ('d1000000-0000-4000-8000-000000000002','billing-member@example.test'),
 ('d1000000-0000-4000-8000-000000000003','billing-other@example.test');
insert into public.user_roles(user_id,role) values ('d1000000-0000-4000-8000-000000000001','admin');
set local role authenticated;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin begin perform public.admin_link_stripe_subscription('d1000000-0000-4000-8000-000000000002','cus_synthetic','sub_synthetic',false); raise exception 'AAL1 admin linked subscription'; exception when insufficient_privilege then null; end; end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.admin_link_stripe_subscription('d1000000-0000-4000-8000-000000000002','cus_synthetic','sub_synthetic',false) as subid \gset
select public.admin_link_stripe_subscription('d1000000-0000-4000-8000-000000000002','cus_livefake','sub_livefake',true) as liveid \gset
do $$ begin if (select count(*) from public.admin_billing_accounts())<>2 then raise exception 'admin billing list missing or inaccessible'; end if; end $$;
reset role;
set local role service_role;
select (count(*)=0) as mode_isolated from public.claim_stripe_reconciliation(:'liveid',false) \gset
\if :mode_isolated
\else
 select 1/0;
\endif
select public.record_stripe_billing_event('evt_synthetic','customer.subscription.updated','sub_synthetic','cus_synthetic',false,100,repeat('a',64)) as first_event \gset
do $$ begin if public.record_stripe_billing_event('evt_synthetic','customer.subscription.updated','sub_synthetic','cus_synthetic',false,100,repeat('a',64)) then raise exception 'duplicate not idempotent'; end if;
 begin perform public.record_stripe_billing_event('evt_synthetic','customer.subscription.updated','sub_synthetic','cus_synthetic',false,100,repeat('b',64)); raise exception 'event identity conflict accepted'; exception when invalid_parameter_value then null; end;
end $$;
select * from public.claim_stripe_reconciliation(:'subid',false) \gset old_
select public.record_stripe_billing_event('evt_older','customer.subscription.updated','sub_synthetic','cus_synthetic',false,10,repeat('c',64));
select public.finish_stripe_reconciliation(:'subid',:'old_claim_id',:'old_generation','cus_synthetic',false,'active',null) as stale_applied \gset
\if :stale_applied
 select 1/0;
\endif
select * from public.claim_stripe_reconciliation(:'subid',false) \gset new_
select public.finish_stripe_reconciliation(:'subid',:'new_claim_id',:'new_generation','cus_synthetic',false,'active',null) as fresh_applied \gset
\if :fresh_applied
\else
 select 1/0;
\endif
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 if not exists(select 1 from public.member_billing_status() where status='active' and entitled) then raise exception 'reconciled member status missing'; end if;
 begin perform public.record_stripe_billing_event('evt_fake','customer.subscription.updated','sub_synthetic','cus_synthetic',false,100,repeat('a',64)); raise exception 'member forged event'; exception when insufficient_privilege then null; end;
 begin perform * from public.billing_provider_events; raise exception 'member saw event log'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
-- Even an older event arriving late invalidates entitlement until a fresh fetch.
select public.record_stripe_billing_event('evt_oldlate','customer.subscription.updated','sub_synthetic','cus_synthetic',false,1,repeat('d',64));
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
do $$ begin if not exists(select 1 from public.member_billing_status() where status='pending_reconciliation' and not entitled) then raise exception 'late event failed to invalidate'; end if; end $$;
reset role;
set local role service_role;
select * from public.claim_stripe_reconciliation(:'subid',false) \gset late_
select public.finish_stripe_reconciliation(:'subid',:'late_claim_id',:'late_generation','cus_synthetic',false,'active',null);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000003',true);
do $$ begin if (select count(*) from public.member_billing_status())<>0 then raise exception 'other member saw billing'; end if; end $$;
reset role;
do $$ begin
 if (select count(*) from public.billing_provider_events)<>3 then raise exception 'event log idempotency failed'; end if;
 begin update public.billing_provider_events set event_type='customer.subscription.deleted' where event_id='evt_synthetic'; raise exception 'event log modified'; exception when insufficient_privilege then null; end;
end $$;
-- Age verification and ensure a stale record is never entitled.
update public.billing_subscriptions set verified_at=now()-interval '25 hours' where id=:'subid';
set local role authenticated;
select set_config('request.jwt.claim.sub','d1000000-0000-4000-8000-000000000002',true);
do $$ begin if exists(select 1 from public.member_billing_status() where entitled) then raise exception 'expired verification retained entitlement'; end if; end $$;
reset role;
set local role service_role;
select * from public.claim_stripe_reconciliation(:'subid',false) \gset expired_
select public.finish_stripe_reconciliation(:'subid',:'expired_claim_id',:'expired_generation','cus_synthetic',false,'canceled',null);
reset role;
set local role authenticated;
do $$ begin if not exists(select 1 from public.member_billing_status() where status='canceled' and not entitled) then raise exception 'cancellation not applied'; end if; end $$;
reset role;
rollback;
