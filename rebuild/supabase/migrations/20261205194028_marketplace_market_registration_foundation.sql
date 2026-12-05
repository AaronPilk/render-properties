-- Richard's final December 5 answers. Local, additive marketplace configuration
-- and self-reported registration only: no payment, balance, assignment or campaign
-- effects. A configured active market is selectable, not permission to run ads.
create schema render_marketplace_private;
revoke all on schema render_marketplace_private from public, anon, authenticated;
grant usage on schema render_marketplace_private to authenticated;

create table public.marketplace_markets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  current_version integer not null,
  created_at timestamptz not null default now()
);
create table public.marketplace_market_versions (
  market_id uuid not null references public.marketplace_markets(id),
  version integer not null check(version > 0),
  settings jsonb not null check(jsonb_typeof(settings) = 'object'),
  changed_by uuid not null references auth.users(id),
  change_reason text not null,
  created_at timestamptz not null default now(),
  primary key(market_id, version)
);
alter table public.marketplace_markets add constraint marketplace_market_current_fk
  foreign key(id,current_version) references public.marketplace_market_versions(market_id,version)
  deferrable initially deferred;
create index marketplace_market_versions_actor_idx on public.marketplace_market_versions(changed_by);

create table public.marketplace_registrations (
  user_id uuid not null references auth.users(id),
  professional_role text not null check(professional_role in ('lender','realtor')),
  current_version integer not null,
  primary key(user_id,professional_role)
);
create table public.marketplace_registration_versions (
  id uuid not null unique default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  professional_role text not null check(professional_role in ('lender','realtor')),
  version integer not null check(version > 0),
  declaration jsonb not null check(jsonb_typeof(declaration) = 'object'),
  attestation_text text not null,
  attested_at timestamptz not null default now(),
  primary key(user_id,professional_role,version)
);
alter table public.marketplace_registrations add constraint marketplace_registration_current_fk
  foreign key(user_id,professional_role,current_version)
  references public.marketplace_registration_versions(user_id,professional_role,version)
  deferrable initially deferred;
create table public.marketplace_registration_markets (
  registration_version_id uuid not null references public.marketplace_registration_versions(id),
  market_id uuid not null,
  market_version integer not null,
  primary key(registration_version_id,market_id),
  foreign key(market_id,market_version) references public.marketplace_market_versions(market_id,version)
);
create index marketplace_registration_markets_market_idx
  on public.marketplace_registration_markets(market_id,market_version);
create table public.marketplace_member_controls (
  user_id uuid primary key references auth.users(id),
  registration_blocked boolean not null default false,
  changed_by uuid not null references auth.users(id),
  changed_at timestamptz not null default now()
);
create index marketplace_member_controls_actor_idx on public.marketplace_member_controls(changed_by);
create table public.marketplace_registration_control_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  actor_id uuid not null references auth.users(id),
  blocked boolean not null,
  reason text not null,
  created_at timestamptz not null default now()
);
create index marketplace_registration_control_audit_user_idx
  on public.marketplace_registration_control_audit(user_id,created_at desc);
create index marketplace_registration_control_audit_actor_idx
  on public.marketplace_registration_control_audit(actor_id);

-- Tables are deliberately RPC-only, including service clients. RLS is a second
-- boundary; all user identity/role decisions below use current stored state.
alter table public.marketplace_markets enable row level security;
alter table public.marketplace_market_versions enable row level security;
alter table public.marketplace_registrations enable row level security;
alter table public.marketplace_registration_versions enable row level security;
alter table public.marketplace_registration_markets enable row level security;
alter table public.marketplace_member_controls enable row level security;
alter table public.marketplace_registration_control_audit enable row level security;
revoke all on public.marketplace_markets,public.marketplace_market_versions,
  public.marketplace_registrations,public.marketplace_registration_versions,
  public.marketplace_registration_markets,public.marketplace_member_controls,
  public.marketplace_registration_control_audit from public,anon,authenticated,service_role;

