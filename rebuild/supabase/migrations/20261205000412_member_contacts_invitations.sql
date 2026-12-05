-- Private address book and recipient-controlled invitations. No email/SMS is
-- sent by these functions. Contact Picker/CSV import requires a review step.
create schema render_contacts_private;
revoke all on schema render_contacts_private from public,anon,authenticated;
grant usage on schema render_contacts_private to authenticated;
create table public.member_contacts (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check(char_length(name) between 1 and 160 and name=btrim(name) and name !~ '[[:cntrl:]]'),
 email text check(email is null or (char_length(email)<=254 and email=lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
 phone text check(phone is null or (char_length(phone)<=32 and phone ~ '^\+?[0-9(). -]+$' and length(regexp_replace(phone,'[^0-9]','','g')) between 7 and 15)),
 phone_key text generated always as (regexp_replace(phone,'[^0-9]','','g')) stored,
 source text not null check(source in('manual','picker','csv')),
 created_at timestamptz not null default now(),
 check(email is not null or phone is not null)
);
create unique index member_contacts_email_unique on public.member_contacts(owner_id,email) where email is not null;
create unique index member_contacts_phone_unique on public.member_contacts(owner_id,phone_key) where phone_key is not null;
create index member_contacts_owner_name on public.member_contacts(owner_id,lower(name),id);
alter table public.member_contacts enable row level security;
revoke all on public.member_contacts from public,anon,authenticated;
grant select on public.member_contacts to authenticated;
create policy contacts_read_own on public.member_contacts for select to authenticated
using(owner_id=(select auth.uid()) and (select render_security_private.assurance_satisfied())
 and exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role in('realtor','lender','vendor','admin')));

create table render_contacts_private.invitations (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 contact_id uuid not null references public.member_contacts(id) on delete cascade,
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 expires_at timestamptz not null default now()+interval '7 days',
 revoked_at timestamptz,
 used_at timestamptz,
 used_by uuid references auth.users(id) on delete set null,
 match_id uuid references public.matches(id) on delete set null,
 created_at timestamptz not null default now()
);
create index contacts_invitations_owner_created on render_contacts_private.invitations(owner_id,created_at desc);
create index contacts_invitations_contact on render_contacts_private.invitations(contact_id);
alter table render_contacts_private.invitations enable row level security;
revoke all on render_contacts_private.invitations from public,anon,authenticated,service_role;

-- Issuance metadata contains no recipient details and survives contact deletion,
-- so deleting and reimporting an address book cannot reset the rolling limit.
create table render_contacts_private.invitation_issuances (
 id bigint generated always as identity primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now()
);
create index invitation_issuances_owner_window on render_contacts_private.invitation_issuances(owner_id,created_at desc);
alter table render_contacts_private.invitation_issuances enable row level security;
revoke all on render_contacts_private.invitation_issuances from public,anon,authenticated,service_role;
revoke all on sequence render_contacts_private.invitation_issuances_id_seq from public,anon,authenticated,service_role;

create function render_contacts_private.require_member() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not render_security_private.assurance_satisfied() or not exists(select 1 from public.user_roles where user_id=actor and role in('realtor','lender','vendor','admin')) then
  raise exception 'Member access required' using errcode='42501';
 end if;
 return actor;
end $$;
revoke all on function render_contacts_private.require_member() from public,anon,authenticated,service_role;

create function render_contacts_private.import_contacts(p_contacts jsonb,p_source text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_contacts_private.require_member(); item jsonb; added integer:=0; skipped integer:=0;
 contact_name text; contact_email text; contact_phone text; inserted_id uuid;
begin
 if p_contacts is null or jsonb_typeof(p_contacts)<>'array' or jsonb_array_length(p_contacts) not between 1 and 100
    or p_source is null or p_source not in('manual','picker','csv') then raise exception 'Import 1 to 100 contacts at a time' using errcode='22023'; end if;
 -- Serialize imports and invitations for one owner to enforce account limits.
 perform pg_advisory_xact_lock(hashtextextended(actor::text,41327));
 for item in select value from jsonb_array_elements(p_contacts) loop
  if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'name') is distinct from 'string'
   or (item ? 'email' and item->'email'<>'null'::jsonb and jsonb_typeof(item->'email')<>'string')
   or (item ? 'phone' and item->'phone'<>'null'::jsonb and jsonb_typeof(item->'phone')<>'string') then raise exception 'Check contact fields' using errcode='22023'; end if;
  contact_name:=btrim(item->>'name'); contact_email:=nullif(lower(btrim(item->>'email')),''); contact_phone:=nullif(btrim(item->>'phone'),'');
  if char_length(contact_name) not between 1 and 160 or contact_name ~ '[[:cntrl:]]'
   or (contact_email is null and contact_phone is null)
   or (contact_email is not null and (char_length(contact_email)>254 or contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
   or (contact_phone is not null and (char_length(contact_phone)>32 or contact_phone !~ '^\+?[0-9(). -]+$' or length(regexp_replace(contact_phone,'[^0-9]','','g')) not between 7 and 15)) then
   raise exception 'Check contact fields' using errcode='22023';
  end if;
  if exists(select 1 from public.member_contacts c where c.owner_id=actor and ((contact_email is not null and c.email=contact_email) or (contact_phone is not null and c.phone_key=regexp_replace(contact_phone,'[^0-9]','','g')))) then skipped:=skipped+1; continue; end if;
  if (select count(*) from public.member_contacts where owner_id=actor)>=5000 then raise exception 'Contact limit reached (5000)' using errcode='22023'; end if;
  insert into public.member_contacts(owner_id,name,email,phone,source) values(actor,contact_name,contact_email,contact_phone,p_source) returning id into inserted_id;
  added:=added+1;
 end loop;
 return jsonb_build_object('added',added,'skipped',skipped);
end $$;

create function render_contacts_private.list_contacts(p_query text default '',p_page integer default 1,p_page_size integer default 25) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=render_contacts_private.require_member(); result jsonb;
begin
 p_query:=btrim(coalesce(p_query,''));
 if char_length(p_query)>160 or p_page is null or p_page not between 1 and 10000 or p_page_size is null or p_page_size not between 1 and 50 then raise exception 'Invalid contact search' using errcode='22023'; end if;
 with filtered as materialized (
  select c.id,c.name,c.email,c.phone,c.source,c.created_at from public.member_contacts c where c.owner_id=actor and
   (p_query='' or strpos(lower(c.name),lower(p_query))>0 or strpos(coalesce(c.email,''),lower(p_query))>0 or strpos(coalesce(c.phone_key,''),p_query)>0)
 ), page as (select * from filtered order by lower(name),id limit p_page_size offset (p_page-1)*p_page_size)
 select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(page) order by lower(name),id) from page),'[]'::jsonb),'total',(select count(*) from filtered),'page',p_page,'pageSize',p_page_size) into result;
 return result;
