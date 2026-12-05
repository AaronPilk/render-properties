-- Synthetic-only packages, ownership and expiry checks; no remote data.
begin;
insert into auth.users(id,email) values
 ('c7000000-0000-4000-8000-000000000001','package-admin@example.test'),
 ('c7000000-0000-4000-8000-000000000002','package-lender@example.test'),
 ('c7000000-0000-4000-8000-000000000003','package-other@example.test');
insert into public.user_roles(user_id,role) values
 ('c7000000-0000-4000-8000-000000000001','admin'),
 ('c7000000-0000-4000-8000-000000000002','lender'),
 ('c7000000-0000-4000-8000-000000000003','lender');
insert into public.leads(id,lead_type,postal_code) values
 ('c7100000-0000-4000-8000-000000000001','buyer','00071'),
 ('c7100000-0000-4000-8000-000000000002','seller','00072'),
 ('c7100000-0000-4000-8000-000000000003','buyer','00073'),
 ('c7100000-0000-4000-8000-000000000004','buyer','00074'),
 ('c7100000-0000-4000-8000-000000000005','buyer','00071');
insert into public.consumer_inquiries(id,kind,contact_name,contact_email,postal_code,consent_version) values
 ('c7200000-0000-4000-8000-000000000001','buyer','Synthetic Routing','routing@example.test','00071','inquiry-contact-v1');
set local role authenticated;
select set_config('request.jwt.claim.sub','c7000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.admin_create_territory('00071','Synthetic package ZIP one',true);
select public.admin_create_territory('00072','Synthetic package ZIP two',true);
select set_config('test.expired_territory',(public.admin_create_territory('00073','Synthetic expired ZIP',true))::text,true);
select set_config('test.future_territory',(public.admin_create_territory('00074','Synthetic future ZIP',true))::text,true);
select public.admin_grant_territory(current_setting('test.expired_territory')::uuid,'c7000000-0000-4000-8000-000000000002',now()-interval '2 days',now()-interval '1 day');
select public.admin_grant_territory(current_setting('test.future_territory')::uuid,'c7000000-0000-4000-8000-000000000002',now()+interval '1 day',now()+interval '2 days');
select set_config('test.routing_package',(public.admin_grant_territory_package('Synthetic two ZIP package','c7000000-0000-4000-8000-000000000002',array['00071','00072'],now()-interval '1 hour',now()+interval '1 hour'))::text,true);
do $$ begin
 if (public.admin_territory_routing_policy()->>'enabled')::boolean then raise exception 'routing defaults on'; end if;
 if (select total_grants from public.admin_territory_packages() limit 1)<>2 then raise exception 'package missing grants'; end if;
 begin perform public.admin_grant_territory_package('Conflict','c7000000-0000-4000-8000-000000000003',array['00071','00072'],now(),now()+interval '1 hour'); raise exception 'sold overlapping ZIPs'; exception when exclusion_violation then null; end;
 begin perform public.admin_grant_territory_package('Bad ZIP','c7000000-0000-4000-8000-000000000003',array['00070','00071'],now(),now()+interval '1 hour'); raise exception 'unknown ZIP accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.admin_grant_territory_package('Duplicate','c7000000-0000-4000-8000-000000000003',array['00071','00071'],now(),now()+interval '1 hour'); raise exception 'duplicate ZIP accepted'; exception when invalid_parameter_value then null; end;
 if (select count(*) from public.admin_territory_packages())<>1 then raise exception 'failed package leaked rows'; end if;
 if public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000001')->>'status'<>'outside_scope' then raise exception 'member lead stolen by default'; end if;
end $$;
select public.admin_save_territory_routing_policy(false,'all_unowned');
do $$ begin
 if public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000001')->>'status'<>'disabled' then raise exception 'disabled routing assigned lead'; end if;
end $$;
select public.admin_save_territory_routing_policy(true,'all_unowned');
do $$ begin
 if public.admin_preview_territory_route('c7100000-0000-4000-8000-000000000001')->>'status'<>'ready' then raise exception 'preview failed'; end if;
 if public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000001')->>'status'<>'routed' then raise exception 'valid lead not routed'; end if;
 if public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000001')->>'status'<>'already_owned' then raise exception 'routing not idempotent'; end if;
 if public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000003')->>'status'<>'no_active_owner' then raise exception 'expired owner accepted'; end if;
 if public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000004')->>'status'<>'no_active_owner' then raise exception 'future owner accepted'; end if;
end $$;
select public.admin_save_territory_routing_policy(true,'render_inquiries');
select set_config('test.routing_converted',(public.admin_convert_inquiry('c7200000-0000-4000-8000-000000000001'))::text,true);
do $$ begin
 if (select lender_id from public.admin_lead_workflow_state(current_setting('test.routing_converted')::uuid)) is distinct from 'c7000000-0000-4000-8000-000000000002'::uuid then raise exception 'reviewed Render inquiry not assigned'; end if;
end $$;
-- Existing lender keeps historical ownership when future territory routing stops.
select public.admin_revoke_territory_package(current_setting('test.routing_package')::uuid);
select public.admin_save_territory_routing_policy(true,'all_unowned');
do $$ begin
 if public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000002')->>'status'<>'no_active_owner' then raise exception 'revoked package received lead'; end if;
 if public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000001')->>'status'<>'already_owned' then raise exception 'historical ownership changed'; end if;
end $$;
select set_config('request.jwt.claim.sub','c7000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin perform public.admin_save_territory_routing_policy(true,'all_unowned'); raise exception 'lender changed policy'; exception when insufficient_privilege then null; end;
 begin perform public.admin_route_lead_by_territory('c7100000-0000-4000-8000-000000000005'); raise exception 'lender self-assigned'; exception when insufficient_privilege then null; end;
 begin perform * from public.territory_packages; raise exception 'raw package visible'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','c7000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin begin perform public.admin_territory_routing_policy(); raise exception 'AAL1 read policy'; exception when insufficient_privilege then null; end; end $$;
reset role;
do $$ begin
 if (select count(*) from public.territory_lead_routes where lead_id in ('c7100000-0000-4000-8000-000000000001',current_setting('test.routing_converted')::uuid))<>2 then raise exception 'route audit duplicate or missing'; end if;
 if exists(select 1 from public.lead_contact_permissions where lead_id in ('c7100000-0000-4000-8000-000000000001',current_setting('test.routing_converted')::uuid)) then raise exception 'routing authorized contact disclosure'; end if;
end $$;
set local role anon;
do $$ begin begin perform public.admin_territory_packages(); raise exception 'anonymous read packages'; exception when insufficient_privilege then null; end; end $$;
rollback;
