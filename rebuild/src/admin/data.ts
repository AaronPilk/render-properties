import type { SupabaseClient } from '@supabase/supabase-js'

export type AdminLead = { id: string; type: string; status: string; city: string | null; state: string | null; createdAt: string }
export type AdminDashboard = { profiles: number; leads: number; matches: number; recentLeads: AdminLead[] }
export type AdminResult = { status: 'forbidden' } | { status: 'mfa-required' } | { status: 'ready'; data: AdminDashboard }

// These checks choose the UI state only. The database verifies admin role and
// MFA again inside the same statement that reads dashboard data.
export async function loadAdminDashboard(client: SupabaseClient, userId: string): Promise<AdminResult> {
  const role = await client.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').maybeSingle()
  if (role.error) throw new Error('Admin dashboard unavailable')
  if (!role.data) return { status: 'forbidden' }
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel()
  if (assurance.error) throw new Error('Unable to verify session')
  if (assurance.data.currentLevel !== 'aal2') return { status: 'mfa-required' }
  const response = await client.rpc('admin_dashboard')
  if (response.error || !isDashboard(response.data)) throw new Error('Admin dashboard unavailable')
  return { status: 'ready', data: response.data }
}

function isDashboard(value: unknown): value is AdminDashboard {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  if (!['profiles', 'leads', 'matches'].every(key => Number.isSafeInteger(data[key]) && Number(data[key]) >= 0)) return false
  return Array.isArray(data.recentLeads) && data.recentLeads.every((lead: unknown) => {
    if (!lead || typeof lead !== 'object') return false
    const row = lead as Record<string, unknown>
    return ['id', 'type', 'status', 'createdAt'].every(key => typeof row[key] === 'string') &&
      (row.city === null || typeof row.city === 'string') && (row.state === null || typeof row.state === 'string')
  })
}
