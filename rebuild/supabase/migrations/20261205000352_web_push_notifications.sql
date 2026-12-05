-- Explicitly opted-in devices. No user contact, lead or message content is sent.
create schema render_push_private;
revoke all on schema render_push_private from public, anon, authenticated, service_role;
grant usage on schema render_push_private to authenticated, service_role;
create table render_push_private.subscriptions (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null references auth.sessions(id) on delete cascade,
 endpoint text not null unique, p256dh text not null, auth_secret text not null,
 expires_at timestamptz not null, created_at timestamptz not null default now()
);
alter table render_push_private.subscriptions enable row level security;
revoke all on render_push_private.subscriptions from public,anon,authenticated,service_role;
create table render_push_private.deliveries (
 id uuid primary key default gen_random_uuid(), subscription_id uuid not null references render_push_private.subscriptions(id) on delete cascade,
 notification_id uuid not null references public.member_notifications(id) on delete cascade,
 status text not null default 'pending' check (status in ('pending','processing','accepted','failed')),
 attempts int not null default 0, available_at timestamptz not null default now(), lease_id uuid, lease_until timestamptz,
 unique(subscription_id,notification_id)
);
alter table render_push_private.deliveries enable row level security;
revoke all on render_push_private.deliveries from public,anon,authenticated,service_role;
create index push_pending on render_push_private.deliveries(available_at) where status in ('pending','processing');

create function render_push_private.enroll(p_endpoint text,p_p256dh text,p_auth text,p_expiration timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); session_ref uuid;
begin
 if actor is null or not render_security_private.assurance_satisfied() or not exists(select 1 from public.user_roles where user_id=actor and role in ('lender','realtor','vendor','admin')) then raise exception 'Professional access required' using errcode='42501'; end if;
 begin session_ref := (auth.jwt()->>'session_id')::uuid; exception when others then raise exception 'Active session required' using errcode='42501'; end;
 if session_ref is null or not exists(select 1 from auth.sessions where id=session_ref and user_id=actor) then raise exception 'Active session required' using errcode='42501'; end if;
 -- Exactly trusted push providers; prohibits credentials, ports, query/fragment, localhost and redirect abuse.
 if p_endpoint is null or length(p_endpoint)>2048 or p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]push[.]apple[.]com|[a-z0-9-]+[.]notify[.]windows[.]com)/[A-Za-z0-9_./~%:-]+$'
 or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$'
 or (p_expiration is not null and p_expiration<=now()) then raise exception 'Invalid push subscription' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 delete from render_push_private.subscriptions where user_id=actor and expires_at<=now();
 if exists(select 1 from render_push_private.subscriptions where endpoint=p_endpoint and user_id<>actor) then raise exception 'This device is registered to another account' using errcode='42501'; end if;
 if not exists(select 1 from render_push_private.subscriptions where endpoint=p_endpoint) and (select count(*) from render_push_private.subscriptions where user_id=actor)>=10 then raise exception 'Device limit reached' using errcode='22023'; end if;
 insert into render_push_private.subscriptions(user_id,session_id,endpoint,p256dh,auth_secret,expires_at) values(actor,session_ref,p_endpoint,p_p256dh,p_auth,least(coalesce(p_expiration,now()+interval '30 days'),now()+interval '30 days'))
 on conflict(endpoint) do update set session_id=excluded.session_id,p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,expires_at=excluded.expires_at where render_push_private.subscriptions.user_id=actor;
 if not found then raise exception 'This device is registered to another account' using errcode='42501'; end if;
end $$;
create function render_push_private.unenroll(p_endpoint text) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not render_security_private.assurance_satisfied() then raise exception 'Sign in required' using errcode='42501'; end if;
 delete from render_push_private.subscriptions where user_id=auth.uid() and endpoint=p_endpoint;
end $$;
create function public.enroll_push_device(p_endpoint text,p_p256dh text,p_auth text,p_expiration timestamptz default null) returns void language sql security invoker set search_path='' as $$ select render_push_private.enroll(p_endpoint,p_p256dh,p_auth,p_expiration) $$;
create function public.unenroll_push_device(p_endpoint text) returns void language sql security invoker set search_path='' as $$ select render_push_private.unenroll(p_endpoint) $$;
revoke all on function render_push_private.enroll(text,text,text,timestamptz),render_push_private.unenroll(text),public.enroll_push_device(text,text,text,timestamptz),public.unenroll_push_device(text) from public,anon,authenticated,service_role;
grant execute on function render_push_private.enroll(text,text,text,timestamptz),render_push_private.unenroll(text),public.enroll_push_device(text,text,text,timestamptz),public.unenroll_push_device(text) to authenticated;

