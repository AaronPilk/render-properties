-- Authenticated professional directory. Publication is a new, explicit opt-in;
-- existing name-only matching visibility never publishes richer profile fields.
-- Categories below reproduce the non-personal catalog in the supplied legacy
-- public.category export. No legacy accounts or personal data are imported.
create table public.vendor_categories (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 120),
  active boolean not null default true
);
alter table public.vendor_categories enable row level security;
revoke all on public.vendor_categories from public,anon,authenticated;
grant select on public.vendor_categories to authenticated;
grant all on public.vendor_categories to service_role;
create policy directory_category_read on public.vendor_categories for select to authenticated
using (active and (select render_security_private.assurance_satisfied()) and exists (
  select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role in ('realtor','lender','vendor','admin')
));
insert into public.vendor_categories(slug,name) values
('accountant','Accountant'),
('appliance','Appliance'),
('appraiser','Appraiser'),
('attorney','Attorney'),
('auto','Auto'),
('auto-detailing','Auto Detailing'),
('blindswindow-treatments','Blinds/Window Treatments'),
('builder','Builder'),
('carpet-cleaning','Carpet Cleaning'),
('ce-classes','CE Classes'),
('cleaning','Cleaning'),
('closet-systems','Closet Systems'),
('craw-space-repair','Craw Space Repair'),
('credit-repair','Credit Repair'),
('digital-marketing','Digital Marketing'),
('electrician','Electrician'),
('fencing-company','Fencing Company'),
('fireplace-repair','Fireplace Repair'),
('flooring','Flooring'),
('furniture-sales','Furniture Sales'),
('garage-door-servicerepair','Garage Door Service/Repair'),
('gutter-repair','Gutter Repair'),
('handyman-services','Handyman Services'),
('health-insurance','Health Insurance'),
('home-inspection','Home Inspection'),
('home-insurance','Home Insurance'),
('home-measurment-services','Home Measurment Services'),
('home-warranty','Home Warranty'),
('hvac-services','HVAC Services'),
('interior-cleaning','Interior Cleaning'),
('interior-decorator','Interior Decorator'),
('kitchen-and-bath-remodeling','Kitchen and Bath Remodeling'),
('landscaping-irrigation','Landscaping/Irrigation'),
('lawn-maintenance','Lawn Maintenance'),
('lock-smith','Lock Smith'),
('locks','Locks'),
('mold-remediation','Mold Remediation'),
('mortgage-company','Mortgage Company'),
('moving-company','Moving Company'),
('other','Other'),
('outdoor-lighting','Outdoor Lighting'),
('painter','Painter'),
('pest-control','Pest Control'),
('photography-company','Photography Company'),
('plumbing-services','Plumbing Services'),
('pool-company','Pool Company'),
('pressure-washingwindow-washing','Pressure Washing/Window Washing'),
('promotional-items','Promotional Items'),
('property-management','Property Management'),
('realtor-coaching','Realtor Coaching'),
('realtor-signs','Realtor Signs'),
('roofing-company','Roofing Company'),
('security-systems','Security Systems'),
('septic-inspectionrepair','Septic Inspection/Repair'),
('staging-company','Staging Company'),
('structural-engineer','Structural Engineer'),
('surveyor','Surveyor'),
('title-insurance','Title Insurance'),
('webiste-design','Webiste Design'),
('windows','Windows');

alter table public.profiles
  add column directory_published boolean not null default false,
  add column directory_contact_visible boolean not null default false,
  add column specialties text check (char_length(specialties)<=1000),
  add column services_description text check (char_length(services_description)<=2000),
  add column service_area text check (char_length(service_area)<=500);
grant insert(specialties,services_description,service_area), update(specialties,services_description,service_area) on public.profiles to authenticated;
create index profiles_directory_location_idx on public.profiles(state_code,lower(city),postal_code,user_id) where directory_published;
create table public.profile_vendor_categories (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  category_slug text not null references public.vendor_categories(slug),
  primary key(user_id,category_slug)
);
create index profile_vendor_categories_lookup_idx on public.profile_vendor_categories(category_slug,user_id);
alter table public.profile_vendor_categories enable row level security;
revoke all on public.profile_vendor_categories from public,anon,authenticated;
grant select on public.profile_vendor_categories to authenticated;
grant all on public.profile_vendor_categories to service_role;
create policy vendor_categories_read_own on public.profile_vendor_categories for select to authenticated
using (user_id=(select auth.uid()) and (select render_security_private.assurance_satisfied()));

create schema render_directory_private;
revoke all on schema render_directory_private from public,anon,authenticated;
grant usage on schema render_directory_private to authenticated;