end $$;

create function render_contacts_private.delete_contacts(p_ids uuid[]) returns integer
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_contacts_private.require_member(); removed integer;
begin
 if p_ids is null or cardinality(p_ids) not between 1 and 100 then raise exception 'Select up to 100 contacts' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,41327));
 delete from public.member_contacts where owner_id=actor and id=any(p_ids);
 get diagnostics removed=row_count;
 return removed;
end $$;

create function render_contacts_private.create_invitation(p_contact_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_contacts_private.require_member(); person public.member_contacts%rowtype; token text; invitation render_contacts_private.invitations%rowtype;
begin
 if not exists(select 1 from public.user_roles where user_id=actor and role in('realtor','lender')) then raise exception 'Invitations connect realtors and lenders' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,41327));
 select * into person from public.member_contacts where id=p_contact_id and owner_id=actor for share;
 if not found then raise exception 'Unable to prepare invitation' using errcode='42501'; end if;
 if (select count(*) from render_contacts_private.invitation_issuances where owner_id=actor and created_at>now()-interval '24 hours')>=100 then
  raise exception 'Daily invitation limit reached (100)' using errcode='22023';
 end if;
 -- A fresh link invalidates previous unused links for the same contact.
 update render_contacts_private.invitations set revoked_at=now() where owner_id=actor and contact_id=p_contact_id and used_at is null and revoked_at is null;
 token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 insert into render_contacts_private.invitations(owner_id,contact_id,token_hash) values(actor,p_contact_id,encode(sha256(convert_to(token,'UTF8')),'hex')) returning * into invitation;
 insert into render_contacts_private.invitation_issuances(owner_id) values(actor);
 return jsonb_build_object('id',invitation.id,'token',token,'expires_at',invitation.expires_at,'kind',case when person.email is null then 'share_link' else 'email_verified' end);