create function render_marketplace_private.immutable_history() returns trigger
language plpgsql security invoker set search_path='' as $$
begin raise exception 'Marketplace history is append-only' using errcode='42501'; end $$;
create trigger immutable_marketplace_market_versions before update or delete on public.marketplace_market_versions
  for each row execute function render_marketplace_private.immutable_history();
create trigger immutable_marketplace_registration_versions before update or delete on public.marketplace_registration_versions
  for each row execute function render_marketplace_private.immutable_history();
create trigger immutable_marketplace_registration_markets before update or delete on public.marketplace_registration_markets
  for each row execute function render_marketplace_private.immutable_history();
create trigger immutable_marketplace_control_audit before update or delete on public.marketplace_registration_control_audit
  for each row execute function render_marketplace_private.immutable_history();

create function render_marketplace_private.require_member() returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); banned text;
begin
  if actor is null or not render_security_private.assurance_satisfied() then
    raise exception 'A verified member session is required' using errcode='42501';
  end if;
  -- to_jsonb also works in the disposable auth stub; hosted GoTrue has banned_until.
  select to_jsonb(u)->>'banned_until' into banned from auth.users u where u.id=actor;
  if not found or (banned is not null and banned::timestamptz>now()) then
    raise exception 'Account unavailable' using errcode='42501';
  end if;
  return actor;
end $$;
create function render_marketplace_private.require_admin() returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_marketplace_private.require_member();
begin
  if (auth.jwt()->>'aal') is distinct from 'aal2' then
    raise exception 'Admin access requires an authorized multi-factor session' using errcode='42501';
  end if;
  perform 1 from public.user_roles r where r.user_id=actor and r.role='admin' for share;
  if not found then raise exception 'Admin access required' using errcode='42501'; end if;
  return actor;
end $$;

create function render_marketplace_private.market_json(m public.marketplace_markets,v public.marketplace_market_versions)
returns jsonb language sql stable security invoker set search_path='' as $$
  select v.settings || jsonb_build_object('id',m.id,'version',v.version,
    'updatedAt',v.created_at,'changeReason',v.change_reason,
    'effectiveRealtorAcquisitionCeilingCents',least((v.settings->>'realtorAcquisitionCeilingCents')::integer,
      (v.settings->>'realtorPriceCents')::integer-1));
