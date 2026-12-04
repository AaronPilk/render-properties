create schema render_notifications_private;
revoke all on schema render_notifications_private from public, anon, authenticated;
grant usage on schema render_notifications_private to authenticated;

-- In-app notifications contain event labels only, never lead contacts or message bodies.
create table public.member_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_kind text not null check (event_kind in ('match_requested','match_accepted','message_received','lead_shared','lead_access_removed','role_reviewed')),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index member_notifications_user_time_idx on public.member_notifications(user_id, created_at desc, id desc);
create index member_notifications_unread_idx on public.member_notifications(user_id) where read_at is null;
alter table public.member_notifications enable row level security;
revoke all on public.member_notifications from public, anon, authenticated;
grant select on public.member_notifications to authenticated;
grant all on public.member_notifications to service_role;
create policy member_notifications_read_self on public.member_notifications for select to authenticated
using (user_id = (select auth.uid()));

create function render_notifications_private.mark_notification_read(notification_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare changed integer;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  update public.member_notifications set read_at = coalesce(read_at, now())
    where id = notification_id and user_id = auth.uid();
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;
revoke all on function render_notifications_private.mark_notification_read(uuid) from public, anon, authenticated;
grant execute on function render_notifications_private.mark_notification_read(uuid) to authenticated;
create function public.mark_notification_read(notification_id uuid) returns boolean
language sql security invoker set search_path = '' as $$ select render_notifications_private.mark_notification_read(notification_id); $$;
revoke all on function public.mark_notification_read(uuid) from public, anon, authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;

create function render_notifications_private.notify_match_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into public.member_notifications(user_id, event_kind, entity_id) values (new.recipient_id, 'match_requested', new.id);
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status is distinct from new.status then
    insert into public.member_notifications(user_id, event_kind, entity_id) values (new.requester_id, 'match_accepted', new.id);
  end if;
  return new;
end;
$$;
revoke all on function render_notifications_private.notify_match_event() from public, anon, authenticated;
create trigger matches_notify after insert or update of status on public.matches for each row execute function render_notifications_private.notify_match_event();

create function render_notifications_private.notify_message_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.member_notifications(user_id, event_kind, entity_id)
    select case when m.requester_id = new.sender_id then m.recipient_id else m.requester_id end, 'message_received', m.id
    from public.matches m where m.id = new.match_id and m.status = 'accepted'
      and new.sender_id in (m.requester_id, m.recipient_id);
  return new;
end;
$$;
revoke all on function render_notifications_private.notify_message_event() from public, anon, authenticated;
create trigger messages_notify after insert on public.member_messages for each row execute function render_notifications_private.notify_message_event();

create function render_notifications_private.notify_lead_access_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.revoked_at is null then
      insert into public.member_notifications(user_id, event_kind, entity_id) values (new.user_id, 'lead_shared', new.lead_id);
    end if;
  elsif old.revoked_at is distinct from new.revoked_at then
    insert into public.member_notifications(user_id, event_kind, entity_id) values
      (new.user_id, case when new.revoked_at is null then 'lead_shared' else 'lead_access_removed' end, new.lead_id);
  end if;
  return new;
end;
$$;
revoke all on function render_notifications_private.notify_lead_access_event() from public, anon, authenticated;
create trigger lead_access_notify after insert or update of revoked_at on public.lead_access for each row execute function render_notifications_private.notify_lead_access_event();

create function render_notifications_private.notify_role_review_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status is distinct from new.status and new.status <> 'pending' then
    insert into public.member_notifications(user_id, event_kind, entity_id) values (new.requester_id, 'role_reviewed', new.id);
  end if;
  return new;
end;
$$;
revoke all on function render_notifications_private.notify_role_review_event() from public, anon, authenticated;
create trigger role_request_notify after update of status on public.professional_role_requests for each row execute function render_notifications_private.notify_role_review_event();

create function render_notifications_private.notify_workflow_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.member_notifications(user_id, event_kind, entity_id) values (new.lender_id, 'lead_shared', new.lead_id);
    if new.realtor_id is not null then
      insert into public.member_notifications(user_id, event_kind, entity_id) values (new.realtor_id, 'lead_shared', new.lead_id);
    end if;
  else
    if old.lender_id is distinct from new.lender_id then
      insert into public.member_notifications(user_id, event_kind, entity_id) values
        (old.lender_id, 'lead_access_removed', new.lead_id), (new.lender_id, 'lead_shared', new.lead_id);
    end if;
    if old.realtor_id is distinct from new.realtor_id then
      if old.realtor_id is not null then
        insert into public.member_notifications(user_id, event_kind, entity_id) values (old.realtor_id, 'lead_access_removed', new.lead_id);
      end if;
      if new.realtor_id is not null then
        insert into public.member_notifications(user_id, event_kind, entity_id) values (new.realtor_id, 'lead_shared', new.lead_id);
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function render_notifications_private.notify_workflow_event() from public, anon, authenticated;
create trigger lead_workflow_notify after insert or update on public.lead_workflow_owners for each row execute function render_notifications_private.notify_workflow_event();
