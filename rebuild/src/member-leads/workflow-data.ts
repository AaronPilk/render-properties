import type { SupabaseClient } from '@supabase/supabase-js'

export type LeadWorkflowState = { lender_id: string; realtor_id: string | null; is_owner: boolean; status: string }
export type AssignableRealtor = { user_id: string; display_name: string }
export type LeadNote = { id: string; body: string; created_at: string }
export type LeadStatus = 'new' | 'in_progress' | 'closed'

function row(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
function isWorkflow(value: unknown): value is LeadWorkflowState {
  return row(value) && typeof value.lender_id === 'string' && (value.realtor_id === null || typeof value.realtor_id === 'string') && typeof value.is_owner === 'boolean' && typeof value.status === 'string'
}
function isRealtor(value: unknown): value is AssignableRealtor {
  return row(value) && typeof value.user_id === 'string' && typeof value.display_name === 'string'
}
function isNote(value: unknown): value is LeadNote {
  return row(value) && typeof value.id === 'string' && typeof value.body === 'string' && typeof value.created_at === 'string'
}

// The server verifies the caller's current role, lead access, and assignment eligibility.
export async function loadLeadWorkflow(client: SupabaseClient, leadId: string): Promise<LeadWorkflowState | null> {
  const { data, error } = await client.rpc('lead_workflow_state', { p_lead_id: leadId })
  if (error || !Array.isArray(data) || data.length > 1 || (data.length === 1 && !isWorkflow(data[0]))) throw new Error('Unable to load lead workflow.')
  return data.length ? data[0] as LeadWorkflowState : null
}
export async function loadAssignableRealtors(client: SupabaseClient, leadId: string): Promise<AssignableRealtor[]> {
  const { data, error } = await client.rpc('assignable_realtors', { p_lead_id: leadId })
  if (error || !Array.isArray(data) || !data.every(isRealtor)) throw new Error('Unable to load available realtors.')
  return data
}
export async function loadLeadNotes(client: SupabaseClient, leadId: string): Promise<LeadNote[]> {
  const { data, error } = await client.rpc('list_lead_notes', { p_lead_id: leadId })
  if (error || !Array.isArray(data) || !data.every(isNote)) throw new Error('Unable to load notes.')
  return data
}
export async function assignLeadRealtor(client: SupabaseClient, leadId: string, realtorId: string | null): Promise<void> {
  const { error } = await client.rpc('assign_lead_realtor', { p_lead_id: leadId, p_realtor_id: realtorId })
  if (error) throw new Error('Unable to assign this realtor.')
}
export async function updateLeadStatus(client: SupabaseClient, leadId: string, status: LeadStatus): Promise<void> {
  if (!(['new', 'in_progress', 'closed'] as string[]).includes(status)) throw new Error('Invalid lead status.')
  const { error } = await client.rpc('update_lead_status', { p_lead_id: leadId, p_status: status })
  if (error) throw new Error('Unable to update this lead.')
}
export async function addLeadNote(client: SupabaseClient, leadId: string, body: string): Promise<void> {
  const { error } = await client.rpc('add_lead_note', { p_lead_id: leadId, p_body: body })
  if (error) throw new Error('Unable to save this note.')
}
