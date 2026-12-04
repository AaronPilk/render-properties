-- One append-only conversation per accepted match. No provider calls or
-- notifications are performed by these statements.
create table public.member_messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete restrict,
  sender_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
  content text not null check (char_length(content) between 1 and 4000 and content ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index member_messages_match_time_idx on public.member_messages (match_id, created_at desc, id desc);
alter table public.member_messages enable row level security;
revoke all on public.member_messages from public, anon, authenticated;
grant select on public.member_messages to authenticated;
grant insert (match_id, content) on public.member_messages to authenticated;
grant all on public.member_messages to service_role;

create policy member_messages_read_participant on public.member_messages for select to authenticated
using (exists (
  select 1 from public.matches m
  where m.id = member_messages.match_id and m.status = 'accepted'
    and (m.requester_id = (select auth.uid()) or m.recipient_id = (select auth.uid()))
));
create policy member_messages_insert_participant on public.member_messages for insert to authenticated
with check (sender_id = (select auth.uid()) and exists (
  select 1 from public.matches m
  where m.id = member_messages.match_id and m.status = 'accepted'
    and (m.requester_id = (select auth.uid()) or m.recipient_id = (select auth.uid()))
));
