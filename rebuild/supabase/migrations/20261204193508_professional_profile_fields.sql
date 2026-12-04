-- Self-owned professional profile details. License identifiers are user-entered
-- and are not verified; these fields do not grant roles or any lead access.
alter table public.profiles
  add column company_name text,
  add column city text,
  add column state_code text,
  add column postal_code text,
  add column business_website text,
  add column license_identifier text,
  add column business_phone text;

alter table public.profiles
  add constraint profile_company_valid check (company_name is null or (char_length(company_name) between 1 and 160 and company_name = btrim(company_name) and company_name !~ '[[:cntrl:]]')),
  add constraint profile_city_valid check (city is null or (char_length(city) between 1 and 100 and city = btrim(city) and city !~ '[[:cntrl:]]')),
  add constraint profile_state_valid check (state_code is null or state_code ~ '^[A-Z]{2}$'),
  add constraint profile_postal_valid check (postal_code is null or postal_code ~ '^[0-9]{5}(-[0-9]{4})?$'),
  add constraint profile_website_valid check (business_website is null or (char_length(business_website) <= 2048 and business_website ~* '^https?://[^/@?#[:space:]]+([/?#][^[:space:]]*)?$')),
  add constraint profile_license_valid check (license_identifier is null or (char_length(license_identifier) between 1 and 100 and license_identifier = btrim(license_identifier) and license_identifier !~ '[[:cntrl:]]')),
  add constraint profile_phone_valid check (business_phone is null or (char_length(business_phone) <= 25 and business_phone = btrim(business_phone) and business_phone ~ '^\+?[0-9(). -]+$' and char_length(regexp_replace(business_phone, '[^0-9]', '', 'g')) between 7 and 15));

grant insert (company_name,city,state_code,postal_code,business_website,license_identifier,business_phone) on public.profiles to authenticated;
grant update (company_name,city,state_code,postal_code,business_website,license_identifier,business_phone) on public.profiles to authenticated;
-- Existing self-only profile INSERT/UPDATE policies and ownership column grants
-- continue to apply; no profile-discovery or avatar permissions are added.
