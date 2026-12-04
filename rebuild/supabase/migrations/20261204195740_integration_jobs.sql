-- Bounded service-only queue inspection. Processing uses the existing atomic
-- claim/complete RPCs; the list alone never grants a claim or calls a provider.
create function render_highlevel_private.pending_jobs() returns table(id uuid)
language sql stable security definer set search_path = '' as $$
  select h.id from public.highlevel_provisioning h where h.state='requested' and h.attempt_count=0
  order by h.created_at, h.id limit 10;
$$;
create function render_highlevel_private.provisioning_name(p_user uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare result text;
begin
  if not exists(select 1 from public.highlevel_provisioning h where h.target_user_id=p_user and h.state='processing' and h.attempt_id is not null) then
    raise exception 'No active provisioning claim' using errcode='42501';
  end if;
  select coalesce(nullif(trim(p.company_name),''),nullif(trim(p.display_name),'')) into result from public.profiles p where p.user_id=p_user;
  if result is null then raise exception 'Complete the professional profile before provisioning' using errcode='22023'; end if;
  return result;
end $$;
create function public.pending_highlevel_jobs() returns table(id uuid)
language sql stable security invoker set search_path = '' as $$ select * from render_highlevel_private.pending_jobs(); $$;
create function public.highlevel_provisioning_name(p_user uuid) returns text
language sql stable security invoker set search_path = '' as $$ select render_highlevel_private.provisioning_name(p_user); $$;
revoke all on function render_highlevel_private.pending_jobs(), render_highlevel_private.provisioning_name(uuid), public.pending_highlevel_jobs(), public.highlevel_provisioning_name(uuid) from public, anon, authenticated, service_role;
grant execute on function render_highlevel_private.pending_jobs(), render_highlevel_private.provisioning_name(uuid), public.pending_highlevel_jobs(), public.highlevel_provisioning_name(uuid) to service_role;
