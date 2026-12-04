-- Synthetic-only adversarial visibility checks. All changes roll back.
begin;
insert into auth.users(id,email) values
 ('d0000000-0000-4000-8000-000000000001','reader@example.test'),
 ('d0000000-0000-4000-8000-000000000002','published@example.test'),
 ('d0000000-0000-4000-8000-000000000003','hidden@example.test'),
 ('d0000000-0000-4000-8000-000000000004','unprivileged@example.test');
insert into public.user_roles(user_id,role) values
 ('d0000000-0000-4000-8000-000000000001','realtor'),
 ('d0000000-0000-4000-8000-000000000002','vendor'),
 ('d0000000-0000-4000-8000-000000000003','lender');
insert into public.profiles(user_id,display_name,company_name,business_phone,business_website,license_identifier,city,state_code,postal_code) values
 ('d0000000-0000-4000-8000-000000000001','Directory Reader','Reader Business',null,null,null,'Raleigh','NC','27601'),
 ('d0000000-0000-4000-8000-000000000002','Alpha% Group','Synthetic Company','5550100000','https://example.test','SYNTHETIC','Charlotte','NC','28202'),
 ('d0000000-0000-4000-8000-000000000003','Hidden Name','Hidden Business','5550100010',null,null,'Charlotte','NC','28202');
-- Name-only matching opt-in must not publish the richer profile.
insert into public.matching_preferences(user_id,discoverable) values ('d0000000-0000-4000-8000-000000000003',true);
set local role authenticated;
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000002',true);
select public.save_directory_settings(true,false,array['other']);
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000001',true);
do $$
declare p jsonb; search jsonb;
begin
 p:=public.professional_profile('d0000000-0000-4000-8000-000000000002');
 if p is null or p->>'display_name'<>'Alpha% Group' then raise exception 'Published profile missing'; end if;
 if p->>'business_phone' is not null or p->>'business_website' is not null or p->>'license_identifier' is not null or p ? 'email' then raise exception 'Hidden contact leaked'; end if;
 if public.professional_profile('d0000000-0000-4000-8000-000000000003') is not null then raise exception 'Name-only opt-in published full profile'; end if;
 if exists(select 1 from public.profiles where user_id='d0000000-0000-4000-8000-000000000002') then raise exception 'Direct cross-user profile access'; end if;
 search:=public.search_professionals(p_query=>'%');
 if (search->>'total')::integer<>1 or search->'items'->0->>'display_name'<>'Alpha% Group' then raise exception 'Percent search not literal'; end if;
 search:=public.search_professionals(p_query=>'_');
 if (search->>'total')::integer<>0 then raise exception 'Underscore search not literal'; end if;
 search:=public.search_professionals(p_role=>'vendor',p_vendor_category=>'other',p_page=>1,p_page_size=>1);
 if (search->>'total')::integer<>1 or jsonb_array_length(search->'items')<>1 then raise exception 'Vendor category result incorrect'; end if;
 search:=public.search_professionals(p_role=>'vendor',p_vendor_category=>'other',p_page=>2,p_page_size=>1);
 if (search->>'total')::integer<>1 or jsonb_array_length(search->'items')<>0 then raise exception 'Pagination leaked extra row or lost total'; end if;
end $$;
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000002',true);
select public.save_directory_settings(true,true,array['other']);
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000001',true);
do $$ begin
 if public.professional_profile('d0000000-0000-4000-8000-000000000002')->>'business_phone' <> '5550100000' then raise exception 'Explicitly visible contact missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000002',true);
select public.save_directory_settings(true,false,array['other']);
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000001',true);
do $$ begin
 if public.professional_profile('d0000000-0000-4000-8000-000000000002')->>'business_phone' is not null then raise exception 'Withdrawn contact remains visible'; end if;
end $$;
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000004',true);
do $$ begin
 begin perform public.search_professionals(); raise exception 'Unprivileged directory search succeeded'; exception when insufficient_privilege then null; end;
 begin perform public.professional_profile('d0000000-0000-4000-8000-000000000002'); raise exception 'Unprivileged detail succeeded'; exception when insufficient_privilege then null; end;
end $$;
reset role;
insert into auth.mfa_factors(user_id,status) values ('d0000000-0000-4000-8000-000000000001','verified');
set local role authenticated;
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
do $$ begin
 begin perform public.search_professionals(); raise exception 'AAL1 search bypassed verified MFA'; exception when insufficient_privilege then null; end;
 begin perform public.professional_profile('d0000000-0000-4000-8000-000000000002'); raise exception 'AAL1 detail bypassed verified MFA'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
do $$ begin
 if public.professional_profile('d0000000-0000-4000-8000-000000000002') is null then raise exception 'AAL2 lost directory access'; end if;
end $$;
reset role;
delete from public.user_roles where user_id='d0000000-0000-4000-8000-000000000002' and role='vendor';
set local role authenticated;
select set_config('request.jwt.claim.sub','d0000000-0000-4000-8000-000000000001',true);
do $$ begin
 if public.professional_profile('d0000000-0000-4000-8000-000000000002') is not null then raise exception 'Revoked professional still visible'; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.search_professionals(); raise exception 'Anonymous search succeeded'; exception when insufficient_privilege then null; end;
 begin perform * from public.vendor_categories; raise exception 'Anonymous category read succeeded'; exception when insufficient_privilege then null; end;
end $$;
rollback;
