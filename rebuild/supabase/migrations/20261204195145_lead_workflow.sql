-- Explicit, manually allocated ownership. Contact disclosure, territory,
-- payments and notification behavior remain separate and disabled.
create table public.lead_workflow_owners (
 lead_id uuid primary key references public.leads(id) on delete cascade,
 lender_id uuid not null references auth.users(id) on delete restrict,
 realtor_id uuid references auth.users(id) on delete restrict,
 updated_at timestamptz not null default now(),
 check (realtor_id is null or realtor_id <> lender_id)
);
create index lead_workflow_owner_idx on public.lead_workflow_owners(lender_id,lead_id);
create index lead_workflow_realtor_idx on public.lead_workflow_owners(realtor_id,lead_id) where realtor_id is not null;
create table public.lead_workflow_audit (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references public.leads(id) on delete restrict,
 actor_id uuid not null references auth.users(id) on delete restrict,
 action text not null check(action in ('allocation','realtor_assignment','status')),
 previous_value text, new_value text, occurred_at timestamptz not null default now()
);
create table public.lead_private_notes (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references public.leads(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete restrict,
 body text not null check (char_length(trim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index lead_private_notes_author_idx on public.lead_private_notes(author_id,lead_id,created_at desc);
alter table public.lead_workflow_owners enable row level security;
alter table public.lead_workflow_audit enable row level security;
alter table public.lead_private_notes enable row level security;
revoke all on public.lead_workflow_owners,public.lead_workflow_audit,public.lead_private_notes from public,anon,authenticated,service_role;

create schema render_lead_workflow_private;
revoke all on schema render_lead_workflow_private from public,anon,authenticated;
grant usage on schema render_lead_workflow_private to authenticated;

-- Called from lead RLS and checked RPCs. The current role and accepted
-- connection are evaluated for every request; no JWT user metadata is used.
create function render_lead_workflow_private.can_read(p_lead uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (select 1 from public.lead_workflow_owners w
  where w.lead_id=p_lead and (
   (w.lender_id=auth.uid() and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='lender'))
   or (w.realtor_id=auth.uid()
    and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='realtor')
    and exists(select 1 from public.user_roles r where r.user_id=w.lender_id and r.role='lender')
    and exists(select 1 from public.matches m where m.status='accepted' and
      ((m.requester_id=w.lender_id and m.recipient_id=auth.uid()) or (m.recipient_id=w.lender_id and m.requester_id=auth.uid()))))
  ));
$$;
revoke all on function render_lead_workflow_private.can_read(uuid) from public,anon,authenticated,service_role;
grant execute on function render_lead_workflow_private.can_read(uuid) to authenticated;
create policy leads_select_workflow on public.leads for select to authenticated
using (render_lead_workflow_private.can_read(id));

create function render_lead_workflow_private.allocate(p_lead_id uuid,p_lender_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); prior uuid;
begin
 if actor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or p_lead_id is null or p_lender_id is null then
  raise exception 'Unable to allocate lead' using errcode='42501'; end if;
 perform 1 from public.user_roles where user_id=actor and role='admin' for share;
 if not found then raise exception 'Unable to allocate lead' using errcode='42501'; end if;
 perform 1 from public.leads where id=p_lead_id for update;
 if not found then raise exception 'Lead unavailable' using errcode='22023'; end if;
 perform 1 from public.user_roles where user_id=p_lender_id and role='lender' for share;
 if not found then raise exception 'Lender unavailable' using errcode='22023'; end if;
 select w.lender_id into prior from public.lead_workflow_owners w where w.lead_id=p_lead_id;
 if prior=p_lender_id then raise exception 'Lead already allocated to this lender' using errcode='22023'; end if;
 insert into public.lead_workflow_owners as w(lead_id,lender_id,realtor_id) values(p_lead_id,p_lender_id,null)
 on conflict (lead_id) do update set lender_id=excluded.lender_id,realtor_id=null,updated_at=now();
 insert into public.lead_workflow_audit(lead_id,actor_id,action,previous_value,new_value)
 values(p_lead_id,actor,'allocation',prior::text,p_lender_id::text);
end $$;
create function render_lead_workflow_private.workflow_state(p_lead_id uuid)
returns table(lender_id uuid,realtor_id uuid,is_owner boolean,status text)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Lead unavailable' using errcode='42501'; end if;
 return query select w.lender_id,w.realtor_id,w.lender_id=auth.uid(),l.status
 from public.lead_workflow_owners w join public.leads l on l.id=w.lead_id
 where w.lead_id=p_lead_id and render_lead_workflow_private.can_read(w.lead_id);
end $$;
create function render_lead_workflow_private.assignable_realtors(p_lead_id uuid)
returns table(user_id uuid,display_name text)
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null or not exists(select 1 from public.lead_workflow_owners w join public.user_roles r on r.user_id=w.lender_id and r.role='lender' where w.lead_id=p_lead_id and w.lender_id=actor) then
  raise exception 'Lead unavailable' using errcode='42501'; end if;
 return query select distinct r.user_id,coalesce(nullif(trim(p.display_name),''),'Render member')
 from public.matches m join public.user_roles r on r.role='realtor' and r.user_id=case when m.requester_id=actor then m.recipient_id else m.requester_id end
 left join public.profiles p on p.user_id=r.user_id
 where m.status='accepted' and (m.requester_id=actor or m.recipient_id=actor) order by 2,1 limit 100;
end $$;
create function render_lead_workflow_private.assign_realtor(p_lead_id uuid,p_realtor_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); prior uuid;
begin
 if actor is null or p_lead_id is null then raise exception 'Unable to assign lead' using errcode='42501'; end if;
 perform 1 from public.user_roles where user_id=actor and role='lender' for share;
 if not found then raise exception 'Unable to assign lead' using errcode='42501'; end if;
 select w.realtor_id into prior from public.lead_workflow_owners w where w.lead_id=p_lead_id and w.lender_id=actor for update;
 if not found then raise exception 'Unable to assign lead' using errcode='42501'; end if;
 if p_realtor_id is not null then
  perform 1 from public.user_roles where user_id=p_realtor_id and role='realtor' for share;
  if not found then raise exception 'Connection unavailable' using errcode='42501'; end if;
  perform 1 from public.matches m where m.status='accepted' and ((m.requester_id=actor and m.recipient_id=p_realtor_id) or (m.recipient_id=actor and m.requester_id=p_realtor_id)) for share;
  if not found then raise exception 'Connection unavailable' using errcode='42501'; end if;
 end if;
 if prior is not distinct from p_realtor_id then raise exception 'Assignment unchanged' using errcode='22023'; end if;
 update public.lead_workflow_owners set realtor_id=p_realtor_id,updated_at=now() where lead_id=p_lead_id;
 insert into public.lead_workflow_audit(lead_id,actor_id,action,previous_value,new_value)
 values(p_lead_id,actor,'realtor_assignment',prior::text,p_realtor_id::text);
end $$;
create function render_lead_workflow_private.update_status(p_lead_id uuid,p_status text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); prior text;
begin
 if actor is null or p_status is null or p_status not in ('new','in_progress','closed') then raise exception 'Unable to update lead' using errcode='22023'; end if;
 perform 1 from public.user_roles where user_id=actor and role='lender' for share;
 if not found then raise exception 'Unable to update lead' using errcode='42501'; end if;
 select l.status into prior from public.leads l where l.id=p_lead_id for update;
 if not found then raise exception 'Unable to update lead' using errcode='42501'; end if;
 perform 1 from public.lead_workflow_owners where lead_id=p_lead_id and lender_id=actor for share;
 if not found then raise exception 'Unable to update lead' using errcode='42501'; end if;
 if prior=p_status then raise exception 'Status unchanged' using errcode='22023'; end if;
 update public.leads set status=p_status,updated_at=now() where id=p_lead_id;
 insert into public.lead_workflow_audit(lead_id,actor_id,action,previous_value,new_value) values(p_lead_id,actor,'status',prior,p_status);
end $$;
-- Lock every role and connection relevant to this write so revocation cannot
-- race a note insertion. Reads continue to evaluate current rights per request.
create function render_lead_workflow_private.lock_note_access(p_lead_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); owner_id uuid; assignee uuid;
begin
 if actor is null then return false; end if;
 perform 1 from public.user_roles where user_id=actor and role in ('lender','realtor') for share;
 if not found then return false; end if;
 select w.lender_id,w.realtor_id into owner_id,assignee from public.lead_workflow_owners w where w.lead_id=p_lead_id for share;
 if not found then return false; end if;
 if actor=owner_id then
  return exists(select 1 from public.user_roles where user_id=actor and role='lender');
 end if;
 if actor is distinct from assignee or not exists(select 1 from public.user_roles where user_id=actor and role='realtor') then return false; end if;
 perform 1 from public.user_roles where user_id=owner_id and role='lender' for share;
 if not found then return false; end if;
 perform 1 from public.matches m where m.status='accepted' and
 ((m.requester_id=actor and m.recipient_id=owner_id) or (m.recipient_id=actor and m.requester_id=owner_id)) for share;
 return found;
end $$;
revoke all on function render_lead_workflow_private.lock_note_access(uuid) from public,anon,authenticated,service_role;
create function render_lead_workflow_private.add_note(p_lead_id uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result uuid;
begin
 if actor is null or p_body is null or char_length(trim(p_body)) not between 1 and 2000 then raise exception 'Unable to add note' using errcode='22023'; end if;
 if not render_lead_workflow_private.lock_note_access(p_lead_id) then raise exception 'Lead unavailable' using errcode='42501'; end if;
 insert into public.lead_private_notes(lead_id,author_id,body) values(p_lead_id,actor,trim(p_body)) returning id into result;
 return result;
end $$;
create function render_lead_workflow_private.list_notes(p_lead_id uuid) returns table(id uuid,body text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not render_lead_workflow_private.can_read(p_lead_id) then raise exception 'Lead unavailable' using errcode='42501'; end if;
 return query select n.id,n.body,n.created_at from public.lead_private_notes n where n.lead_id=p_lead_id and n.author_id=auth.uid() order by n.created_at desc,n.id limit 100;
end $$;

create function public.admin_allocate_lead(p_lead_id uuid,p_lender_id uuid) returns void language sql security invoker set search_path='' as $$ select render_lead_workflow_private.allocate(p_lead_id,p_lender_id) $$;
create function public.lead_workflow_state(p_lead_id uuid) returns table(lender_id uuid,realtor_id uuid,is_owner boolean,status text) language sql stable security invoker set search_path='' as $$ select * from render_lead_workflow_private.workflow_state(p_lead_id) $$;
create function public.assignable_realtors(p_lead_id uuid) returns table(user_id uuid,display_name text) language sql stable security invoker set search_path='' as $$ select * from render_lead_workflow_private.assignable_realtors(p_lead_id) $$;
create function public.assign_lead_realtor(p_lead_id uuid,p_realtor_id uuid) returns void language sql security invoker set search_path='' as $$ select render_lead_workflow_private.assign_realtor(p_lead_id,p_realtor_id) $$;
create function public.update_lead_status(p_lead_id uuid,p_status text) returns void language sql security invoker set search_path='' as $$ select render_lead_workflow_private.update_status(p_lead_id,p_status) $$;
create function public.add_lead_note(p_lead_id uuid,p_body text) returns uuid language sql security invoker set search_path='' as $$ select render_lead_workflow_private.add_note(p_lead_id,p_body) $$;
create function public.list_lead_notes(p_lead_id uuid) returns table(id uuid,body text,created_at timestamptz) language sql stable security invoker set search_path='' as $$ select * from render_lead_workflow_private.list_notes(p_lead_id) $$;
revoke all on function render_lead_workflow_private.allocate(uuid,uuid),render_lead_workflow_private.workflow_state(uuid),render_lead_workflow_private.assignable_realtors(uuid),render_lead_workflow_private.assign_realtor(uuid,uuid),render_lead_workflow_private.update_status(uuid,text),render_lead_workflow_private.add_note(uuid,text),render_lead_workflow_private.list_notes(uuid) from public,anon,authenticated,service_role;
revoke all on function public.admin_allocate_lead(uuid,uuid),public.lead_workflow_state(uuid),public.assignable_realtors(uuid),public.assign_lead_realtor(uuid,uuid),public.update_lead_status(uuid,text),public.add_lead_note(uuid,text),public.list_lead_notes(uuid) from public,anon,authenticated,service_role;
grant execute on function render_lead_workflow_private.allocate(uuid,uuid),render_lead_workflow_private.workflow_state(uuid),render_lead_workflow_private.assignable_realtors(uuid),render_lead_workflow_private.assign_realtor(uuid,uuid),render_lead_workflow_private.update_status(uuid,text),render_lead_workflow_private.add_note(uuid,text),render_lead_workflow_private.list_notes(uuid) to authenticated;
grant execute on function public.admin_allocate_lead(uuid,uuid),public.lead_workflow_state(uuid),public.assignable_realtors(uuid),public.assign_lead_realtor(uuid,uuid),public.update_lead_status(uuid,text),public.add_lead_note(uuid,text),public.list_lead_notes(uuid) to authenticated;

create function render_lead_workflow_private.admin_state(p_lead_id uuid)
returns table(lender_id uuid,lender_name text,realtor_id uuid,realtor_name text,updated_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform render_lead_admin_private.require_admin();
 return query select w.lender_id,coalesce(nullif(trim(l.display_name),''),'Render member'),w.realtor_id,
  case when w.realtor_id is null then null else coalesce(nullif(trim(r.display_name),''),'Render member') end,w.updated_at
 from public.lead_workflow_owners w left join public.profiles l on l.user_id=w.lender_id
 left join public.profiles r on r.user_id=w.realtor_id where w.lead_id=p_lead_id;
end $$;
create function render_lead_workflow_private.admin_audit(p_lead_id uuid)
returns table(actor_id uuid,action text,previous_value text,new_value text,occurred_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform render_lead_admin_private.require_admin();
 return query select a.actor_id,a.action,a.previous_value,a.new_value,a.occurred_at
 from public.lead_workflow_audit a where a.lead_id=p_lead_id order by a.occurred_at desc,a.id desc limit 100;
end $$;
create function public.admin_lead_workflow_state(p_lead_id uuid)
returns table(lender_id uuid,lender_name text,realtor_id uuid,realtor_name text,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$ select * from render_lead_workflow_private.admin_state(p_lead_id) $$;
create function public.admin_lead_workflow_audit(p_lead_id uuid)
returns table(actor_id uuid,action text,previous_value text,new_value text,occurred_at timestamptz)
language sql stable security invoker set search_path='' as $$ select * from render_lead_workflow_private.admin_audit(p_lead_id) $$;
revoke all on function render_lead_workflow_private.admin_state(uuid),render_lead_workflow_private.admin_audit(uuid),public.admin_lead_workflow_state(uuid),public.admin_lead_workflow_audit(uuid) from public,anon,authenticated,service_role;
grant execute on function render_lead_workflow_private.admin_state(uuid),render_lead_workflow_private.admin_audit(uuid),public.admin_lead_workflow_state(uuid),public.admin_lead_workflow_audit(uuid) to authenticated;
