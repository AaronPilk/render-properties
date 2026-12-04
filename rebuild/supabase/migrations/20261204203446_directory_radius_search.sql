-- Radius uses nonpersonal city-centroid reference data from the supplied
-- handoff, imported separately by tools/reference/prepare_centroids.py.
-- This is approximate straight-line distance, not street/driving distance.
-- Keeping the catalog private avoids redistributing the handoff's dataset.
create table render_directory_private.postal_centroids (
  postal_code text primary key check (postal_code ~ '^[0-9]{5}$'),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  source_city text not null check (char_length(source_city) between 1 and 255),
  source_state text not null check (source_state ~ '^[A-Z]{2}$'),
  source_reference text not null default 'legacy_us_cities'
);
alter table render_directory_private.postal_centroids enable row level security;
revoke all on render_directory_private.postal_centroids from public,anon,authenticated,service_role;
-- Reference writes happen only through the administrator migration/import
-- connection, never from a browser or an ordinary service integration key.
create function render_directory_private.miles_between(lat1 double precision,lng1 double precision,lat2 double precision,lng2 double precision) returns double precision
language sql immutable strict security invoker set search_path='' as $$
 select 3958.7613 * 2 * asin(sqrt(least(1.0,greatest(0.0,
   power(sin(radians(lat2-lat1)/2),2)+cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2)
 ))));
$$;
revoke all on function render_directory_private.miles_between(double precision,double precision,double precision,double precision) from public,anon,authenticated,service_role;
-- Replace the original signature to avoid ambiguous PostgREST overloads.
drop function public.search_professionals(text,text,text,text,text,text,integer,integer);
drop function render_directory_private.search_professionals(text,text,text,text,text,text,integer,integer);
create function render_directory_private.search_professionals(
 p_query text default '',p_role text default '',p_city text default '',p_state text default '',p_postal_code text default '',
 p_vendor_category text default '',p_page integer default 1,p_page_size integer default 12,p_radius_miles integer default null
) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; actor uuid:=auth.uid(); center_lat double precision; center_lng double precision;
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
  if p_radius_miles is not null then
    if p_radius_miles not between 10 and 500 or p_postal_code='' then
      raise exception 'Radius requires a ZIP code and 10 to 500 miles' using errcode='22023';
    end if;
    select c.latitude,c.longitude into center_lat,center_lng from render_directory_private.postal_centroids c where c.postal_code=left(p_postal_code,5);
    if not found then raise exception 'Directory center ZIP not found' using errcode='22023'; end if;
  end if;
  with filtered as materialized (
    select p.user_id,lower(coalesce(nullif(btrim(p.display_name),''),'Render member')) sort_name, distance.miles
    from public.profiles p
    left join render_directory_private.postal_centroids centroid on centroid.postal_code=left(p.postal_code,5)
    cross join lateral (select case when p_radius_miles is not null and centroid.postal_code is not null
      then render_directory_private.miles_between(center_lat,center_lng,centroid.latitude,centroid.longitude) end miles) distance
    where p.directory_published and exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role in ('realtor','lender','vendor') and (p_role='' or r.role=p_role))
      and (p_query='' or strpos(lower(coalesce(p.display_name,'')),lower(p_query))>0 or strpos(lower(coalesce(p.company_name,'')),lower(p_query))>0)
      and (p_city='' or lower(p.city)=lower(p_city)) and (p_state='' or p.state_code=p_state)
      and (p_radius_miles is not null or p_postal_code='' or (length(p_postal_code)=5 and left(p.postal_code,5)=p_postal_code) or p.postal_code=p_postal_code)
      and (p_radius_miles is null or distance.miles<=p_radius_miles)
      and (p_vendor_category='' or (exists(select 1 from public.user_roles r where r.user_id=p.user_id and r.role='vendor') and exists(
        select 1 from public.profile_vendor_categories pc join public.vendor_categories c on c.slug=pc.category_slug and c.active
        where pc.user_id=p.user_id and c.slug=p_vendor_category)))
  ), page as (
    select * from filtered order by miles nulls last,sort_name,user_id limit p_page_size offset ((p_page-1)*p_page_size)
  )
  select jsonb_build_object('items',coalesce((select jsonb_agg(render_directory_private.profile_payload(page.user_id) || jsonb_build_object('distance_miles',round(page.miles::numeric,1)) order by miles nulls last,sort_name,user_id) from page),'[]'::jsonb),
    'total',(select count(*) from filtered),'page',p_page,'pageSize',p_page_size,'distanceBasis',case when p_radius_miles is null then null else 'city_centroid' end) into result;
  return result;
end $$;

create function public.search_professionals(p_query text default '',p_role text default '',p_city text default '',p_state text default '',p_postal_code text default '',p_vendor_category text default '',p_page integer default 1,p_page_size integer default 12,p_radius_miles integer default null) returns jsonb
language sql stable security invoker set search_path='' as $$ select render_directory_private.search_professionals(p_query,p_role,p_city,p_state,p_postal_code,p_vendor_category,p_page,p_page_size,p_radius_miles) $$;
revoke all on function render_directory_private.search_professionals(text,text,text,text,text,text,integer,integer,integer),public.search_professionals(text,text,text,text,text,text,integer,integer,integer) from public,anon,authenticated,service_role;
grant execute on function render_directory_private.search_professionals(text,text,text,text,text,text,integer,integer,integer),public.search_professionals(text,text,text,text,text,text,integer,integer,integer) to authenticated;
notify pgrst,'reload schema';
