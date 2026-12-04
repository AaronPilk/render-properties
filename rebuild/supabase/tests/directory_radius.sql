-- Synthetic centroid reference points; rollback avoids importing any handoff data.
begin;
insert into render_directory_private.postal_centroids(postal_code,latitude,longitude,source_city,source_state) values
 ('00001',0,0,'Origin','NC'),('00002',0.1,0,'Nearby','NC'),('00003',0.5,0,'Middle','SC'),('00004',2,0,'Distant','SC');
insert into auth.users(id,email) select ('a2000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'radius-'||n||'@example.test' from generate_series(1,6) n;
insert into public.user_roles(user_id,role) select id,'lender' from auth.users where id::text like 'a2000000%';
insert into public.profiles(user_id,display_name,city,state_code,postal_code,directory_published)
select id,case n when 1 then 'Origin Lender' when 2 then 'Nearby Lender' when 3 then 'Middle Lender' when 4 then 'Distant Lender' when 5 then 'No Reference' else 'Viewer' end,
 'Test City',case when n<3 then 'NC' else 'SC' end,case when n<5 then '0000'||n else '99998' end,n<6
from (select id,right(id::text,12)::int n from auth.users where id::text like 'a2000000%') fixture;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000006',true);
do $$ declare small jsonb; large jsonb; medium jsonb; item jsonb; begin
 small:=public.search_professionals(p_postal_code=>'00001',p_radius_miles=>10);
 medium:=public.search_professionals(p_postal_code=>'00001',p_radius_miles=>25);
 large:=public.search_professionals(p_postal_code=>'00001',p_radius_miles=>100);
 if (small->>'total')::int<>2 or (medium->>'total')::int<>2 or (large->>'total')::int<>3 then raise exception 'radius distance filtering failed'; end if;
 if large->>'distanceBasis'<>'city_centroid' then raise exception 'approximation basis missing'; end if;
 if exists(select 1 from jsonb_array_elements(small->'items') s where not exists(select 1 from jsonb_array_elements(large->'items') l where l.value->>'user_id'=s.value->>'user_id')) then raise exception 'increasing radius lost results'; end if;
 if large->'items'->0->>'display_name'<>'Origin Lender' or (large->'items'->0->>'distance_miles')::numeric<>0 then raise exception 'origin distance or ordering wrong'; end if;
 if (large->'items'->1->>'distance_miles')::numeric not between 6.8 and 7.0 or (large->'items'->2->>'distance_miles')::numeric not between 34.4 and 34.6 then raise exception 'great-circle distance wrong'; end if;
 if (public.search_professionals(p_postal_code=>'00001')->>'total')::int<>1 then raise exception 'exact ZIP filter changed'; end if;
 if (public.search_professionals(p_postal_code=>'00001-1234',p_radius_miles=>100)->>'total')::int<>3 then raise exception 'ZIP+4 center failed'; end if;
 if (public.search_professionals(p_postal_code=>'00001',p_radius_miles=>100,p_state=>'NC')->>'total')::int<>2 then raise exception 'additional state filter failed'; end if;
 if (public.search_professionals()->>'total')::int<>5 then raise exception 'missing-coordinate member wrongly hidden outside radius mode'; end if;
 if (public.search_professionals(p_postal_code=>'00001',p_radius_miles=>100,p_page=>2,p_page_size=>2)->'items'->0->>'display_name')<>'Middle Lender' then raise exception 'radius pagination ordering failed'; end if;
 begin perform public.search_professionals(p_postal_code=>'00001',p_radius_miles=>9); raise exception 'radius below minimum accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.search_professionals(p_postal_code=>'00001',p_radius_miles=>501); raise exception 'radius above maximum accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.search_professionals(p_radius_miles=>100); raise exception 'radius without center accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.search_professionals(p_postal_code=>'99999',p_radius_miles=>100); raise exception 'unknown center silently accepted'; exception when invalid_parameter_value then
   if sqlerrm<>'Directory center ZIP not found' then raise exception 'unknown center error unclear'; end if;
 end;
 begin perform * from render_directory_private.postal_centroids; raise exception 'browser reference catalog accessible'; exception when insufficient_privilege then null; end;
 begin insert into render_directory_private.postal_centroids(postal_code,latitude,longitude,source_city,source_state) values('12345',0,0,'Forged','NC'); raise exception 'browser coordinate write allowed'; exception when insufficient_privilege then null; end;
end $$;
rollback;
