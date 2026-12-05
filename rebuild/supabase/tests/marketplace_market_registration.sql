-- Disposable synthetic PostgreSQL only. Everything rolls back; no hosted traffic.
begin;
insert into auth.users(id,email) values
 ('f5000000-0000-4000-8000-000000000001','market-admin@example.test'),
 ('f5000000-0000-4000-8000-000000000002','market-member@example.test'),
 ('f5000000-0000-4000-8000-000000000003','market-other@example.test'),
 ('f5000000-0000-4000-8000-000000000004','market-mfa@example.test');
insert into public.user_roles(user_id,role) values('f5000000-0000-4000-8000-000000000001','admin');
insert into auth.mfa_factors(user_id,status) values('f5000000-0000-4000-8000-000000000004','verified');
create temporary table marketplace_test_state(name text primary key,value jsonb);
grant all on marketplace_test_state to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
  begin perform public.admin_marketplace_markets(); raise exception 'AAL1 admin read allowed'; exception when insufficient_privilege then null; end;
  begin perform public.admin_save_marketplace_market('{}'); raise exception 'AAL1 admin write allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ declare first jsonb; second jsonb; inactive jsonb; history jsonb; bad jsonb; begin
  if public.admin_marketplace_markets()<>'[]'::jsonb then raise exception 'Migration seeded real markets'; end if;
  first:=public.admin_save_marketplace_market('{"code":"SYNTH-A","name":"Synthetic Western Market","boundaryReference":"Synthetic boundary v1, not a live DMA","timeZone":"America/Los_Angeles","active":true,"changeReason":"Synthetic settings fixture"}');
  if first->>'loPriceCents'<>'4900' or first->>'realtorPriceCents'<>'3400'
    or first->>'minimumPurchaseCents'<>'50000' or first->>'lowBalanceAlertCents'<>'5000'
    or first->>'targetAcquisitionCostCents'<>'2500' or first->>'effectiveRealtorAcquisitionCeilingCents'<>'3399'
    or first->>'opensAt'<>'09:00' or first->>'closesAt'<>'19:00' or first->>'duplicateWindowDays'<>'30' then
    raise exception 'Richard defaults or safeguard changed'; end if;
  insert into marketplace_test_state values('first',first);
  if (public.marketplace_markets()->0)?'changeReason' then raise exception 'admin change reason exposed to members'; end if;
  bad:='{"code":"BAD","name":"Invalid market","boundaryReference":"Test reference","timeZone":"America/New_York","changeReason":"Invalid fixture"}';
  begin perform public.admin_save_marketplace_market(bad||'{"timeZone":"EST"}'); raise exception 'timezone abbreviation accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"targetAcquisitionCostCents":3400}'); raise exception 'CAC equal to Realtor price accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"realtorAcquisitionCeilingCents":3501}'); raise exception 'CAC above hard ceiling accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"loPriceCents":3400}'); raise exception 'Realtor equal price accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"minimumPurchaseCents":0}'); raise exception 'zero minimum accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"realtorPriceCents":34.5}'); raise exception 'fractional cents accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"active":"true"}'); raise exception 'string activation accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"opensAt":"19:00","closesAt":"09:00"}'); raise exception 'overnight hours accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"duplicateWindowDays":null}'); raise exception 'null protection accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.admin_save_marketplace_market(bad||'{"balance":50000}'); raise exception 'unknown money key accepted'; exception when invalid_parameter_value then null; end;
  inactive:=public.admin_save_marketplace_market('{"code":"SYNTH-B","name":"Synthetic Eastern Market","boundaryReference":"Synthetic boundary v1","timeZone":"America/New_York","changeReason":"Synthetic inactive fixture"}');
  insert into marketplace_test_state values('inactive',inactive);
  if jsonb_array_length(public.admin_marketplace_markets())<>2 or jsonb_array_length(public.marketplace_markets())<>1 then raise exception 'inactive exposure wrong'; end if;
  second:=public.admin_save_marketplace_market(jsonb_build_object('id',first->>'id','expectedVersion',1,'code','SYNTH-A','name','Synthetic Western Market','boundaryReference','Synthetic boundary v2','timeZone','America/Los_Angeles','active',true,'loPriceCents',5900,'realtorPriceCents',3900,'changeReason','Synthetic price revision'));
  if second->>'version'<>'2' then raise exception 'version not advanced'; end if;
  history:=public.admin_marketplace_market_history((first->>'id')::uuid);
  if jsonb_array_length(history)<>2 or history->1->>'loPriceCents'<>'4900' or history->1->>'boundaryReference'<>first->>'boundaryReference' then raise exception 'old terms rewritten'; end if;
  begin perform public.admin_save_marketplace_market(jsonb_build_object('id',first->>'id','expectedVersion',1,'code','SYNTH-A','name','Stale edit','boundaryReference','Synthetic v3','timeZone','America/Los_Angeles','changeReason','Stale edit')); raise exception 'stale version overwritten'; exception when serialization_failure then null; end;
  begin select to_jsonb(m) from public.marketplace_markets m; raise exception 'direct table read allowed'; exception when insufficient_privilege then null; end;
  begin update public.marketplace_market_versions set settings='{}'; raise exception 'direct history edit allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ declare result jsonb; chosen uuid; bad jsonb; begin
  begin perform public.admin_marketplace_markets(); raise exception 'member admin read'; exception when insufficient_privilege then null; end;
  begin perform public.admin_marketplace_market_history((select (value->>'id')::uuid from marketplace_test_state where name='first')); raise exception 'member history read'; exception when insufficient_privilege then null; end;
  begin perform public.admin_set_marketplace_registration_block(auth.uid(),false,'Self unblock'); raise exception 'self unblocked'; exception when insufficient_privilege then null; end;
  bad:='{"role":"realtor","licenseNumber":"SYNTH-123","licenseState":"FL","marketIds":[],"attested":true}';
  begin perform public.save_marketplace_registration(bad||'{"role":"admin"}'); raise exception 'admin self grant'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration(bad||'{"user_id":"f5000000-0000-4000-8000-000000000003"}'); raise exception 'other user write'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration(bad||'{"attested":false}'); raise exception 'no attestation'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration(bad||'{"licenseState":"ZZ"}'); raise exception 'invalid state'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration(bad||'{"licenseNumber":123456}'); raise exception 'numeric license coerced'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration(bad||'{"licenseNumber":null}'); raise exception 'missing license'; exception when invalid_parameter_value then null; end;
  result:=public.save_marketplace_registration(bad);
  if result->>'version'<>'1' or result->>'role'<>'realtor' or result->'marketIds'<>'[]' then raise exception 'free registration without markets failed'; end if;
  if not exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='realtor') then raise exception 'free role not established'; end if;
  if exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role in ('admin','vendor')) then raise exception 'unrelated role escalated'; end if;
  select (value->>'id')::uuid into chosen from marketplace_test_state where name='first';
  result:=public.save_marketplace_registration(bad||jsonb_build_object('expectedVersion',1,'marketIds',jsonb_build_array(chosen)));
  if result->>'version'<>'2' or result->'marketVersions'->>chosen::text<>'2' then raise exception 'declaration boundary snapshot missing'; end if;
  insert into marketplace_test_state values('registration',result);
  begin perform public.save_marketplace_registration(bad||'{"expectedVersion":1}'); raise exception 'stale declaration overwritten'; exception when serialization_failure then null; end;
  begin perform public.save_marketplace_registration(bad||jsonb_build_object('expectedVersion',2,'marketIds',jsonb_build_array(chosen,chosen))); raise exception 'duplicate markets accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration(bad||jsonb_build_object('expectedVersion',2,'marketIds',jsonb_build_array((select value->>'id' from marketplace_test_state where name='inactive')))); raise exception 'inactive registration accepted'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration('{"role":"lender","mortgageLicensingKind":"federally_registered","federallyCharteredEmployer":"Synthetic Bank","marketIds":[],"attested":true}'); raise exception 'federal missing NMLS'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration('{"role":"lender","nmlsId":"123456","mortgageLicensingKind":"federally_registered","marketIds":[],"attested":true}'); raise exception 'federal missing employer'; exception when invalid_parameter_value then null; end;
  begin perform public.save_marketplace_registration('{"role":"lender","nmlsId":"123456","mortgageLicensingKind":"state_licensed","marketIds":[],"attested":true}'); raise exception 'state license missing state'; exception when invalid_parameter_value then null; end;
  result:=public.save_marketplace_registration('{"role":"lender","nmlsId":"123456","mortgageLicensingKind":"federally_registered","federallyCharteredEmployer":"Synthetic Bank","marketIds":[],"attested":true}');
  if result->>'nmlsId'<>'123456' or result->>'mortgageLicensingKind'<>'federally_registered' then raise exception 'federal declaration failed'; end if;
  if jsonb_array_length(public.my_marketplace_registrations())<>2 then raise exception 'own registration missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2","user_metadata":{"role":"admin"}}',true);