$$;
create function render_marketplace_private.list_markets(admin_view boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if admin_view then perform render_marketplace_private.require_admin();
  else perform render_marketplace_private.require_member(); end if;
  return coalesce((select jsonb_agg(case when admin_view then render_marketplace_private.market_json(m,v) else render_marketplace_private.market_json(m,v)-'changeReason' end order by v.settings->>'name',m.id)
    from public.marketplace_markets m join public.marketplace_market_versions v
    on v.market_id=m.id and v.version=m.current_version
    where admin_view or (v.settings->>'active')::boolean),'[]'::jsonb);
end $$;
create function render_marketplace_private.market_history(p_market_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  perform render_marketplace_private.require_admin();
  return coalesce((select jsonb_agg(render_marketplace_private.market_json(m,v) order by v.version desc)
    from public.marketplace_markets m join public.marketplace_market_versions v on v.market_id=m.id
    where m.id=p_market_id),'[]'::jsonb);
end $$;

create function render_marketplace_private.save_market(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=render_marketplace_private.require_admin();
  item public.marketplace_markets%rowtype; saved public.marketplace_market_versions%rowtype;
  normalized jsonb; item_id uuid; next_version integer; key text; val text;
  allowed text[]:=array['id','expectedVersion','code','name','boundaryReference','timeZone','active',
    'loPriceCents','realtorPriceCents','minimumPurchaseCents','lowBalanceAlertCents','opensAt','closesAt',
    'duplicateWindowDays','targetAcquisitionCostCents','realtorAcquisitionCeilingCents','changeReason'];
begin
  if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>16000
    or exists(select 1 from jsonb_object_keys(payload) k where not(k=any(allowed))) then
    raise exception 'Invalid market settings' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_each(payload) e where e.key=any(array['code','name','boundaryReference','timeZone','opensAt','closesAt','changeReason']) and jsonb_typeof(e.value)<>'string') then
    raise exception 'Use text for market names, boundaries, time zones and reasons' using errcode='22023';
  end if;
  normalized:=jsonb_build_object('code',upper(trim(payload->>'code')),'name',trim(payload->>'name'),
    'boundaryReference',trim(payload->>'boundaryReference'),'timeZone',trim(payload->>'timeZone'),
    'active',coalesce(payload->'active','false'::jsonb),'loPriceCents',coalesce(payload->'loPriceCents','4900'::jsonb),
    'realtorPriceCents',coalesce(payload->'realtorPriceCents','3400'::jsonb),
    'minimumPurchaseCents',coalesce(payload->'minimumPurchaseCents','50000'::jsonb),
    'lowBalanceAlertCents',coalesce(payload->'lowBalanceAlertCents','5000'::jsonb),
    'opensAt',coalesce(payload->>'opensAt','09:00'),'closesAt',coalesce(payload->>'closesAt','19:00'),
    'duplicateWindowDays',coalesce(payload->'duplicateWindowDays','30'::jsonb),
    'targetAcquisitionCostCents',coalesce(payload->'targetAcquisitionCostCents','2500'::jsonb),
    'realtorAcquisitionCeilingCents',coalesce(payload->'realtorAcquisitionCeilingCents','3500'::jsonb));
  if not coalesce((normalized->>'code')~'^[A-Z0-9][A-Z0-9_-]{1,39}$',false)
    or not coalesce(length(normalized->>'name') between 2 and 120,false)
    or not coalesce(length(normalized->>'boundaryReference') between 3 and 2000,false)
    or not coalesce(length(trim(payload->>'changeReason')) between 3 and 500,false)
    or jsonb_typeof(normalized->'active')<>'boolean'
    or not exists(select 1 from pg_catalog.pg_timezone_names z where z.name=normalized->>'timeZone'
      and z.name like '%/%' and z.name not like 'posix/%' and z.name not like 'right/%')
    or (normalized->>'name')~'[[:cntrl:]]' or (normalized->>'boundaryReference')~'[[:cntrl:]]'
    or (payload->>'changeReason')~'[[:cntrl:]]' then
    raise exception 'Provide a market name, boundary reference, IANA time zone and change reason' using errcode='22023';
  end if;
  foreach key in array array['loPriceCents','realtorPriceCents','minimumPurchaseCents','lowBalanceAlertCents',
    'duplicateWindowDays','targetAcquisitionCostCents','realtorAcquisitionCeilingCents'] loop
    val:=normalized->>key;
    if jsonb_typeof(normalized->key)<>'number' or val is null or val!~'^[0-9]{1,8}$' then
      raise exception 'Use whole positive cent amounts and whole days' using errcode='22023';
    end if;
  end loop;
  if (normalized->>'realtorPriceCents')::integer<1
    or (normalized->>'loPriceCents')::integer<=(normalized->>'realtorPriceCents')::integer
    or (normalized->>'minimumPurchaseCents')::integer<1
    or (normalized->>'lowBalanceAlertCents')::integer<0
    or (normalized->>'duplicateWindowDays')::integer not between 1 and 365
    or (normalized->>'realtorAcquisitionCeilingCents')::integer not between 1 and 3500
    or (normalized->>'targetAcquisitionCostCents')::integer<1
    or (normalized->>'targetAcquisitionCostCents')::integer>= (normalized->>'realtorPriceCents')::integer
    or (normalized->>'targetAcquisitionCostCents')::integer>(normalized->>'realtorAcquisitionCeilingCents')::integer
    or not coalesce((normalized->>'opensAt')~'^([01][0-9]|2[0-3]):[0-5][0-9]$',false)
    or not coalesce((normalized->>'closesAt')~'^([01][0-9]|2[0-3]):[0-5][0-9]$',false)
    or (normalized->>'opensAt')>=(normalized->>'closesAt') then
    raise exception 'Invalid price, minimum, operating hours or acquisition safeguard' using errcode='22023';
  end if;
  if payload->>'id' is null then
    if payload->>'expectedVersion' is not null then raise exception 'New market has no prior version' using errcode='22023'; end if;
    insert into public.marketplace_markets(code,current_version) values(normalized->>'code',1) returning * into item;
    next_version:=1;
  else
    item_id:=(payload->>'id')::uuid;
    select * into item from public.marketplace_markets m where m.id=item_id for update;
    if not found then raise exception 'Market unavailable' using errcode='22023'; end if;
    if coalesce(payload->>'expectedVersion','')!~'^[1-9][0-9]{0,8}$'
      or (payload->>'expectedVersion')::integer<>item.current_version then
      raise exception 'Market changed. Reload before saving.' using errcode='40001';
    end if;
    next_version:=item.current_version+1;
    update public.marketplace_markets set code=normalized->>'code',current_version=next_version where id=item.id returning * into item;
  end if;
  insert into public.marketplace_market_versions(market_id,version,settings,changed_by,change_reason)
    values(item.id,next_version,normalized,actor,trim(payload->>'changeReason')) returning * into saved;
  return render_marketplace_private.market_json(item,saved);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'Invalid market value' using errcode='22023';
end $$;

create function render_marketplace_private.registration_json(v public.marketplace_registration_versions) returns jsonb
language sql stable security invoker set search_path='' as $$
  select v.declaration || jsonb_build_object('id',v.id,'role',v.professional_role,'version',v.version,
    'attestedAt',v.attested_at,'updatedAt',v.attested_at,
    'marketIds',coalesce((select jsonb_agg(r.market_id order by r.market_id)
      from public.marketplace_registration_markets r where r.registration_version_id=v.id),'[]'::jsonb),
    'marketVersions',coalesce((select jsonb_object_agg(r.market_id::text,r.market_version)
      from public.marketplace_registration_markets r where r.registration_version_id=v.id),'{}'::jsonb));
$$;
create function render_marketplace_private.my_registrations() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_marketplace_private.require_member();
begin
  return coalesce((select jsonb_agg(render_marketplace_private.registration_json(v) order by v.professional_role)
    from public.marketplace_registrations r join public.marketplace_registration_versions v
    on v.user_id=r.user_id and v.professional_role=r.professional_role and v.version=r.current_version
    where r.user_id=actor),'[]'::jsonb);
end $$;
create function render_marketplace_private.save_registration(payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=render_marketplace_private.require_member(); chosen_role text; normalized jsonb;
  prior integer; new_version integer; saved public.marketplace_registration_versions%rowtype;
  ids uuid[]; market_row public.marketplace_markets%rowtype; settings jsonb; retained_version integer;
  allowed text[]:=array['role','licenseNumber','licenseState','nmlsId','mortgageLicensingKind',
    'federallyCharteredEmployer','marketIds','attested','expectedVersion'];
begin
  if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>30000
    or exists(select 1 from jsonb_object_keys(payload) k where not(k=any(allowed)))
    or (payload->'attested') is distinct from 'true'::jsonb
    or (payload->>'role') is null or (payload->>'role') not in ('lender','realtor')
    or jsonb_typeof(payload->'marketIds') is distinct from 'array'
    or jsonb_array_length(payload->'marketIds')>250 then
    raise exception 'Complete your professional information and authorization attestation' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_each(payload) e where e.key=any(array['role','licenseNumber','licenseState','nmlsId','mortgageLicensingKind','federallyCharteredEmployer']) and jsonb_typeof(e.value) not in ('string','null')) then
    raise exception 'Use text for professional registration information' using errcode='22023';
  end if;
  chosen_role:=payload->>'role';
  -- Serialize declarations/registration blocks for this member. No user-supplied
  -- user id, verification state, role grant list, credit amount or permission.
  perform 1 from auth.users u where u.id=actor for update;
  if not found or exists(select 1 from public.marketplace_member_controls c where c.user_id=actor and c.registration_blocked) then
    raise exception 'Registration is unavailable. Contact support.' using errcode='42501';
  end if;
  perform render_marketplace_private.require_member(); -- recheck a concurrent auth ban after the lock
  normalized:=jsonb_build_object('licenseNumber',nullif(trim(payload->>'licenseNumber'),''),
    'licenseState',nullif(upper(trim(payload->>'licenseState')),''),'nmlsId',nullif(trim(payload->>'nmlsId'),''),
    'mortgageLicensingKind',nullif(payload->>'mortgageLicensingKind',''),
    'federallyCharteredEmployer',nullif(trim(payload->>'federallyCharteredEmployer'),''),'attested',true);
  if chosen_role='realtor' then
    if not coalesce(length(normalized->>'licenseNumber') between 1 and 80,false)
      or not coalesce((normalized->>'licenseState')=any(array['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','PR','VI','GU','MP','AS']),false)
      or (normalized->>'licenseNumber')~'[[:cntrl:]]' then
      raise exception 'Realtors must provide a license number and state' using errcode='22023';
    end if;
    normalized:=normalized||jsonb_build_object('nmlsId',null,'mortgageLicensingKind',null,'federallyCharteredEmployer',null);
  else
    if not coalesce((normalized->>'nmlsId')~'^[0-9]{1,12}$',false)
      or not coalesce((normalized->>'mortgageLicensingKind') in ('state_licensed','federally_registered'),false) then
      raise exception 'Provide your NMLS ID and mortgage registration type' using errcode='22023';
    end if;
    if normalized->>'mortgageLicensingKind'='state_licensed' then
      if not coalesce((normalized->>'licenseState')=any(array['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','PR','VI','GU','MP','AS']),false) then
        raise exception 'Provide the state for your mortgage license' using errcode='22023';
      end if;
      normalized:=normalized||jsonb_build_object('federallyCharteredEmployer',null);
    else
      if not coalesce(length(normalized->>'federallyCharteredEmployer') between 2 and 160,false)
        or (normalized->>'federallyCharteredEmployer')~'[[:cntrl:]]' then
        raise exception 'Provide your federally chartered bank employer' using errcode='22023';
      end if;
      normalized:=normalized||jsonb_build_object('licenseState',null);
    end if;
    normalized:=normalized||jsonb_build_object('licenseNumber',null);
  end if;
  if exists(select 1 from jsonb_array_elements(payload->'marketIds') j where jsonb_typeof(j)<>'string') then
    raise exception 'Invalid market selection' using errcode='22023';
  end if;
  select coalesce(array_agg(distinct j::uuid order by j::uuid),'{}'::uuid[]) into ids
    from jsonb_array_elements_text(payload->'marketIds') j;
  if cardinality(ids)<>jsonb_array_length(payload->'marketIds') then
    raise exception 'Select each market once' using errcode='22023';
  end if;
  select current_version into prior from public.marketplace_registrations r where r.user_id=actor and r.professional_role=chosen_role;
  if prior is not null and (payload->>'expectedVersion') is distinct from prior::text then
    raise exception 'Registration changed. Reload before saving.' using errcode='40001';
  elsif prior is null and payload->>'expectedVersion' is not null then
    raise exception 'New registration has no prior version' using errcode='22023';
  end if;
  new_version:=coalesce(prior,0)+1;
  insert into public.marketplace_registration_versions(user_id,professional_role,version,declaration,attestation_text)
    values(actor,chosen_role,new_version,normalized,
      'I attest that this professional registration information is accurate, that I am authorized to serve each selected market under my applicable license or federal registration, and that I am responsible for required professional advertising disclosures.') returning * into saved;
  foreach market_row.id in array ids loop
    select m.* into market_row from public.marketplace_markets m where m.id=market_row.id for share;
    if not found then raise exception 'Selected market unavailable' using errcode='22023'; end if;
    select v.settings into settings from public.marketplace_market_versions v where v.market_id=market_row.id and v.version=market_row.current_version;
    retained_version:=null;
    if not (settings->>'active')::boolean then
      select rm.market_version into retained_version
        from public.marketplace_registration_versions rv join public.marketplace_registration_markets rm
        on rm.registration_version_id=rv.id
        where rv.user_id=actor and rv.professional_role=chosen_role and rv.version=prior and rm.market_id=market_row.id;
      if retained_version is null then
        raise exception 'Selected market is not accepting registration' using errcode='22023';
      end if;
    end if;
    insert into public.marketplace_registration_markets(registration_version_id,market_id,market_version)
      values(saved.id,market_row.id,coalesce(retained_version,market_row.current_version));
  end loop;
  insert into public.marketplace_registrations(user_id,professional_role,current_version) values(actor,chosen_role,new_version)
    on conflict(user_id,professional_role) do update set current_version=excluded.current_version;
  -- Free registration grants only the attested professional role. It creates no
  -- funding, ownership, member contact access, subscriptions or admin privileges.
  insert into public.user_roles(user_id,role) values(actor,chosen_role) on conflict do nothing;
  return render_marketplace_private.registration_json(saved);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'Invalid registration value' using errcode='22023';
end $$;
create function render_marketplace_private.set_registration_block(p_user_id uuid,p_blocked boolean,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_marketplace_private.require_admin();
begin
  if p_blocked is null or p_reason is null or length(trim(p_reason)) not between 3 and 500 or p_reason~'[[:cntrl:]]' then
    raise exception 'Provide a registration control reason' using errcode='22023';
  end if;
  perform 1 from auth.users u where u.id=p_user_id for update;
  if not found then raise exception 'Member unavailable' using errcode='22023'; end if;
  insert into public.marketplace_member_controls(user_id,registration_blocked,changed_by)
    values(p_user_id,p_blocked,actor) on conflict(user_id) do update
    set registration_blocked=excluded.registration_blocked,changed_by=actor,changed_at=now();
  insert into public.marketplace_registration_control_audit(user_id,actor_id,blocked,reason)
    values(p_user_id,actor,p_blocked,trim(p_reason));
end $$;

-- Invoker-only public wrappers; definer implementations remain in private schema.
create function public.marketplace_markets() returns jsonb language sql security invoker set search_path='' as $$ select render_marketplace_private.list_markets(false) $$;
create function public.admin_marketplace_markets() returns jsonb language sql security invoker set search_path='' as $$ select render_marketplace_private.list_markets(true) $$;
create function public.admin_marketplace_market_history(p_market_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select render_marketplace_private.market_history(p_market_id) $$;
create function public.admin_save_marketplace_market(payload jsonb) returns jsonb language sql security invoker set search_path='' as $$ select render_marketplace_private.save_market(payload) $$;
create function public.my_marketplace_registrations() returns jsonb language sql security invoker set search_path='' as $$ select render_marketplace_private.my_registrations() $$;
create function public.save_marketplace_registration(payload jsonb) returns jsonb language sql security invoker set search_path='' as $$ select render_marketplace_private.save_registration(payload) $$;
create function public.admin_set_marketplace_registration_block(p_user_id uuid,p_blocked boolean,p_reason text) returns void language sql security invoker set search_path='' as $$ select render_marketplace_private.set_registration_block(p_user_id,p_blocked,p_reason) $$;
revoke all on all functions in schema render_marketplace_private from public,anon,authenticated,service_role;
grant execute on function render_marketplace_private.list_markets(boolean),render_marketplace_private.market_history(uuid),render_marketplace_private.save_market(jsonb),render_marketplace_private.my_registrations(),render_marketplace_private.save_registration(jsonb),render_marketplace_private.set_registration_block(uuid,boolean,text) to authenticated;
revoke all on function public.marketplace_markets(),public.admin_marketplace_markets(),public.admin_marketplace_market_history(uuid),public.admin_save_marketplace_market(jsonb),public.my_marketplace_registrations(),public.save_marketplace_registration(jsonb),public.admin_set_marketplace_registration_block(uuid,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.marketplace_markets(),public.admin_marketplace_markets(),public.admin_marketplace_market_history(uuid),public.admin_save_marketplace_market(jsonb),public.my_marketplace_registrations(),public.save_marketplace_registration(jsonb),public.admin_set_marketplace_registration_block(uuid,boolean,text) to authenticated;