-- Called only by the bounded, authorized directory RPCs below. No general
-- table SELECT privilege or cross-user RLS policy is added to profiles.
create function render_directory_private.profile_payload(p_user_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'user_id',p.user_id,'display_name',coalesce(nullif(btrim(p.display_name),''),'Render member'),
    'roles',(select coalesce(jsonb_agg(r.role order by r.role),'[]'::jsonb) from public.user_roles r where r.user_id=p.user_id and r.role in ('realtor','lender','vendor')),
    'company_name',p.company_name,'city',p.city,'state_code',p.state_code,'postal_code',p.postal_code,
    'bio',p.bio,'specialties',p.specialties,'services_description',p.services_description,'service_area',p.service_area,
    'business_website',case when p.directory_contact_visible then p.business_website end,
    'license_identifier',case when p.directory_contact_visible then p.license_identifier end,
    'business_phone',case when p.directory_contact_visible then p.business_phone end,
    'vendor_category_slugs',coalesce(categories.slugs,'[]'::jsonb),'vendor_category_names',coalesce(categories.names,'[]'::jsonb),
    'connection_id',connection.id,'connection_status',connection.status,'connection_direction',connection.direction,
    'can_request',p.user_id<>auth.uid() and connection.id is null
      and (p.directory_published or exists(select 1 from public.matching_preferences pref where pref.user_id=p.user_id and pref.discoverable))
      and exists(select 1 from public.user_roles mine join public.user_roles theirs on theirs.user_id=p.user_id
        where mine.user_id=auth.uid() and ((mine.role='realtor' and theirs.role='lender') or (mine.role='lender' and theirs.role='realtor')))
  )
  from public.profiles p
  left join lateral (
    select jsonb_agg(c.slug order by c.name,c.slug) slugs,jsonb_agg(c.name order by c.name,c.slug) names
    from public.profile_vendor_categories pc join public.vendor_categories c on c.slug=pc.category_slug and c.active
    where pc.user_id=p.user_id and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role='vendor')
  ) categories on true
  left join lateral (
    select m.id,m.status,case when m.requester_id=auth.uid() then 'sent' else 'received' end direction
    from public.matches m where m.status in ('accepted','pending') and
      ((m.requester_id=auth.uid() and m.recipient_id=p.user_id) or (m.recipient_id=auth.uid() and m.requester_id=p.user_id))
      and exists(select 1 from public.user_roles mine where mine.user_id=auth.uid() and mine.role in ('realtor','lender'))
      and exists(select 1 from public.user_roles theirs where theirs.user_id=p.user_id and theirs.role in ('realtor','lender'))
    order by m.created_at desc,m.id limit 1
  ) connection on true where p.user_id=p_user_id;
$$;
revoke all on function render_directory_private.profile_payload(uuid) from public,anon,authenticated,service_role;

create function render_directory_private.search_professionals(
 p_query text default '',p_role text default '',p_city text default '',p_state text default '',p_postal_code text default '',
 p_vendor_category text default '',p_page integer default 1,p_page_size integer default 12
) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; actor uuid:=auth.uid();
begin
  if actor is null or not render_security_private.assurance_satisfied()
    or not exists(select 1 from public.user_roles where user_id=actor and role in ('realtor','lender','vendor','admin')) then
    raise exception 'Professional access required' using errcode='42501';
  end if;
  p_query:=btrim(coalesce(p_query,'')); p_city:=btrim(coalesce(p_city,'')); p_state:=upper(btrim(coalesce(p_state,'')));
  p_postal_code:=btrim(coalesce(p_postal_code,'')); p_vendor_category:=btrim(coalesce(p_vendor_category,'')); p_role:=coalesce(p_role,'');
  if p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50
    or p_role not in ('','realtor','lender','vendor') or char_length(p_query)>160 or char_length(p_city)>100
    or (p_state<>'' and p_state !~ '^[A-Z]{2}$') or (p_postal_code<>'' and p_postal_code !~ '^[0-9]{5}(-[0-9]{4})?$')
    or char_length(p_vendor_category)>120 or p_query ~ '[[:cntrl:]]' or p_city ~ '[[:cntrl:]]' then
    raise exception 'Invalid directory filters' using errcode='22023';
  end if;
  with filtered as materialized (
    select p.user_id,lower(coalesce(nullif(btrim(p.display_name),''),'Render member')) sort_name
    from public.profiles p
    where p.directory_published and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role in ('realtor','lender','vendor') and (p_role='' or r.role=p_role))
      and (p_query='' or strpos(lower(coalesce(p.display_name,'')),lower(p_query))>0 or strpos(lower(coalesce(p.company_name,'')),lower(p_query))>0)
      and (p_city='' or lower(p.city)=lower(p_city)) and (p_state='' or p.state_code=p_state)
      and (p_postal_code='' or (length(p_postal_code)=5 and left(p.postal_code,5)=p_postal_code) or p.postal_code=p_postal_code)
      and (p_vendor_category='' or (exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role='vendor') and exists(
        select 1 from public.profile_vendor_categories pc join public.vendor_categories c on c.slug=pc.category_slug and c.active
        where pc.user_id=p.user_id and c.slug=p_vendor_category)))
  ), page as (
    select * from filtered order by sort_name,user_id limit p_page_size offset ((p_page-1)*p_page_size)
  )
  select jsonb_build_object('items',coalesce((select jsonb_agg(render_directory_private.profile_payload(page.user_id) order by sort_name,user_id) from page),'[]'::jsonb),
    'total',(select count(*) from filtered),'page',p_page,'pageSize',p_page_size) into result;
  return result;
end $$;

