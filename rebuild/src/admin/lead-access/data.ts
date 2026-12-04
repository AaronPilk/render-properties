import type { SupabaseClient } from '@supabase/supabase-js'

export type AdminLead = { id: string; lead_type: string; city: string | null; state: string | null; created_at: string }
export type Professional = { user_id: string; display_name: string; email: string | null; roles: string[] }
export type LeadGrant = { user_id: string; display_name: string; email: string | null; granted_at: string }
export type AuditEntry = { actor_id: string; actor_name: string; professional_id: string; professional_name: string; action: 'granted' | 'revoked'; occurred_at: string }

function record(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function stringOrNull(value: unknown) { return value === null || typeof value === 'string' }
function isLead(value: unknown): value is AdminLead {
  return record(value) && typeof value.id === 'string' && typeof value.lead_type === 'string' && stringOrNull(value.city) && stringOrNull(value.state) && typeof value.created_at === 'string'
}
function isProfessional(value: unknown): value is Professional {
  return record(value) && typeof value.user_id === 'string' && typeof value.display_name === 'string' && stringOrNull(value.email) && Array.isArray(value.roles) && value.roles.every(role => typeof role === 'string')
}
function isGrant(value: unknown): value is LeadGrant {
  return record(value) && typeof value.user_id === 'string' && typeof value.display_name === 'string' && stringOrNull(value.email) && typeof value.granted_at === 'string'
}
function isAudit(value: unknown): value is AuditEntry {
  return record(value) && typeof value.actor_id === 'string' && typeof value.actor_name === 'string' && typeof value.professional_id === 'string' && typeof value.professional_name === 'string' && (value.action === 'granted' || value.action === 'revoked') && typeof value.occurred_at === 'string'
}

// Every RPC checks admin role and MFA in Postgres. This client never supplies
// the acting admin identity and has no privileged table writes.
export async function loadAccessOptions(client: SupabaseClient): Promise<{ leads: AdminLead[]; professionals: Professional[] }> {
  const [leads, professionals] = await Promise.all([client.rpc('admin_access_leads'), client.rpc('admin_access_professionals')])
  if (leads.error || professionals.error || !Array.isArray(leads.data) || !leads.data.every(isLead) || !Array.isArray(professionals.data) || !professionals.data.every(isProfessional)) throw new Error('Unable to load access options.')
  return { leads: leads.data, professionals: professionals.data }
}
export async function loadLeadAccess(client: SupabaseClient, leadId: string): Promise<{ grants: LeadGrant[]; audit: AuditEntry[] }> {
  const [grants, audit] = await Promise.all([client.rpc('admin_lead_access', { p_lead: leadId }), client.rpc('admin_lead_access_audit', { p_lead: leadId })])
  if (grants.error || audit.error || !Array.isArray(grants.data) || !grants.data.every(isGrant) || !Array.isArray(audit.data) || !audit.data.every(isAudit)) throw new Error('Unable to load lead access.')
  return { grants: grants.data, audit: audit.data }
}
export async function changeLeadAccess(client: SupabaseClient, leadId: string, professionalId: string, action: 'grant' | 'revoke'): Promise<void> {
  const { error } = await client.rpc('admin_change_lead_access', { p_lead: leadId, p_professional: professionalId, p_action: action })
  if (error) throw new Error('Unable to change access.')
}
