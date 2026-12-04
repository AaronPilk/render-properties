-- Qualify the role column: RETURNS TABLE defines a PL/pgSQL variable named
-- user_id. Unqualified references failed as ambiguous on real PostgreSQL.
create or replace function render_billing_private.admin_accounts()
returns table(user_id uuid,display_name text,provider text,status text,period_end timestamptz,entitled boolean,livemode boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not render_security_private.assurance_satisfied() or not exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='admin') then raise exception 'Admin access required' using errcode='42501'; end if;
 return query select b.user_id,coalesce(nullif(trim(p.display_name),''),'Render member'),'stripe'::text,b.status,b.period_end,
  coalesce((e.entitled and b.verified_at > now()-interval '24 hours' and (b.period_end is null or b.period_end>now())),false),b.livemode
 from public.billing_subscriptions b join public.billing_entitlements e on e.subscription_id=b.id
 left join public.profiles p on p.user_id=b.user_id order by b.updated_at desc,b.id limit 100;
end $$;
