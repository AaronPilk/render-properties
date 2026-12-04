import type { SupabaseClient } from '@supabase/supabase-js'
export type ProvisioningState = 'requested' | 'processing' | 'active' | 'rejected' | 'reconciliation_required'
export type ProvisioningItem = { id: string; target_user_id: string; display_name: string; email: string | null; state: ProvisioningState; provider_location_id: string | null; created_at: string }
const states = ['requested', 'processing', 'active', 'rejected', 'reconciliation_required']
const validUUID = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
export async function loadProvisioningQueue(client: SupabaseClient): Promise<ProvisioningItem[]> {
  const { data, error } = await client.rpc('highlevel_provisioning_queue')
  if (error || !Array.isArray(data) || !data.every((row: unknown) => object(row) && typeof row.id === 'string' && typeof row.target_user_id === 'string' && typeof row.display_name === 'string' && (row.email === null || typeof row.email === 'string') && states.includes(String(row.state)) && (row.provider_location_id === null || typeof row.provider_location_id === 'string') && typeof row.created_at === 'string')) throw new Error('Provisioning queue unavailable')
  return data as ProvisioningItem[]
}
export async function requestProvisioning(client: SupabaseClient, target: string): Promise<void> {
  if (!validUUID(target)) throw new Error('Invalid target')
  const { data, error } = await client.rpc('request_highlevel_provisioning', { target })
  if (error || typeof data !== 'string') throw new Error('Provisioning request unavailable')
}
export async function markProvisioningUncertain(client: SupabaseClient, id: string): Promise<void> {
  if (!validUUID(id)) throw new Error('Invalid provisioning record')
  const { error } = await client.rpc('mark_highlevel_uncertain', { provisioning_id: id })
  if (error) throw new Error('Unable to update provisioning record')
}
export async function resolveProvisioningUncertain(client: SupabaseClient, id: string, resolution: 'confirmed_created' | 'confirmed_absent', locationId: string | null): Promise<void> {
  if (!validUUID(id) || !((resolution === 'confirmed_created' && typeof locationId === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(locationId)) || (resolution === 'confirmed_absent' && locationId === null))) throw new Error('Invalid reconciliation')
  const { error } = await client.rpc('resolve_highlevel_uncertain', { provisioning_id: id, resolution, location_id: locationId })
  if (error) throw new Error('Unable to reconcile provisioning record')
}
