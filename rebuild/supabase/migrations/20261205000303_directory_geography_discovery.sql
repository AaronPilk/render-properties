-- Geography reference lookup for approved members. Queries are bounded and
-- reveal only named markets/ZIPs, never private profile or precise coordinates.
create table render_directory_private.us_states (
  code text primary key check(code ~ '^[A-Z]{2}$'),
  name text not null
);
alter table render_directory_private.us_states enable row level security;
revoke all on render_directory_private.us_states from public,anon,authenticated,service_role;
insert into render_directory_private.us_states(code,name) values
('AL','Alabama'),('AK','Alaska'),('AZ','Arizona'),('AR','Arkansas'),('CA','California'),('CO','Colorado'),('CT','Connecticut'),('DE','Delaware'),('DC','District of Columbia'),('FL','Florida'),('GA','Georgia'),('HI','Hawaii'),('ID','Idaho'),('IL','Illinois'),('IN','Indiana'),('IA','Iowa'),('KS','Kansas'),('KY','Kentucky'),('LA','Louisiana'),('ME','Maine'),('MD','Maryland'),('MA','Massachusetts'),('MI','Michigan'),('MN','Minnesota'),('MS','Mississippi'),('MO','Missouri'),('MT','Montana'),('NE','Nebraska'),('NV','Nevada'),('NH','New Hampshire'),('NJ','New Jersey'),('NM','New Mexico'),('NY','New York'),('NC','North Carolina'),('ND','North Dakota'),('OH','Ohio'),('OK','Oklahoma'),('OR','Oregon'),('PA','Pennsylvania'),('RI','Rhode Island'),('SC','South Carolina'),('SD','South Dakota'),('TN','Tennessee'),('TX','Texas'),('UT','Utah'),('VT','Vermont'),('VA','Virginia'),('WA','Washington'),('WV','West Virginia'),('WI','Wisconsin'),('WY','Wyoming'),('PR','Puerto Rico'),('VI','US Virgin Islands'),('GU','Guam'),('AS','American Samoa'),('MP','Northern Mariana Islands');

create function render_directory_private.location_query(p_value text) returns text
language sql immutable strict security invoker set search_path='' as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(lower(btrim(p_value)), '[.,]', ' ', 'g'), '[[:space:]]+', ' ', 'g'), '(^| )st( |$)', '\1saint\2', 'g'));
$$;
revoke all on function render_directory_private.location_query(text) from public,anon,authenticated,service_role;
create index postal_centroids_named_market_idx on render_directory_private.postal_centroids(source_state,source_city,postal_code);
create index postal_centroids_coordinates_idx on render_directory_private.postal_centroids(latitude,longitude);

create function render_directory_private.directory_location_suggestions(p_query text,p_limit integer default 8) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); q text; result jsonb;
begin
  if actor is null or not render_security_private.assurance_satisfied()
    or not exists(select 1 from public.user_roles where user_id=actor and role in ('realtor','lender','vendor','admin')) then
    raise exception 'Professional access required' using errcode='42501';
  end if;
  if p_query is null or char_length(p_query)>100 or p_query ~ '[[:cntrl:]]' or p_limit is null or p_limit not between 1 and 8 then
    raise exception 'Invalid location query' using errcode='22023';
  end if;
  q:=render_directory_private.location_query(p_query);
  if char_length(q)<2 then return '[]'::jsonb; end if;
  with candidates as (
    select 'state'::text kind,s.name label,null::text city,s.code state,null::text postal,
      case when q=lower(s.code) or q=lower(s.name) then 0 else 3 end priority
    from render_directory_private.us_states s
    where strpos(lower(s.name),q)=1 or lower(s.code)=q
    union all
    select 'city',p.source_city||', '||p.source_state,p.source_city,p.source_state,min(p.postal_code),2
    from render_directory_private.postal_centroids p join render_directory_private.us_states s on s.code=p.source_state
    where strpos(render_directory_private.location_query(p.source_city),q)=1
       or strpos(render_directory_private.location_query(p.source_city||' '||p.source_state),q)=1
       or strpos(render_directory_private.location_query(p.source_city||' '||s.name),q)=1
    group by p.source_city,p.source_state
    union all
    select 'zip',p.postal_code||' · '||p.source_city||', '||p.source_state,p.source_city,p.source_state,p.postal_code,1
    from render_directory_private.postal_centroids p where q ~ '^[0-9]{2,5}$' and strpos(p.postal_code,q)=1
  ), limited as (select * from candidates order by priority,lower(label),state,postal nulls first limit p_limit)
  select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'label',label,'city',city,'state',state,'postalCode',postal)
    order by priority,lower(label),state,postal nulls first),'[]'::jsonb) into result from limited;
  return result;
end $$;
revoke all on function render_directory_private.directory_location_suggestions(text,integer) from public,anon,authenticated,service_role;
grant execute on function render_directory_private.directory_location_suggestions(text,integer) to authenticated;
create function public.directory_location_suggestions(p_query text,p_limit integer default 8) returns jsonb
language sql stable security invoker set search_path='' as $$
 select render_directory_private.directory_location_suggestions(p_query,p_limit);
$$;
revoke all on function public.directory_location_suggestions(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.directory_location_suggestions(text,integer) to authenticated;

create function render_directory_private.directory_nearest_postal(p_latitude double precision,p_longitude double precision) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result jsonb; coarse_lat double precision; coarse_lng double precision;
begin
  if actor is null or not render_security_private.assurance_satisfied()
    or not exists(select 1 from public.user_roles where user_id=actor and role in ('realtor','lender','vendor','admin')) then
    raise exception 'Professional access required' using errcode='42501';
  end if;
  if p_latitude is null or p_longitude is null or not(p_latitude between -90 and 90) or not(p_longitude between -180 and 180) then
    raise exception 'Invalid location coordinates' using errcode='22023';
  end if;
  -- Round again defensively; no coordinates are written to a table or audit.
  coarse_lat:=round(p_latitude::numeric,2)::double precision;
  coarse_lng:=round(p_longitude::numeric,2)::double precision;
  select jsonb_build_object('kind','zip','label',p.postal_code||' · '||p.source_city||', '||p.source_state,
    'city',p.source_city,'state',p.source_state,'postalCode',p.postal_code)
  into result from render_directory_private.postal_centroids p
  where p.latitude between coarse_lat-1.5 and coarse_lat+1.5
    and render_directory_private.miles_between(coarse_lat,coarse_lng,p.latitude,p.longitude)<=100
  order by render_directory_private.miles_between(coarse_lat,coarse_lng,p.latitude,p.longitude),p.postal_code limit 1;
  return result;
end $$;
revoke all on function render_directory_private.directory_nearest_postal(double precision,double precision) from public,anon,authenticated,service_role;
grant execute on function render_directory_private.directory_nearest_postal(double precision,double precision) to authenticated;
create function public.directory_nearest_postal(p_latitude double precision,p_longitude double precision) returns jsonb
language sql stable security invoker set search_path='' as $$
 select render_directory_private.directory_nearest_postal(p_latitude,p_longitude);
$$;
revoke all on function public.directory_nearest_postal(double precision,double precision) from public,anon,authenticated,service_role;
grant execute on function public.directory_nearest_postal(double precision,double precision) to authenticated;
