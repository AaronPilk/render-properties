-- Resolve the server-recorded target only for an existing, matching claim.
-- No user profile, contact information, or provider credential is returned.
create function render_highlevel_private.claim_context(provisioning_id uuid, claim_id uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare target uuid;
begin
  select h.target_user_id into target from public.highlevel_provisioning h
    where h.id = provisioning_id and h.state = 'processing' and h.attempt_id = claim_id;
  if target is null then raise exception 'Unable to access provisioning claim' using errcode = '42501'; end if;
  return target;
end;
$$;
create function public.highlevel_claim_context(provisioning_id uuid, claim_id uuid) returns uuid
language sql stable security invoker set search_path = '' as $$ select render_highlevel_private.claim_context(provisioning_id, claim_id) $$;
revoke all on function render_highlevel_private.claim_context(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.highlevel_claim_context(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function render_highlevel_private.claim_context(uuid, uuid) to service_role;
grant execute on function public.highlevel_claim_context(uuid, uuid) to service_role;