do $$ begin
  if public.my_marketplace_registrations()<>'[]'::jsonb then raise exception 'other registration leaked'; end if;
  begin perform public.admin_marketplace_markets(); raise exception 'editable metadata trusted'; exception when insufficient_privilege then null; end;
  begin select to_jsonb(r) from public.marketplace_registration_versions r; raise exception 'direct declaration access'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
  begin perform public.marketplace_markets(); raise exception 'enrolled MFA bypass read'; exception when insufficient_privilege then null; end;
  begin perform public.save_marketplace_registration('{"role":"realtor","licenseNumber":"SYNTH-123","licenseState":"FL","marketIds":[],"attested":true}'); raise exception 'enrolled MFA bypass write'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ declare first jsonb; begin
  select value into first from marketplace_test_state where name='first';
  perform public.admin_save_marketplace_market(jsonb_build_object('id',first->>'id','expectedVersion',2,'code','SYNTH-A','name','Synthetic Western Market','boundaryReference','Synthetic changed boundary v3','timeZone','America/Los_Angeles','active',false,'changeReason','Synthetic market retirement'));
end $$;
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000002',true);
do $$ declare saved jsonb; begin
  if public.marketplace_markets()<>'[]'::jsonb then raise exception 'inactive market visible'; end if;
  select j into saved from jsonb_array_elements(public.my_marketplace_registrations()) j where j->>'role'='realtor';
  if saved->'marketVersions'<>(select value->'marketVersions' from marketplace_test_state where name='registration') then raise exception 'market edits rewrote attestation'; end if;
  saved:=public.save_marketplace_registration(jsonb_build_object('role','realtor','expectedVersion',2,'licenseNumber','SYNTH-UPDATED','licenseState','FL','marketIds',saved->'marketIds','attested',true));
  if saved->'marketVersions'<>(select value->'marketVersions' from marketplace_test_state where name='registration') then raise exception 'inactive retained coverage changed'; end if;