create function render_push_private.enqueue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into render_push_private.deliveries(subscription_id,notification_id)
 select s.id,new.id from render_push_private.subscriptions s where s.user_id=new.user_id and s.expires_at>now();
 return new;
end $$;
revoke all on function render_push_private.enqueue() from public,anon,authenticated,service_role;
create trigger push_enqueue after insert on public.member_notifications for each row execute function render_push_private.enqueue();

-- Only server key can claim. Leases bound duplicate sends across concurrent cron runs.
create function render_push_private.claim() returns table(delivery_id uuid, claim_id uuid, endpoint text, p256dh text, auth_secret text)
language plpgsql security definer set search_path='' as $$
begin
 delete from render_push_private.subscriptions s where s.expires_at<=now();
 delete from render_push_private.deliveries d where exists (select 1 from public.member_notifications n where n.id=d.notification_id and n.created_at<now()-interval '1 day');
 update render_push_private.deliveries set status='failed',lease_id=null,lease_until=null where status='processing' and lease_until<now() and attempts>=3;
 return query with chosen as (
  select d.id from render_push_private.deliveries d join render_push_private.subscriptions s on s.id=d.subscription_id
  where ((d.status='pending' and d.available_at<=now()) or (d.status='processing' and d.lease_until<now())) and d.attempts<3
   and s.expires_at>now() and exists(select 1 from auth.sessions sess where sess.id=s.session_id and sess.user_id=s.user_id) and exists(select 1 from public.user_roles r where r.user_id=s.user_id and r.role in ('lender','realtor','vendor','admin'))
  order by d.available_at,d.id for update of d skip locked limit 20
 ), leased as (
  update render_push_private.deliveries d set status='processing',attempts=d.attempts+1,lease_id=gen_random_uuid(),lease_until=now()+interval '5 minutes' from chosen where d.id=chosen.id
  returning d.id,d.lease_id,d.subscription_id
 ) select l.id,l.lease_id,s.endpoint,s.p256dh,s.auth_secret from leased l join render_push_private.subscriptions s on s.id=l.subscription_id;
end $$;
create function render_push_private.finish(p_delivery uuid,p_claim uuid,p_result text) returns void language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if p_result not in ('accepted','expired','retry','failed') then raise exception 'Invalid result' using errcode='22023'; end if;
 select subscription_id into sid from render_push_private.deliveries where id=p_delivery and status='processing' and lease_id=p_claim and lease_until>now() for update;
 if not found then raise exception 'Claim expired' using errcode='22023'; end if;
 if p_result='expired' then delete from render_push_private.subscriptions where id=sid; return; end if;
 update render_push_private.deliveries set status=case when p_result='accepted' then 'accepted' when p_result='retry' and attempts<3 then 'pending' else 'failed' end,
  available_at=now()+interval '5 minutes',lease_id=null,lease_until=null where id=p_delivery;
end $$;
create function public.claim_push_deliveries() returns table(delivery_id uuid,claim_id uuid,endpoint text,p256dh text,auth_secret text) language sql security invoker set search_path='' as $$ select * from render_push_private.claim() $$;
create function public.finish_push_delivery(p_delivery uuid,p_claim uuid,p_result text) returns void language sql security invoker set search_path='' as $$ select render_push_private.finish(p_delivery,p_claim,p_result) $$;
revoke all on function render_push_private.claim(),render_push_private.finish(uuid,uuid,text),public.claim_push_deliveries(),public.finish_push_delivery(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function render_push_private.claim(),render_push_private.finish(uuid,uuid,text),public.claim_push_deliveries(),public.finish_push_delivery(uuid,uuid,text) to service_role;
create function render_push_private.enabled(p_endpoint text) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and render_security_private.assurance_satisfied() and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role in ('lender','realtor','vendor','admin')) and exists(select 1 from render_push_private.subscriptions where user_id=auth.uid() and endpoint=p_endpoint and expires_at>now() and session_id::text=auth.jwt()->>'session_id' and exists(select 1 from auth.sessions sess where sess.id=session_id and sess.user_id=auth.uid()))
$$;
create function public.push_device_enabled(p_endpoint text) returns boolean language sql stable security invoker set search_path='' as $$ select render_push_private.enabled(p_endpoint) $$;
revoke all on function render_push_private.enabled(text),public.push_device_enabled(text) from public,anon,authenticated,service_role;
grant execute on function render_push_private.enabled(text),public.push_device_enabled(text) to authenticated;
