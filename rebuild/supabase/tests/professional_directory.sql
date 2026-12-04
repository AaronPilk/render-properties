-- Synthetic fixture only; all rows and settings roll back. No production data.
begin;
insert into auth.users(id,email) select ('a1000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'directory-'||n||'@example.test' from generate_series(1,34) n;
insert into public.user_roles(user_id,role) select id,case right(id::text,12)::int when 1 then 'realtor' when 3 then 'vendor' when 5 then 'admin' when 7 then 'realtor' else 'lender' end from auth.users where id::text like 'a1000000%' and right(id::text,12)::int<>6;
insert into public.profiles(user_id,display_name,company_name,city,state_code,postal_code,bio,business_phone,business_website,license_identifier,directory_published,directory_contact_visible)
select id,case n when 1 then 'Acting Realtor' when 2 then 'Alex Sample' when 3 then 'Bright Vendor' when 4 then 'Private Lender' when 5 then 'Private Administrator' when 6 then 'Roleless Profile' when 7 then 'Remote Realtor' when 8 then 'Alex Sample' else 'Pagination '||lpad(n::text,2,'0') end,
  case n when 2 then 'Example Mortgage' when 3 then 'Vendor Studio' else 'Sample Company' end,
  case n when 7 then 'Raleigh' else 'Charlotte' end,'NC',case n when 2 then '28202-1234' when 7 then '27601' else '28202' end,
  'Published biography', '+1 (704) 555-0101','https://example.test','TEST-LICENSE',n not in(1,4),false
from (select id,right(id::text,12)::int n from auth.users where id::text like 'a1000000%') fixture;
insert into public.matching_preferences(user_id,discoverable) select id,true from auth.users where id::text like 'a1000000%';

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000003',true);
select public.save_directory_settings(true,false,array['home-inspection','photography-company']);
do $$ begin
 if (select count(*) from public.profile_vendor_categories)<>2 then raise exception 'multiple vendor categories not saved'; end if;
 begin update public.profiles set directory_published=false where user_id=auth.uid(); raise exception 'direct publication write allowed'; exception when insufficient_privilege then null; end;
 begin insert into public.profile_vendor_categories(user_id,category_slug) values(auth.uid(),'roofing-company'); raise exception 'direct category write allowed'; exception when insufficient_privilege then null; end;
 begin update public.vendor_categories set name='Forged' where slug='home-inspection'; raise exception 'category catalog write allowed'; exception when insufficient_privilege then null; end;
 begin perform public.save_directory_settings(true,false,array['not-a-category']); raise exception 'invalid category accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.save_directory_settings(true,false,array[null::text]); raise exception 'null category accepted'; exception when invalid_parameter_value then null; end;
end $$;

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$ declare response jsonb; profile jsonb; first_ids jsonb; second_ids jsonb; match uuid; begin
 response:=public.search_professionals(p_query=>'EXAMPLE mortgage',p_role=>'lender',p_city=>'CHARLOTTE',p_state=>'nc',p_postal_code=>'28202');
 if (response->>'total')::int<>1 or response->'items'->0->>'display_name'<>'Alex Sample' then raise exception 'company/location filters failed'; end if;
 if response->'items'->0->>'business_phone' is not null or response->'items'->0->>'business_website' is not null or response->'items'->0->>'license_identifier' is not null then raise exception 'hidden business contact disclosed'; end if;
 if not (response->'items'->0->>'can_request')::boolean then raise exception 'published lender not requestable'; end if;
 if (public.search_professionals(p_query=>'Alex Sample')->>'total')::int<>2 then raise exception 'name search failed'; end if;
 if (public.search_professionals(p_query=>'Private')->>'total')::int<>0 then raise exception 'unpublished or admin-only profile disclosed'; end if;
 if (public.search_professionals(p_query=>'Roleless')->>'total')::int<>0 then raise exception 'roleless profile disclosed'; end if;
 if public.professional_profile('a1000000-0000-4000-8000-000000000004') is not null then raise exception 'unpublished detail disclosed'; end if;
 if public.professional_profile('a1000000-0000-4000-8000-000000000005') is not null then raise exception 'admin-only detail disclosed'; end if;
 if (public.search_professionals(p_query=>'%')->>'total')::int<>0 then raise exception 'SQL wildcard not treated literally'; end if;
 if (select count(*) from public.profiles)<>1 then raise exception 'private profile table widened'; end if;
 if (select count(*) from public.profile_vendor_categories)<>0 then raise exception 'category membership table widened'; end if;
 response:=public.search_professionals(p_role=>'vendor',p_vendor_category=>'photography-company');
 if (response->>'total')::int<>1 or jsonb_array_length(response->'items'->0->'vendor_category_slugs')<>2 then raise exception 'multi-category vendor filter failed'; end if;
 if (response->'items'->0->>'can_request')::boolean then raise exception 'vendor given professional match action'; end if;
 if (public.search_professionals(p_role=>'lender',p_vendor_category=>'photography-company')->>'total')::int<>0 then raise exception 'role category AND filter failed'; end if;
 response:=public.search_professionals(p_query=>'Pagination',p_page=>1,p_page_size=>10);
 if (response->>'total')::int<>26 or jsonb_array_length(response->'items')<>10 then raise exception 'pagination count failed'; end if;
 select jsonb_agg(value->'user_id') into first_ids from jsonb_array_elements(response->'items');
 response:=public.search_professionals(p_query=>'Pagination',p_page=>2,p_page_size=>10);
 select jsonb_agg(value->'user_id') into second_ids from jsonb_array_elements(response->'items');
 if exists(select 1 from jsonb_array_elements(first_ids) a cross join jsonb_array_elements(second_ids) b where a.value=b.value) then raise exception 'pagination duplicated records'; end if;
 if first_ids<>(select jsonb_agg(value->'user_id') from jsonb_array_elements(public.search_professionals(p_query=>'Pagination',p_page=>1,p_page_size=>10)->'items')) then raise exception 'pagination ordering unstable'; end if;
 response:=public.search_professionals(p_query=>'Pagination',p_page=>100,p_page_size=>10);
 if jsonb_array_length(response->'items')<>0 or (response->>'total')::int<>26 then raise exception 'empty-page count lost'; end if;
 begin perform public.search_professionals(p_page_size=>51); raise exception 'unbounded page size accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.search_professionals(p_page=>0); raise exception 'invalid page accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.search_professionals(p_role=>'admin'); raise exception 'admin role filter accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.search_professionals(p_postal_code=>'bad'); raise exception 'invalid ZIP accepted'; exception when invalid_parameter_value then null; end;
 begin perform public.save_directory_settings(true,false,array['home-inspection']); raise exception 'non-vendor acquired vendor category'; exception when invalid_parameter_value then null; end;
 begin perform render_directory_private.profile_payload('a1000000-0000-4000-8000-000000000004'); raise exception 'private projection bypass exposed'; exception when insufficient_privilege then null; end;
 match:=public.request_match('a1000000-0000-4000-8000-000000000002');
 profile:=public.professional_profile('a1000000-0000-4000-8000-000000000002');
 if profile->>'connection_id'<>match::text or profile->>'connection_direction'<>'sent' or (profile->>'can_request')::boolean then raise exception 'sent relationship incorrect'; end if;
end $$;

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
select public.save_directory_settings(true,true,'{}');
do $$ declare match uuid; begin
 select id into match from public.my_match_connections() where counterpart_id='a1000000-0000-4000-8000-000000000001';
 perform public.respond_to_match(match,'accepted');
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$ declare profile jsonb; begin
 profile:=public.professional_profile('a1000000-0000-4000-8000-000000000002');
 if profile->>'business_phone'<>'+1 (704) 555-0101' or profile->>'connection_status'<>'accepted' then raise exception 'explicit contact publication or accepted relationship missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000002',true);
