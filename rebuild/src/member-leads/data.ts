import type { SupabaseClient } from '@supabase/supabase-js'

export type LeadDetails = {
  id: string; lead_type: string; status: string; city: string | null; state: string | null
  postal_code: string | null; created_at: string; updated_at: string
}
export type LeadContact = { contact_name: string; contact_email: string; contact_phone: string | null; consent_version: string; consented_at: string }
function isContact(value: unknown): value is LeadContact {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const row = value as Record<string, unknown>
  return typeof row.contact_name === 'string' && typeof row.contact_email === 'string' &&
    (row.contact_phone === null || typeof row.contact_phone === 'string') &&
    typeof row.consent_version === 'string' && typeof row.consented_at === 'string'
}
function isLead(value: unknown): value is LeadDetails {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const row = value as Record<string, unknown>
  const nullable = (item: unknown) => item === null || typeof item === 'string'
  return typeof row.id === 'string' && typeof row.lead_type === 'string' && typeof row.status === 'string' &&
    nullable(row.city) && nullable(row.state) && nullable(row.postal_code) && typeof row.created_at === 'string' && typeof row.updated_at === 'string'
}

/** Row-level security decides access; a missing or revoked row is unavailable. */
export async function loadLeadDetails(client: SupabaseClient, leadId: string): Promise<LeadDetails | null> {
  const result = await client.from('leads')
    .select('id,lead_type,status,city,state,postal_code,created_at,updated_at')
    .eq('id', leadId).maybeSingle()
  if (result.error || (result.data !== null && (!isLead(result.data) || result.data.id !== leadId))) throw new Error('Unable to load lead details.')
  return result.data as LeadDetails | null
}

/** Only the checked RPC can resolve contact information from an inquiry. */
export async function loadLeadContact(client: SupabaseClient, leadId: string): Promise<LeadContact | null> {
  const { data, error } = await client.rpc('member_lead_contact', { p_lead: leadId })
  if (error || !Array.isArray(data) || data.length > 1 || (data.length === 1 && !isContact(data[0]))) throw new Error('Unable to load contact details.')
  return data.length === 0 ? null : data[0] as LeadContact
}
