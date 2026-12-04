-- Central Data API guard covers RPCs as well as table endpoints. Restrictive
-- RLS additionally covers table reads through other database entry points.
-- Auth enrollment/challenge remains served by GoTrue, outside PostgREST.
create schema render_security_private;
revoke all on schema render_security_private from public, anon, authenticated;
grant usage on schema render_security_private to anon, authenticated, service_role;

create function render_security_private.assurance_satisfied() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (
    coalesce(auth.jwt()->>'aal' = 'aal2', false) or not exists (
      select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified'
    )
  );
$$;
revoke all on function render_security_private.assurance_satisfied() from public, anon, authenticated;
grant execute on function render_security_private.assurance_satisfied() to authenticated;

create function render_security_private.enforce_request_assurance() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not render_security_private.assurance_satisfied() then
    raise exception 'Authenticator verification required' using errcode = '42501';
  end if;
end;
$$;
revoke all on function render_security_private.enforce_request_assurance() from public, anon, authenticated;
grant execute on function render_security_private.enforce_request_assurance() to anon, authenticated, service_role;

-- Do not silently replace unrelated pre-request controls on another stack.
do $$
declare existing_hook text; item record;
begin
  select split_part(setting, '=', 2) into existing_hook
    from pg_roles r, unnest(coalesce(r.rolconfig, '{}'::text[])) setting
    where r.rolname = 'authenticator' and setting like 'pgrst.db_pre_request=%';
  if existing_hook is not null and existing_hook <> 'render_security_private.enforce_request_assurance' then
    raise exception 'Existing Data API hook must be composed with MFA enforcement';
  end if;
  for item in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r' and c.relrowsecurity loop
    execute format('create policy require_verified_mfa on public.%I as restrictive for all to authenticated using ((select render_security_private.assurance_satisfied())) with check ((select render_security_private.assurance_satisfied()))', item.relname);
  end loop;
end $$;
alter role authenticator set pgrst.db_pre_request = 'render_security_private.enforce_request_assurance';
notify pgrst, 'reload config';
