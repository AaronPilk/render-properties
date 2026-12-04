-- Keep a durable, immutable record of future match transitions; historical
-- rows cannot be reconstructed because earlier transitions were not audited.
create table public.match_transition_audit (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete restrict,
  previous_status text,
  new_status text not null,
  occurred_at timestamptz not null default now()
);
create index match_transition_audit_match_idx on public.match_transition_audit(match_id, occurred_at desc);
alter table public.match_transition_audit enable row level security;
revoke all on public.match_transition_audit from public, anon, authenticated, service_role;

create function render_match_private.audit_transition() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.match_transition_audit(match_id, actor_id, previous_status, new_status)
    values(new.id, auth.uid(), null, new.status);
  elsif new.status is distinct from old.status then
    insert into public.match_transition_audit(match_id, actor_id, previous_status, new_status)
    values(new.id, auth.uid(), old.status, new.status);
  end if;
  return new;
end $$;
revoke all on function render_match_private.audit_transition() from public, anon, authenticated, service_role;
create trigger match_transition_audit after insert or update of status on public.matches
for each row execute function render_match_private.audit_transition();

-- Only the requester may cancel a pending request. Both participants may
-- disconnect an accepted match. Terminal records are never modified.
create function render_match_private.end_connection(match_id uuid, action text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); connection public.matches%rowtype;
begin
  if actor is null or match_id is null or action is null or action not in ('cancel', 'disconnect')
    or not render_security_private.assurance_satisfied() then
    raise exception 'Unable to update connection' using errcode='42501';
  end if;
  perform 1 from public.user_roles where user_id=actor and role in ('realtor','lender') for share;
  if not found then raise exception 'Unable to update connection' using errcode='42501'; end if;
  select m.* into connection from public.matches m where m.id=match_id for update;
  if not found then raise exception 'Unable to update connection' using errcode='42501'; end if;
  if action='cancel' then
    if connection.status <> 'pending' or connection.requester_id <> actor then
      raise exception 'Unable to update connection' using errcode='42501';
    end if;
    update public.matches set status='cancelled',updated_at=now() where id=match_id;
  else
    if connection.status <> 'accepted' or actor not in (connection.requester_id, connection.recipient_id) then
      raise exception 'Unable to update connection' using errcode='42501';
    end if;
    update public.matches set status='disconnected',updated_at=now() where id=match_id;
    -- Clearing workflow assignments ensures a later new connection cannot
    -- silently re-share previously assigned leads. Independent administrator
    -- grants remain under their separate access policy.
    with removed as (
      update public.lead_workflow_owners w set realtor_id=null,updated_at=now()
      from (
        select lead_id,realtor_id from public.lead_workflow_owners
        where (lender_id=connection.requester_id and realtor_id=connection.recipient_id)
           or (lender_id=connection.recipient_id and realtor_id=connection.requester_id)
        -- Other workflows lock lead first; fail fast rather than deadlock.
        for update nowait
      ) prior
      where w.lead_id=prior.lead_id
      returning w.lead_id, prior.realtor_id as former_realtor
    )
    insert into public.lead_workflow_audit(lead_id,actor_id,action,previous_value,new_value)
    select lead_id,actor,'realtor_assignment',former_realtor::text,null from removed;
  end if;
end $$;
create function public.end_connection(match_id uuid, action text) returns void
language sql security invoker set search_path = '' as $$
 select render_match_private.end_connection(match_id, action)
$$;
revoke all on function render_match_private.end_connection(uuid,text),public.end_connection(uuid,text) from public,anon,authenticated,service_role;
grant execute on function render_match_private.end_connection(uuid,text),public.end_connection(uuid,text) to authenticated;

-- Serialize message insertion with disconnect. A message racing disconnect
-- either completes before the disconnect, or fails the current-status check.
create function render_match_private.lock_message_connection() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or new.sender_id is distinct from auth.uid()
    or not render_security_private.assurance_satisfied() then
    raise exception 'Unable to send message' using errcode='42501';
  end if;
  perform 1 from public.matches m where m.id=new.match_id and m.status='accepted'
    and auth.uid() in (m.requester_id,m.recipient_id) for share;
  if not found then raise exception 'Unable to send message' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function render_match_private.lock_message_connection() from public,anon,authenticated,service_role;
create trigger lock_message_connection before insert on public.member_messages
for each row execute function render_match_private.lock_message_connection();
