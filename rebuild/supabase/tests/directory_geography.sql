begin;
insert into auth.users(id,email) values
('a4000000-0000-4000-8000-000000000001','geo-member@example.test'),
('a4000000-0000-4000-8000-000000000002','geo-pending@example.test');
insert into public.user_roles(user_id,role) values('a4000000-0000-4000-8000-000000000001','realtor');
insert into render_directory_private.postal_centroids(postal_code,latitude,longitude,source_city,source_state) values
('33701',27.77,-82.64,'Saint Petersburg','FL'),('33702',27.77,-82.64,'Saint Petersburg','FL'),
('33770',27.91,-82.80,'Largo','FL'),('78701',30.27,-97.74,'Austin','TX'),('75001',32.96,-96.83,'Addison','TX');
set local role authenticated;
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
do $$ declare result jsonb; near jsonb; begin
 result:=public.directory_location_suggestions('St. Petersburg, FL');
 if jsonb_array_length(result)<>1 or result->0->>'city'<>'Saint Petersburg' or result->0->>'postalCode'<>'33701' then raise exception 'city alias/dedup resolution failed'; end if;
 if public.directory_location_suggestions('Saint Petersburg Florida')->0->>'state'<>'FL' then raise exception 'full state city lookup failed'; end if;
 if public.directory_location_suggestions('Texas')->0->>'kind'<>'state' or public.directory_location_suggestions('TX')->0->>'state'<>'TX' then raise exception 'statewide resolution failed'; end if;
 if public.directory_location_suggestions('33701')->0->>'postalCode'<>'33701' then raise exception 'ZIP lookup failed'; end if;
 if jsonb_array_length(public.directory_location_suggestions('337',1))<>1 then raise exception 'suggestion limit failed'; end if;
 if public.directory_location_suggestions('%'';drop table--')<>'[]'::jsonb or public.directory_location_suggestions('S')<>'[]'::jsonb then raise exception 'literal/short-query handling failed'; end if;
 near:=public.directory_nearest_postal(27.771234,-82.641234);
 if near->>'postalCode'<>'33701' or near ? 'latitude' or near ? 'longitude' then raise exception 'nearest ZIP selection or coordinate minimization failed'; end if;
 if public.directory_nearest_postal(51.5,-0.1) is not null then raise exception 'unsupported geography selected a distant ZIP'; end if;
 begin perform public.directory_location_suggestions('Texas',9); raise exception 'unbounded suggestions accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.directory_location_suggestions(repeat('x',101)); raise exception 'oversized query accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.directory_nearest_postal('NaN'::double precision,0); raise exception 'NaN accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.directory_nearest_postal(91,0); raise exception 'invalid latitude accepted'; exception when invalid_parameter_value then null; end;
 begin perform * from render_directory_private.us_states; raise exception 'raw state table exposed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin perform public.directory_location_suggestions('Texas'); raise exception 'pending member suggestions allowed'; exception when insufficient_privilege then null; end;
 begin perform public.directory_nearest_postal(27.77,-82.64); raise exception 'pending member geolocation allowed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into auth.mfa_factors(user_id,status) values('a4000000-0000-4000-8000-000000000001','verified');
set local role authenticated;
select set_config('request.jwt.claim.sub','a4000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 begin perform public.directory_location_suggestions('Texas'); raise exception 'MFA requirement bypassed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ begin if public.directory_location_suggestions('Texas')->0->>'state'<>'TX' then raise exception 'AAL2 lookup failed'; end if; end $$;
set local role anon;
do $$ begin
 begin perform public.directory_location_suggestions('Texas'); raise exception 'anonymous suggestions allowed'; exception when insufficient_privilege then null; end;
 begin perform public.directory_nearest_postal(27.77,-82.64); raise exception 'anonymous geolocation allowed'; exception when insufficient_privilege then null; end;
end $$;
rollback;
