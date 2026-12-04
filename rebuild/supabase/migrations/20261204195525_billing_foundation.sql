-- Server-controlled Stripe state. No checkout, prices, territory rights, or
-- external provider calls are configured by this migration.
create table public.billing_subscriptions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete restrict,
 stripe_subscription_id text not null check(stripe_subscription_id ~ '^sub_[A-Za-z0-9]{1,240}$'),
 stripe_customer_id text not null check(stripe_customer_id ~ '^cus_[A-Za-z0-9]{1,240}$'),
 livemode boolean not null,
 status text not null default 'pending_reconciliation' check(status in ('pending_reconciliation','incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
 period_end timestamptz,
 verified_at timestamptz,
 generation bigint not null default 0,
 claim_id uuid,
 claim_until timestamptz,
 updated_at timestamptz not null default now(),
 unique (stripe_subscription_id,livemode),
 check ((claim_id is null) = (claim_until is null))
);
create index billing_subscriptions_user_idx on public.billing_subscriptions(user_id,id);
create table public.billing_entitlements (
 subscription_id uuid primary key references public.billing_subscriptions(id) on delete restrict,
 entitlement_key text not null default 'stripe_subscription_current' check(entitlement_key='stripe_subscription_current'),
 entitled boolean not null default false,
 updated_at timestamptz not null default now()
);
create table public.billing_provider_events (
 event_id text primary key check(event_id ~ '^evt_[A-Za-z0-9]{1,240}$'),
 event_type text not null check(event_type in ('customer.subscription.created','customer.subscription.updated','customer.subscription.deleted')),
 stripe_subscription_id text not null check(stripe_subscription_id ~ '^sub_[A-Za-z0-9]{1,240}$'),
 stripe_customer_id text not null check(stripe_customer_id ~ '^cus_[A-Za-z0-9]{1,240}$'),
 livemode boolean not null, event_created bigint not null check(event_created>=0),
 body_sha256 text not null check(body_sha256 ~ '^[a-f0-9]{64}$'), received_at timestamptz not null default now()
);
create index billing_provider_events_subscription_idx on public.billing_provider_events(stripe_subscription_id,livemode,received_at desc);
create table public.billing_mapping_audit (
 id uuid primary key default gen_random_uuid(), actor_id uuid not null references auth.users(id) on delete restrict,
 subscription_id uuid not null references public.billing_subscriptions(id) on delete restrict, created_at timestamptz not null default now()
);
alter table public.billing_subscriptions enable row level security;
alter table public.billing_entitlements enable row level security;
alter table public.billing_provider_events enable row level security;
alter table public.billing_mapping_audit enable row level security;
revoke all on public.billing_subscriptions,public.billing_entitlements,public.billing_provider_events,public.billing_mapping_audit from public,anon,authenticated,service_role;
create policy require_verified_mfa on public.billing_subscriptions as restrictive for all to authenticated using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));
create policy require_verified_mfa on public.billing_entitlements as restrictive for all to authenticated using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));
create policy require_verified_mfa on public.billing_provider_events as restrictive for all to authenticated using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));
create policy require_verified_mfa on public.billing_mapping_audit as restrictive for all to authenticated using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()));

create schema render_billing_private;
revoke all on schema render_billing_private from public,anon,authenticated,service_role;
grant usage on schema render_billing_private to authenticated,service_role;
create function render_billing_private.prevent_event_change() returns trigger language plpgsql security invoker set search_path='' as $$
begin raise exception 'Provider event log is immutable' using errcode='42501'; end $$;
revoke all on function render_billing_private.prevent_event_change() from public,anon,authenticated,service_role;
create trigger immutable_billing_events before update or delete on public.billing_provider_events for each row execute function render_billing_private.prevent_event_change();

-- Admin explicitly establishes the account mapping after external verification.
-- Mapping does not establish payment, product access, or entitlement.
create function render_billing_private.link_subscription(p_user uuid,p_customer text,p_subscription text,p_livemode boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); result uuid;
begin
 if actor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not render_security_private.assurance_satisfied() then raise exception 'Admin access required' using errcode='42501'; end if;
 perform 1 from public.user_roles where user_id=actor and role='admin' for share;
 if not found then raise exception 'Admin access required' using errcode='42501'; end if;
 if p_user is null or p_livemode is null or p_customer is null or p_subscription is null or p_customer !~ '^cus_[A-Za-z0-9]{1,240}$' or p_subscription !~ '^sub_[A-Za-z0-9]{1,240}$' or not exists(select 1 from auth.users where id=p_user) then raise exception 'Invalid billing mapping' using errcode='22023'; end if;
 insert into public.billing_subscriptions(user_id,stripe_customer_id,stripe_subscription_id,livemode) values(p_user,p_customer,p_subscription,p_livemode) returning id into result;
 insert into public.billing_entitlements(subscription_id) values(result);
 insert into public.billing_mapping_audit(actor_id,subscription_id) values(actor,result);
 return result;
