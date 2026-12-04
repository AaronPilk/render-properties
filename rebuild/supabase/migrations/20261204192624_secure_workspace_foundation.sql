-- Initial local-only foundation. Lead assignment, roles, memberships and
-- matches are provisioned by trusted server workflows, not by clients.

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 120),
  first_name text check (char_length(first_name) <= 120),
  last_name text check (char_length(last_name) <= 120),
  bio text check (char_length(bio) <= 5000),
  avatar_path text check (char_length(avatar_path) <= 1024),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('realtor', 'lender', 'vendor', 'admin')),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.organization_memberships (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  membership_role text not null,
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_memberships_user_idx on public.organization_memberships (user_id, organization_id);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  lead_type text not null check (lead_type in ('buyer', 'seller', 'refinance')),
  status text not null default 'new',
  city text,
  state text,
  postal_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.lead_access (
  lead_id uuid not null references public.leads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (lead_id, user_id),
  check (revoked_at is null or revoked_at >= granted_at)
);
create index lead_access_current_user_idx on public.lead_access (user_id, lead_id) where revoked_at is null;

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete restrict,
  recipient_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> recipient_id)
);
create index matches_requester_idx on public.matches (requester_id, created_at desc);
create index matches_recipient_idx on public.matches (recipient_id, created_at desc);

-- Timestamp is maintained by the database, not editable by clients.
create function public.set_profile_updated_at() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke all on function public.set_profile_updated_at() from public, anon, authenticated;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_profile_updated_at();

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.leads enable row level security;
alter table public.lead_access enable row level security;
alter table public.matches enable row level security;

-- Explicit table/column grants avoid relying on project default privileges.
revoke all on public.profiles, public.user_roles, public.organizations,
  public.organization_memberships, public.leads, public.lead_access, public.matches
  from public, anon, authenticated;
grant select on public.profiles, public.user_roles, public.organizations,
  public.organization_memberships, public.leads, public.lead_access, public.matches
  to authenticated;
-- Avatar references are trusted-server-managed until storage ownership is enforced.
grant insert (user_id, display_name, first_name, last_name, bio)
  on public.profiles to authenticated;
grant update (display_name, first_name, last_name, bio)
  on public.profiles to authenticated;
grant all on public.profiles, public.user_roles, public.organizations,
  public.organization_memberships, public.leads, public.lead_access, public.matches
  to service_role;

create policy profiles_select_self on public.profiles for select to authenticated
using (user_id = (select auth.uid()));
create policy profiles_insert_self on public.profiles for insert to authenticated
with check (user_id = (select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy roles_select_self on public.user_roles for select to authenticated
using (user_id = (select auth.uid()));
create policy memberships_select_self on public.organization_memberships for select to authenticated
using (user_id = (select auth.uid()));
create policy organizations_select_member on public.organizations for select to authenticated
using (exists (select 1 from public.organization_memberships m
  where m.organization_id = organizations.id and m.user_id = (select auth.uid())));
create policy lead_access_select_self on public.lead_access for select to authenticated
using (user_id = (select auth.uid()));
create policy leads_select_explicit_grant on public.leads for select to authenticated
using (exists (select 1 from public.lead_access a
  where a.lead_id = leads.id and a.user_id = (select auth.uid()) and a.revoked_at is null));
create policy matches_select_participant on public.matches for select to authenticated
using (requester_id = (select auth.uid()) or recipient_id = (select auth.uid()));
