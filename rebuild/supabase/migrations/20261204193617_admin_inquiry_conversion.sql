-- Admin review of the server-owned inquiry inbox. Conversion is manual,
-- idempotent, and does not assign, send messages, or trigger integrations.
create table public.inquiry_lead_conversions (
  inquiry_id uuid primary key references public.consumer_inquiries(id) on delete restrict,
  lead_id uuid not null unique references public.leads(id) on delete restrict,
  converted_by uuid references auth.users(id) on delete set null,
  converted_at timestamptz not null default now()
);
alter table public.inquiry_lead_conversions enable row level security;
revoke all on public.inquiry_lead_conversions from public, anon, authenticated, service_role;

create schema if not exists render_inquiry_review_private;
revoke all on schema render_inquiry_review_private from public, anon, authenticated;
grant usage on schema render_inquiry_review_private to authenticated;

create function render_inquiry_review_private.list_inquiries()
returns table(id uuid, kind text, contact_name text, contact_email text, contact_phone text,
  city text, state text, postal_code text, consent_version text, consented_at timestamptz,
  created_at timestamptz, lead_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or (select auth.jwt() ->> 'aal') is distinct from 'aal2'
    or not exists (select 1 from public.user_roles r where r.user_id = actor and r.role = 'admin') then
    raise exception 'Admin access requires an authorized multi-factor session' using errcode = '42501';
  end if;
  return query select i.id, i.kind, i.contact_name, i.contact_email, i.contact_phone,
    i.city, i.state, i.postal_code, i.consent_version, i.consented_at, i.created_at, c.lead_id
    from public.consumer_inquiries i left join public.inquiry_lead_conversions c on c.inquiry_id = i.id
    order by i.created_at desc, i.id desc limit 100;
end;
$$;
create function render_inquiry_review_private.convert_inquiry(p_inquiry uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); item public.consumer_inquiries%rowtype; result_id uuid;
begin
  if actor is null or (select auth.jwt() ->> 'aal') is distinct from 'aal2' or p_inquiry is null then
    raise exception 'Unable to convert inquiry' using errcode = '42501';
  end if;
  -- Hold the current admin role and the inquiry row throughout the transaction.
  perform 1 from public.user_roles r where r.user_id = actor and r.role = 'admin' for share;
  if not found then raise exception 'Unable to convert inquiry' using errcode = '42501'; end if;
  select i.* into item from public.consumer_inquiries i where i.id = p_inquiry for update;
  if not found then raise exception 'Unable to convert inquiry' using errcode = '42501'; end if;
  select c.lead_id into result_id from public.inquiry_lead_conversions c where c.inquiry_id = item.id;
  if result_id is not null then return result_id; end if;
  insert into public.leads(lead_type, city, state, postal_code) values(item.kind,item.city,item.state,item.postal_code)
    returning id into result_id;
  insert into public.inquiry_lead_conversions(inquiry_id, lead_id, converted_by) values(item.id, result_id, actor);
  return result_id;
end;
$$;
create function public.admin_inquiry_inbox()
returns table(id uuid, kind text, contact_name text, contact_email text, contact_phone text,
  city text, state text, postal_code text, consent_version text, consented_at timestamptz,
  created_at timestamptz, lead_id uuid)
language sql stable security invoker set search_path = '' as $$ select * from render_inquiry_review_private.list_inquiries() $$;
create function public.admin_convert_inquiry(p_inquiry uuid) returns uuid
language sql security invoker set search_path = '' as $$ select render_inquiry_review_private.convert_inquiry(p_inquiry) $$;
revoke all on function render_inquiry_review_private.list_inquiries(), render_inquiry_review_private.convert_inquiry(uuid) from public, anon, authenticated;
revoke all on function public.admin_inquiry_inbox(), public.admin_convert_inquiry(uuid) from public, anon, authenticated;
grant execute on function render_inquiry_review_private.list_inquiries(), render_inquiry_review_private.convert_inquiry(uuid) to authenticated;
grant execute on function public.admin_inquiry_inbox(), public.admin_convert_inquiry(uuid) to authenticated;