end $$;
-- Atomic event de-duplication. A repeated ID with a changed body fails; a
-- duplicate of the same signed bytes is acknowledged without changing state.
create function render_billing_private.record_event(p_event_id text,p_event_type text,p_subscription text,p_customer text,p_livemode boolean,p_created bigint,p_hash text) returns boolean
language plpgsql security definer set search_path='' as $$
declare inserted boolean:=false; old_hash text; item uuid;
begin
 insert into public.billing_provider_events(event_id,event_type,stripe_subscription_id,stripe_customer_id,livemode,event_created,body_sha256)
 values(p_event_id,p_event_type,p_subscription,p_customer,p_livemode,p_created,p_hash) on conflict(event_id) do nothing returning true into inserted;
 if not coalesce(inserted,false) then
  select body_sha256 into old_hash from public.billing_provider_events where event_id=p_event_id;
  if old_hash is distinct from p_hash then raise exception 'Event identity conflict' using errcode='22023'; end if;
  return false;
 end if;
 -- A signed event is only a change signal: no ordering assumption, and no
 -- trust in payload status. Even older unique events require a fresh read.
 update public.billing_subscriptions set status='pending_reconciliation',period_end=null,verified_at=null,generation=generation+1,claim_id=null,claim_until=null,updated_at=now()
 where stripe_subscription_id=p_subscription and livemode=p_livemode returning id into item;
 if item is not null then update public.billing_entitlements set entitled=false,updated_at=now() where subscription_id=item; end if;
 return true;
end $$;
-- A short lease serializes reconciliation; generation invalidates a snapshot
-- if any new signed event arrives while the provider is being read.
create function render_billing_private.claim(p_subscription uuid,p_livemode boolean)
returns table(claim_id uuid,generation bigint,stripe_subscription_id text,stripe_customer_id text,livemode boolean)
language plpgsql security definer set search_path='' as $$
declare item public.billing_subscriptions%rowtype;
begin
 update public.billing_subscriptions b set claim_id=gen_random_uuid(),claim_until=now()+interval '5 minutes',
  status='pending_reconciliation',verified_at=null,period_end=null,updated_at=now()
 where b.id=p_subscription and b.livemode=p_livemode and (b.status='pending_reconciliation' or b.verified_at <= now()-interval '23 hours')
  and (b.claim_id is null or b.claim_until < now()) returning b.* into item;
 if not found then return; end if;
 update public.billing_entitlements set entitled=false,updated_at=now() where subscription_id=item.id;
 return query select item.claim_id,item.generation,item.stripe_subscription_id,item.stripe_customer_id,item.livemode;
end $$;
create function render_billing_private.finish(p_subscription uuid,p_claim uuid,p_generation bigint,p_customer text,p_livemode boolean,p_status text,p_period_end timestamptz) returns boolean
language plpgsql security definer set search_path='' as $$
declare item uuid;
begin
 if p_status is null or p_status not in ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused') then raise exception 'Invalid provider status' using errcode='22023'; end if;
 update public.billing_subscriptions b set status=p_status,period_end=p_period_end,verified_at=now(),updated_at=now(),claim_id=null,claim_until=null
 where b.id=p_subscription and b.claim_id=p_claim and b.claim_until>=now() and b.generation=p_generation
  and b.stripe_customer_id=p_customer and b.livemode=p_livemode and b.status='pending_reconciliation' returning b.id into item;
 if item is null then return false; end if;
 update public.billing_entitlements set entitled=p_status in ('active','trialing'),updated_at=now() where subscription_id=item;
 return true;
