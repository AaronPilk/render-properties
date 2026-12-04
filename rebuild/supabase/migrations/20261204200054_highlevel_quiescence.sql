-- An operator must wait for a processing attempt to age before taking it out
-- of service, and for an uncertain result to age before recording an external
-- reconciliation. These conservative waiting periods do not prove the
-- provider did not create a location; independent provider review is required.
create or replace function render_highlevel_private.mark_uncertain(provisioning_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := render_highlevel_private.require_admin();
begin
  update public.highlevel_provisioning set state = 'reconciliation_required', attempt_id = null, updated_at = now()
    where id = provisioning_id and state = 'processing' and updated_at <= now()-interval '10 minutes';
  if not found then raise exception 'Processing must age before reconciliation' using errcode = '42501'; end if;
  insert into public.highlevel_provisioning_audit(provisioning_id, actor_id, actor_kind, from_state, to_state)
    values (provisioning_id, actor, 'admin', 'processing', 'reconciliation_required');
end;
$$;
create or replace function render_highlevel_private.resolve_uncertain(provisioning_id uuid, resolution text, location_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := render_highlevel_private.require_admin(); next_state text;
begin
  if resolution = 'confirmed_created' and location_id ~ '^[a-zA-Z0-9_-]{1,100}$' then next_state := 'active';
  elsif resolution = 'confirmed_absent' and location_id is null then next_state := 'rejected';
  else raise exception 'Unable to reconcile provisioning' using errcode = '22023'; end if;
  update public.highlevel_provisioning set state = next_state, provider_location_id = location_id, updated_at = now()
    where id = provisioning_id and state = 'reconciliation_required' and updated_at <= now()-interval '10 minutes';
  if not found then raise exception 'Uncertain outcome must age before reconciliation' using errcode = '42501'; end if;
  insert into public.highlevel_provisioning_audit(provisioning_id, actor_id, actor_kind, from_state, to_state)
    values (provisioning_id, actor, 'admin', 'reconciliation_required', next_state);
end;
$$;
