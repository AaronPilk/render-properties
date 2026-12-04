-- Server-owned staging inbox. No routing, outreach, client access, or production import.
create table public.consumer_inquiries (
  id uuid primary key,
  kind text not null check (kind in ('buyer', 'seller', 'refinance')),
  contact_name text not null check (char_length(contact_name) between 1 and 120),
  contact_email text not null check (char_length(contact_email) between 3 and 254),
  contact_phone text check (contact_phone is null or char_length(contact_phone) between 1 and 40),
  city text check (city is null or char_length(city) between 1 and 100),
  state text check (state is null or char_length(state) between 1 and 100),
  postal_code text check (postal_code is null or char_length(postal_code) between 1 and 20),
  consent_version text not null check (consent_version = 'inquiry-contact-v1'),
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.consumer_inquiries enable row level security;
revoke all on public.consumer_inquiries from public, anon, authenticated;
grant insert, select on public.consumer_inquiries to service_role;

-- Only a trusted server may call this invoker function. Repeating the same ID
-- and values succeeds once; changing values with the same ID fails explicitly.
create function public.submit_consumer_inquiry(
  p_id uuid, p_kind text, p_name text, p_email text, p_phone text,
  p_city text, p_state text, p_postal_code text, p_consent_version text
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.consumer_inquiries
    (id, kind, contact_name, contact_email, contact_phone, city, state, postal_code, consent_version)
  values
    (p_id, p_kind, p_name, p_email, p_phone, p_city, p_state, p_postal_code, p_consent_version)
  on conflict (id) do nothing;
  if not found and not exists (
    select 1 from public.consumer_inquiries c where c.id = p_id
    and c.kind = p_kind and c.contact_name = p_name and c.contact_email = p_email
    and c.contact_phone is not distinct from p_phone and c.city is not distinct from p_city
    and c.state is not distinct from p_state and c.postal_code is not distinct from p_postal_code
    and c.consent_version = p_consent_version
  ) then raise exception 'idempotency conflict' using errcode = '23505'; end if;
end;
$$;
revoke all on function public.submit_consumer_inquiry(uuid,text,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_consumer_inquiry(uuid,text,text,text,text,text,text,text,text) to service_role;