select public.save_directory_settings(false,false,'{}');
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$ begin
 if public.professional_profile('a1000000-0000-4000-8000-000000000002') is not null then raise exception 'withdrawal did not hide profile'; end if;
 if not exists(select 1 from public.my_match_connections() where counterpart_id='a1000000-0000-4000-8000-000000000002' and status='accepted') then raise exception 'withdrawal erased connection history'; end if;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000007',true);
do $$ begin
 begin perform public.request_match('a1000000-0000-4000-8000-000000000002'); raise exception 'withdrawn target accepted request'; exception when insufficient_privilege then null; end;
end $$;

-- Current server roles and verified MFA are checked on every directory RPC.
reset role;
delete from public.user_roles where user_id='a1000000-0000-4000-8000-000000000003';
insert into auth.mfa_factors(user_id,status) values('a1000000-0000-4000-8000-000000000001','verified');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000007',true);
do $$ begin
 if (public.search_professionals(p_role=>'vendor')->>'total')::int<>0 then raise exception 'revoked vendor remained visible'; end if;
 if public.professional_profile('a1000000-0000-4000-8000-000000000003') is not null then raise exception 'revoked vendor detail remained visible'; end if;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000006',true);
do $$ begin
 begin perform public.search_professionals(); raise exception 'roleless actor searched'; exception when insufficient_privilege then null; end;
 begin perform public.professional_profile('a1000000-0000-4000-8000-000000000008'); raise exception 'roleless actor viewed detail'; exception when insufficient_privilege then null; end;
 begin perform public.save_directory_settings(true,true,'{}'); raise exception 'roleless actor published'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 begin perform public.search_professionals(); raise exception 'MFA bypass search'; exception when insufficient_privilege then null; end;
 begin perform public.professional_profile('a1000000-0000-4000-8000-000000000008'); raise exception 'MFA bypass detail'; exception when insufficient_privilege then null; end;
 begin perform public.save_directory_settings(true,true,'{}'); raise exception 'MFA bypass publication'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ begin if (public.search_professionals(p_query=>'Alex Sample')->>'total')::int<>1 then raise exception 'MFA verified search failed'; end if; end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.search_professionals(); raise exception 'anonymous directory access'; exception when insufficient_privilege then null; end;
 begin perform public.professional_profile('a1000000-0000-4000-8000-000000000008'); raise exception 'anonymous detail access'; exception when insufficient_privilege then null; end;
 begin perform public.save_directory_settings(true,true,'{}'); raise exception 'anonymous publication'; exception when insufficient_privilege then null; end;
 begin perform * from public.vendor_categories; raise exception 'anonymous category access'; exception when insufficient_privilege then null; end;
end $$;
rollback;