end $$;
create function render_billing_private.member_status()
returns table(provider text,status text,period_end timestamptz,entitled boolean,livemode boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not render_security_private.assurance_satisfied() then raise exception 'Sign in required' using errcode='42501'; end if;
 return query select 'stripe'::text,b.status,b.period_end,
  coalesce((e.entitled and b.verified_at > now()-interval '24 hours' and (b.period_end is null or b.period_end>now())),false),b.livemode
 from public.billing_subscriptions b join public.billing_entitlements e on e.subscription_id=b.id
 where b.user_id=auth.uid() order by b.updated_at desc,b.id limit 100;
end $$;
create function render_billing_private.admin_accounts()
returns table(user_id uuid,display_name text,provider text,status text,period_end timestamptz,entitled boolean,livemode boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not render_security_private.assurance_satisfied() or not exists(select 1 from public.user_roles where user_id=auth.uid() and role='admin') then raise exception 'Admin access required' using errcode='42501'; end if;
 return query select b.user_id,coalesce(nullif(trim(p.display_name),''),'Render member'),'stripe'::text,b.status,b.period_end,
  coalesce((e.entitled and b.verified_at > now()-interval '24 hours' and (b.period_end is null or b.period_end>now())),false),b.livemode
 from public.billing_subscriptions b join public.billing_entitlements e on e.subscription_id=b.id
 left join public.profiles p on p.user_id=b.user_id order by b.updated_at desc,b.id limit 100;
end $$;
create function public.admin_link_stripe_subscription(p_user uuid,p_customer text,p_subscription text,p_livemode boolean) returns uuid language sql security invoker set search_path='' as $$ select render_billing_private.link_subscription(p_user,p_customer,p_subscription,p_livemode) $$;
create function public.record_stripe_billing_event(p_event_id text,p_event_type text,p_subscription text,p_customer text,p_livemode boolean,p_created bigint,p_hash text) returns boolean language sql security invoker set search_path='' as $$ select render_billing_private.record_event(p_event_id,p_event_type,p_subscription,p_customer,p_livemode,p_created,p_hash) $$;
create function public.claim_stripe_reconciliation(p_subscription uuid,p_livemode boolean) returns table(claim_id uuid,generation bigint,stripe_subscription_id text,stripe_customer_id text,livemode boolean) language sql security invoker set search_path='' as $$ select * from render_billing_private.claim(p_subscription,p_livemode) $$;
create function public.finish_stripe_reconciliation(p_subscription uuid,p_claim uuid,p_generation bigint,p_customer text,p_livemode boolean,p_status text,p_period_end timestamptz) returns boolean language sql security invoker set search_path='' as $$ select render_billing_private.finish(p_subscription,p_claim,p_generation,p_customer,p_livemode,p_status,p_period_end) $$;
create function public.member_billing_status() returns table(provider text,status text,period_end timestamptz,entitled boolean,livemode boolean) language sql stable security invoker set search_path='' as $$ select * from render_billing_private.member_status() $$;
create function public.admin_billing_accounts() returns table(user_id uuid,display_name text,provider text,status text,period_end timestamptz,entitled boolean,livemode boolean) language sql stable security invoker set search_path='' as $$ select * from render_billing_private.admin_accounts() $$;
revoke all on function render_billing_private.link_subscription(uuid,text,text,boolean),render_billing_private.record_event(text,text,text,text,boolean,bigint,text),render_billing_private.claim(uuid,boolean),render_billing_private.finish(uuid,uuid,bigint,text,boolean,text,timestamptz),render_billing_private.member_status(),render_billing_private.admin_accounts() from public,anon,authenticated,service_role;
revoke all on function public.admin_link_stripe_subscription(uuid,text,text,boolean),public.record_stripe_billing_event(text,text,text,text,boolean,bigint,text),public.claim_stripe_reconciliation(uuid,boolean),public.finish_stripe_reconciliation(uuid,uuid,bigint,text,boolean,text,timestamptz),public.member_billing_status(),public.admin_billing_accounts() from public,anon,authenticated,service_role;
grant execute on function render_billing_private.link_subscription(uuid,text,text,boolean),render_billing_private.member_status(),render_billing_private.admin_accounts(),public.admin_link_stripe_subscription(uuid,text,text,boolean),public.member_billing_status(),public.admin_billing_accounts() to authenticated;
grant execute on function render_billing_private.record_event(text,text,text,text,boolean,bigint,text),render_billing_private.claim(uuid,boolean),render_billing_private.finish(uuid,uuid,bigint,text,boolean,text,timestamptz),public.record_stripe_billing_event(text,text,text,text,boolean,bigint,text),public.claim_stripe_reconciliation(uuid,boolean),public.finish_stripe_reconciliation(uuid,uuid,bigint,text,boolean,text,timestamptz) to service_role;
-- A trusted scheduler may poll due records; never exposed to browser roles.
create function render_billing_private.pending(p_livemode boolean) returns table(id uuid)
language sql stable security definer set search_path='' as $$
 select b.id from public.billing_subscriptions b
 where b.livemode=p_livemode and (b.status='pending_reconciliation' or b.verified_at <= now()-interval '23 hours')
 and (b.claim_id is null or b.claim_until < now())
 order by b.updated_at,b.id limit 100
$$;
create function public.pending_stripe_reconciliations(p_livemode boolean) returns table(id uuid)
language sql stable security invoker set search_path='' as $$ select * from render_billing_private.pending(p_livemode) $$;
revoke all on function render_billing_private.pending(boolean),public.pending_stripe_reconciliations(boolean) from public,anon,authenticated,service_role;
grant execute on function render_billing_private.pending(boolean),public.pending_stripe_reconciliations(boolean) to service_role;