end $$;
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000001',true);
select public.admin_set_marketplace_registration_block('f5000000-0000-4000-8000-000000000002',true,'Synthetic blocked registration');
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000002',true);
do $$ begin
  begin perform public.save_marketplace_registration('{"role":"realtor","expectedVersion":3,"licenseNumber":"SYNTH-123","licenseState":"FL","marketIds":[],"attested":true}'); raise exception 'blocked member self registered'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  if (select count(*) from public.marketplace_registration_control_audit)<>1 then raise exception 'block audit missing'; end if;
  if (select count(*) from public.marketplace_registration_versions)<>4 then raise exception 'failed declarations leaked rows'; end if;
  begin update public.marketplace_market_versions set change_reason='Changed'; raise exception 'market history mutable'; exception when insufficient_privilege then null; end;
  begin delete from public.marketplace_registration_versions; raise exception 'declaration history mutable'; exception when insufficient_privilege then null; end;
  begin delete from public.marketplace_registration_control_audit; raise exception 'control audit mutable'; exception when insufficient_privilege then null; end;
  if exists(select 1 from public.leads) then raise exception 'registration created leads'; end if;
end $$;
delete from public.user_roles where user_id='f5000000-0000-4000-8000-000000000001' and role='admin';
set local role authenticated;
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000001',true);
do $$ begin
  begin perform public.admin_marketplace_markets(); raise exception 'revoked admin kept access'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role anon;
do $$ begin
  begin perform public.marketplace_markets(); raise exception 'anonymous market access'; exception when insufficient_privilege then null; end;
  begin perform public.save_marketplace_registration('{}'); raise exception 'anonymous registration'; exception when insufficient_privilege then null; end;
end $$;
rollback;
