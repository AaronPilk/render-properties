import type { SupabaseClient } from '@supabase/supabase-js'

export type BillingRecord = { provider: string; status: string; period_end: string | null; entitled: boolean; livemode: boolean }
export type AdminBillingRecord = BillingRecord & { user_id: string; display_name: string }
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function isBillingRecord(value: unknown): value is BillingRecord {
  return record(value) && typeof value.provider === 'string' && typeof value.status === 'string' && (value.period_end === null || typeof value.period_end === 'string') && typeof value.entitled === 'boolean' && typeof value.livemode === 'boolean'
}
function isAdminBillingRecord(value: unknown): value is AdminBillingRecord {
  return isBillingRecord(value) && typeof (value as unknown as Record<string, unknown>).user_id === 'string' && typeof (value as unknown as Record<string, unknown>).display_name === 'string'
}

// Both RPCs authorize reads on the server. The client supplies no user ID.
export async function loadMemberBilling(client: SupabaseClient): Promise<BillingRecord[]> {
  const { data, error } = await client.rpc('member_billing_status')
  if (error || !Array.isArray(data) || !data.every(isBillingRecord)) throw new Error('Unable to load billing status.')
  return data
}
export async function loadAdminBilling(client: SupabaseClient): Promise<AdminBillingRecord[]> {
  const { data, error } = await client.rpc('admin_billing_accounts')
  if (error || !Array.isArray(data) || !data.every(isAdminBillingRecord)) throw new Error('Unable to load billing accounts.')
  return data
}
