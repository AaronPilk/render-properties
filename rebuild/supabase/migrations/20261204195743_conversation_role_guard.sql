-- An accepted match alone does not authorize private messages after either
-- participant loses their professional role. Historical rows remain stored.
create function render_match_private.conversation_authorized(p_match uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and render_security_private.assurance_satisfied() and exists (
   select 1 from public.matches m
   where m.id=p_match and m.status='accepted' and auth.uid() in (m.requester_id,m.recipient_id)
     and exists(select 1 from public.user_roles r where r.user_id=m.requester_id and r.role in ('lender','realtor'))
     and exists(select 1 from public.user_roles r where r.user_id=m.recipient_id and r.role in ('lender','realtor'))
 );
$$;
revoke all on function render_match_private.conversation_authorized(uuid) from public,anon,authenticated,service_role;
grant execute on function render_match_private.conversation_authorized(uuid) to authenticated;

create policy current_professional_conversation on public.member_messages
as restrictive for all to authenticated
using ((select render_match_private.conversation_authorized(match_id)))
with check ((select render_match_private.conversation_authorized(match_id)));

-- Serialize a send with both role revocations and a connection ending. Lock
-- roles before the match, matching other member transition lock ordering.
create or replace function render_match_private.lock_message_connection() returns trigger
language plpgsql security definer set search_path = '' as $$
declare pair public.matches%rowtype;
begin
  if auth.uid() is null or new.sender_id is distinct from auth.uid()
    or not render_security_private.assurance_satisfied() then
    raise exception 'Unable to send message' using errcode='42501';
  end if;
  select m.* into pair from public.matches m where m.id=new.match_id;
  if not found or pair.status<>'accepted' or auth.uid() not in (pair.requester_id,pair.recipient_id) then
    raise exception 'Unable to send message' using errcode='42501';
  end if;
  perform r.user_id from public.user_roles r where r.user_id in (pair.requester_id,pair.recipient_id)
    and r.role in ('lender','realtor') order by r.user_id,r.role for share;
  if not exists(select 1 from public.user_roles where user_id=pair.requester_id and role in ('lender','realtor'))
    or not exists(select 1 from public.user_roles where user_id=pair.recipient_id and role in ('lender','realtor')) then
    raise exception 'Unable to send message' using errcode='42501';
  end if;
  perform 1 from public.matches m where m.id=new.match_id and m.status='accepted'
    and m.requester_id=pair.requester_id and m.recipient_id=pair.recipient_id for share;
  if not found then raise exception 'Unable to send message' using errcode='42501'; end if;
  return new;
end $$;

-- Both participants must still have professional roles when accepting or
-- declining. Their role rows are locked, preventing a concurrent revocation
-- from racing the transition.
create or replace function render_match_private.respond_to_match(match_id uuid, decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid:=auth.uid(); pair public.matches%rowtype;
begin
  if actor is null or decision is null or decision not in ('accepted','declined')
    or not render_security_private.assurance_satisfied() then
    raise exception 'Unable to update this connection' using errcode='42501';
  end if;
  select m.* into pair from public.matches m where m.id=match_id and m.recipient_id=actor and m.status='pending';
  if not found then raise exception 'Unable to update this connection' using errcode='42501'; end if;
  perform r.user_id from public.user_roles r where r.user_id in (pair.requester_id,pair.recipient_id)
    and r.role in ('lender','realtor') order by r.user_id,r.role for share;
  if not exists(select 1 from public.user_roles where user_id=pair.requester_id and role in ('lender','realtor'))
    or not exists(select 1 from public.user_roles where user_id=pair.recipient_id and role in ('lender','realtor')) then
    raise exception 'Unable to update this connection' using errcode='42501';
  end if;
  update public.matches set status=decision,updated_at=now()
    where id=match_id and recipient_id=actor and requester_id=pair.requester_id and status='pending';
  if not found then raise exception 'Unable to update this connection' using errcode='42501'; end if;
end $$;

-- The remaining professional may see a generic history entry for a former
-- partner, but it is not offered as an active conversation.
create or replace function render_match_private.my_match_connections()
returns table(id uuid, counterpart_id uuid, counterpart_name text, direction text, status text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null or not render_security_private.assurance_satisfied()
    or not exists(select 1 from public.user_roles r where r.user_id=actor and r.role in ('lender','realtor')) then
    raise exception 'Unable to access matching' using errcode='42501';
  end if;
  return query select m.id, case when m.requester_id=actor then m.recipient_id else m.requester_id end,
    case when exists(select 1 from public.user_roles r where r.user_id=case when m.requester_id=actor then m.recipient_id else m.requester_id end and r.role in ('lender','realtor'))
      then coalesce(nullif(trim(p.display_name),''),'Render member') else 'Unavailable member' end,
    case when m.requester_id=actor then 'sent' else 'received' end,
    case when m.status in ('accepted','pending') and not exists(select 1 from public.user_roles r where r.user_id=case when m.requester_id=actor then m.recipient_id else m.requester_id end and r.role in ('lender','realtor')) then 'inactive' else m.status end,
    m.created_at
  from public.matches m
  left join public.profiles p on p.user_id=case when m.requester_id=actor then m.recipient_id else m.requester_id end
  where m.requester_id=actor or m.recipient_id=actor
  order by m.created_at desc limit 50;
end $$;
