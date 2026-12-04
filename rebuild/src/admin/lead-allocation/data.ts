import type { SupabaseClient } from '@supabase/supabase-js'
export type Allocation = { lender_id: string; lender_name: string; realtor_id: string | null; realtor_name: string | null; updated_at: string }
export type AllocationAudit = { actor_id: string; action: string; previous_value: string | null; new_value: string | null; occurred_at: string }
function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null && !Array.isArray(value) }
function nullable(value: unknown): value is string | null { return value === null || typeof value === 'string' }
function isAllocation(value: unknown): value is Allocation { return record(value) && typeof value.lender_id === 'string' && typeof value.lender_name === 'string' && nullable(value.realtor_id) && nullable(value.realtor_name) && typeof value.updated_at === 'string' }
function isAudit(value: unknown): value is AllocationAudit { return record(value) && typeof value.actor_id === 'string' && typeof value.action === 'string' && nullable(value.previous_value) && nullable(value.new_value) && typeof value.occurred_at === 'string' }
export async function loadAllocation(client: SupabaseClient, leadId: string): Promise<{ allocation: Allocation | null; audit: AllocationAudit[] }> {
  const [state, audit] = await Promise.all([client.rpc('admin_lead_workflow_state', { p_lead_id: leadId }), client.rpc('admin_lead_workflow_audit', { p_lead_id: leadId })])
  if (state.error || audit.error || !Array.isArray(state.data) || state.data.length > 1 || (state.data.length === 1 && !isAllocation(state.data[0])) || !Array.isArray(audit.data) || !audit.data.every(isAudit)) throw new Error('Unable to load allocation.')
  return { allocation: state.data.length ? state.data[0] : null, audit: audit.data }
}
export async function allocateLead(client: SupabaseClient, leadId: string, lenderId: string): Promise<void> {
  const { error } = await client.rpc('admin_allocate_lead', { p_lead_id: leadId, p_lender_id: lenderId })
  if (error) throw new Error('Unable to allocate lead.')
}