create function render_directory_private.professional_profile(p_user_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or not render_security_private.assurance_satisfied()
    or not exists(select 1 from public.user_roles where user_id=actor and role in ('realtor','lender','vendor','admin')) then
    raise exception 'Professional access required' using errcode='42501';
  end if;
  if not exists(select 1 from public.profiles p where p.user_id=p_user_id and (p.directory_published or p.user_id=actor)
    and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role in ('realtor','lender','vendor'))) then return null; end if;
  return render_directory_private.profile_payload(p_user_id);
end $$;

create function render_directory_private.save_directory_settings(p_published boolean,p_contact_visible boolean,p_category_slugs text[]) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); is_vendor boolean; accepts_matches boolean;
begin
  if actor is null or not render_security_private.assurance_satisfied() then raise exception 'Professional access required' using errcode='42501'; end if;
  perform 1 from public.user_roles where user_id=actor and role in ('realtor','lender','vendor') order by role for share;
  if not found then raise exception 'Professional access required' using errcode='42501'; end if;
  select exists(select 1 from public.user_roles where user_id=actor and role='vendor'),
    exists(select 1 from public.user_roles where user_id=actor and role in ('realtor','lender')) into is_vendor,accepts_matches;
  if p_published is null or p_contact_visible is null or p_category_slugs is null or cardinality(p_category_slugs)>20
    or exists(select 1 from unnest(p_category_slugs) requested(category_slug) where requested.category_slug is null or not exists(select 1 from public.vendor_categories c where c.slug=requested.category_slug and c.active))
    or (not is_vendor and cardinality(p_category_slugs)>0) then
    raise exception 'Check directory settings and vendor categories' using errcode='22023';
  end if;
  insert into public.profiles(user_id,directory_published,directory_contact_visible) values(actor,p_published,p_contact_visible)
    on conflict(user_id) do update set directory_published=excluded.directory_published,directory_contact_visible=excluded.directory_contact_visible;
  delete from public.profile_vendor_categories where user_id=actor;
  insert into public.profile_vendor_categories(user_id,category_slug) select actor,slug from (select distinct unnest(p_category_slugs) slug) selected;
  -- One publication setting also controls whether new requests can target the
  -- member; withdrawal does not erase existing connection history.
  insert into public.matching_preferences(user_id,discoverable) values(actor,p_published and accepts_matches)
    on conflict(user_id) do update set discoverable=excluded.discoverable;
end $$;

create function public.search_professionals(p_query text default '',p_role text default '',p_city text default '',p_state text default '',p_postal_code text default '',p_vendor_category text default '',p_page integer default 1,p_page_size integer default 12) returns jsonb
language sql stable security invoker set search_path='' as $$ select render_directory_private.search_professionals(p_query,p_role,p_city,p_state,p_postal_code,p_vendor_category,p_page,p_page_size) $$;
create function public.professional_profile(p_user_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$ select render_directory_private.professional_profile(p_user_id) $$;
create function public.save_directory_settings(p_published boolean,p_contact_visible boolean,p_category_slugs text[]) returns void
language sql security invoker set search_path='' as $$ select render_directory_private.save_directory_settings(p_published,p_contact_visible,p_category_slugs) $$;
revoke all on function render_directory_private.search_professionals(text,text,text,text,text,text,integer,integer),render_directory_private.professional_profile(uuid),render_directory_private.save_directory_settings(boolean,boolean,text[]),public.search_professionals(text,text,text,text,text,text,integer,integer),public.professional_profile(uuid),public.save_directory_settings(boolean,boolean,text[]) from public,anon,authenticated,service_role;
grant execute on function render_directory_private.search_professionals(text,text,text,text,text,text,integer,integer),render_directory_private.professional_profile(uuid),render_directory_private.save_directory_settings(boolean,boolean,text[]),public.search_professionals(text,text,text,text,text,text,integer,integer),public.professional_profile(uuid),public.save_directory_settings(boolean,boolean,text[]) to authenticated;

-- New requests serialize with publication withdrawal and current role changes.
create or replace function render_match_private.request_match(target uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result_id uuid;
begin
  if actor is null or target is null or actor=target or not render_security_private.assurance_satisfied() then
    raise exception 'Unable to request this connection' using errcode='42501';
  end if;
  perform 1 from public.user_roles where user_id in(actor,target) and role in('realtor','lender') order by user_id,role for share;
  perform 1 from public.profiles where user_id=target for share;
  perform 1 from public.matching_preferences where user_id=target for share;
  if not exists(select 1 from public.user_roles mine join public.user_roles theirs on theirs.user_id=target
      where mine.user_id=actor and ((mine.role='realtor' and theirs.role='lender') or (mine.role='lender' and theirs.role='realtor')))
    or not (exists(select 1 from public.profiles where user_id=target and directory_published)
      or exists(select 1 from public.matching_preferences where user_id=target and discoverable)) then
    raise exception 'Unable to request this connection' using errcode='42501';
  end if;
  begin
    insert into public.matches(requester_id,recipient_id,status) values(actor,target,'pending') returning id into result_id;
  exception when unique_violation then raise exception 'Connection already exists or is pending' using errcode='23505'; end;
  return result_id;
end $$;