end $$;

create function render_contacts_private.list_invitations() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=render_contacts_private.require_member(); result jsonb;
begin
 select coalesce(jsonb_agg(to_jsonb(recent) order by created_at desc,id),'[]'::jsonb) into result from (
  select i.id,i.contact_id,c.name,c.email,c.phone,i.expires_at,i.created_at,
   case when i.revoked_at is not null then 'revoked' when i.used_at is not null then 'used' when i.expires_at<=now() then 'expired' else 'active' end status
  from render_contacts_private.invitations i join public.member_contacts c on c.id=i.contact_id
  where i.owner_id=actor order by i.created_at desc,i.id limit 100
 ) recent;
 return result;
end $$;

create function render_contacts_private.revoke_invitation(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=render_contacts_private.require_member();
begin
 update render_contacts_private.invitations set revoked_at=now() where id=p_id and owner_id=actor and used_at is null and revoked_at is null;
end $$;

-- Invalid, expired, wrong-recipient and revoked links have one response. No
-- account lookup by imported email or phone is available to the inviter.
create function render_contacts_private.inspect_invitation(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); invitation record; verified_email text;
begin
 if actor is null or not render_security_private.assurance_satisfied() then raise exception 'Sign in to open this invitation' using errcode='42501'; end if;
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return null; end if;
 select i.*,c.email into invitation from render_contacts_private.invitations i join public.member_contacts c on c.id=i.contact_id
  where i.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and i.revoked_at is null and i.used_at is null and i.expires_at>now();
 if not found or invitation.owner_id=actor then return null; end if;
 select lower(u.email) into verified_email from auth.users u where u.id=actor and to_jsonb(u)->>'email_confirmed_at' is not null;
 if invitation.email is not null and invitation.email is distinct from verified_email then return null; end if;
 if not exists(select 1 from public.user_roles where user_id=invitation.owner_id and role in('realtor','lender')) then return null; end if;
 return jsonb_build_object('inviter_name',coalesce((select nullif(btrim(display_name),'') from public.profiles where user_id=invitation.owner_id),'Render member'),
  'expires_at',invitation.expires_at,'kind',case when invitation.email is null then 'share_link' else 'email_verified' end,
  'eligible',exists(select 1 from public.user_roles mine join public.user_roles theirs on theirs.user_id=invitation.owner_id where mine.user_id=actor and
   ((mine.role='realtor' and theirs.role='lender') or (mine.role='lender' and theirs.role='realtor'))));
end $$;

create function render_contacts_private.accept_invitation(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); invitation record; verified_email text; pair public.matches%rowtype; desired_status text;
begin
 if actor is null or not render_security_private.assurance_satisfied() or p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'Invitation unavailable' using errcode='42501'; end if;
 select i.*,c.email into invitation from render_contacts_private.invitations i join public.member_contacts c on c.id=i.contact_id where i.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex');
 if not found or invitation.owner_id=actor then raise exception 'Invitation unavailable' using errcode='42501'; end if;
 perform 1 from public.user_roles where user_id in(actor,invitation.owner_id) and role in('realtor','lender') order by user_id,role for share;
 if not exists(select 1 from public.user_roles mine join public.user_roles theirs on theirs.user_id=invitation.owner_id where mine.user_id=actor and
   ((mine.role='realtor' and theirs.role='lender') or (mine.role='lender' and theirs.role='realtor'))) then raise exception 'Invitations connect realtors and lenders' using errcode='42501'; end if;
 -- Serialize with owner deletion, regeneration and revocation; re-read after lock.
 perform pg_advisory_xact_lock(hashtextextended(invitation.owner_id::text,41327));
 select i.*,c.email into invitation from render_contacts_private.invitations i join public.member_contacts c on c.id=i.contact_id
  where i.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and i.revoked_at is null and i.used_at is null and i.expires_at>now() for update of i;
 if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
 select lower(u.email) into verified_email from auth.users u where u.id=actor and to_jsonb(u)->>'email_confirmed_at' is not null;
 if invitation.email is not null and invitation.email is distinct from verified_email then raise exception 'Invitation unavailable' using errcode='42501'; end if;
 desired_status:=case when invitation.email is null then 'pending' else 'accepted' end;
 select * into pair from public.matches m where least(m.requester_id,m.recipient_id)=least(actor,invitation.owner_id)
  and greatest(m.requester_id,m.recipient_id)=greatest(actor,invitation.owner_id) and m.status in('pending','accepted') for update;
 if found then
  -- A phone-only bearer link never upgrades a pending match to accepted.
  if desired_status='accepted' and pair.status='pending' then update public.matches set status='accepted',updated_at=now() where id=pair.id returning * into pair; end if;
 else
  begin
   insert into public.matches(requester_id,recipient_id,status)
    values(case when desired_status='pending' then actor else invitation.owner_id end,case when desired_status='pending' then invitation.owner_id else actor end,desired_status) returning * into pair;
  exception when unique_violation then raise exception 'A connection changed. Please retry.' using errcode='40001'; end;
 end if;
 update render_contacts_private.invitations set used_at=now(),used_by=actor,match_id=pair.id where id=invitation.id;
 return jsonb_build_object('match_id',pair.id,'status',pair.status);
end $$;

create function public.import_member_contacts(p_contacts jsonb,p_source text) returns jsonb language sql security invoker set search_path='' as $$ select render_contacts_private.import_contacts(p_contacts,p_source) $$;
create function public.list_member_contacts(p_query text default '',p_page integer default 1,p_page_size integer default 25) returns jsonb language sql stable security invoker set search_path='' as $$ select render_contacts_private.list_contacts(p_query,p_page,p_page_size) $$;
create function public.delete_member_contacts(p_ids uuid[]) returns integer language sql security invoker set search_path='' as $$ select render_contacts_private.delete_contacts(p_ids) $$;
create function public.create_contact_invitation(p_contact_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select render_contacts_private.create_invitation(p_contact_id) $$;
create function public.list_contact_invitations() returns jsonb language sql stable security invoker set search_path='' as $$ select render_contacts_private.list_invitations() $$;
create function public.revoke_contact_invitation(p_id uuid) returns void language sql security invoker set search_path='' as $$ select render_contacts_private.revoke_invitation(p_id) $$;
create function public.inspect_contact_invitation(p_token text) returns jsonb language sql stable security invoker set search_path='' as $$ select render_contacts_private.inspect_invitation(p_token) $$;
create function public.accept_contact_invitation(p_token text) returns jsonb language sql security invoker set search_path='' as $$ select render_contacts_private.accept_invitation(p_token) $$;
revoke all on all functions in schema render_contacts_private from public,anon,authenticated,service_role;
revoke all on function public.import_member_contacts(jsonb,text),public.list_member_contacts(text,integer,integer),public.delete_member_contacts(uuid[]),public.create_contact_invitation(uuid),public.list_contact_invitations(),public.revoke_contact_invitation(uuid),public.inspect_contact_invitation(text),public.accept_contact_invitation(text) from public,anon,authenticated,service_role;
grant execute on function render_contacts_private.import_contacts(jsonb,text),render_contacts_private.list_contacts(text,integer,integer),render_contacts_private.delete_contacts(uuid[]),render_contacts_private.create_invitation(uuid),render_contacts_private.list_invitations(),render_contacts_private.revoke_invitation(uuid),render_contacts_private.inspect_invitation(text),render_contacts_private.accept_invitation(text),public.import_member_contacts(jsonb,text),public.list_member_contacts(text,integer,integer),public.delete_member_contacts(uuid[]),public.create_contact_invitation(uuid),public.list_contact_invitations(),public.revoke_contact_invitation(uuid),public.inspect_contact_invitation(text),public.accept_contact_invitation(text) to authenticated;
notify pgrst,'reload schema';
