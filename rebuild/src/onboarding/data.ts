import type { SupabaseClient } from '@supabase/supabase-js'

export type ProfessionalRole = 'realtor' | 'lender' | 'vendor'
export type RequestStatus = 'pending' | 'approved' | 'denied'
export type RoleRequest = { id: string; requested_role: ProfessionalRole; status: RequestStatus; created_at: string; decided_at: string | null }
export type PendingRoleRequest = { id: string; requester_id: string; display_name: string; email: string | null; requested_role: ProfessionalRole; created_at: string }
const roles: ProfessionalRole[] = ['realtor', 'lender', 'vendor']
export const isProfessionalRole = (role: unknown): role is ProfessionalRole => typeof role === 'string' && roles.includes(role as ProfessionalRole)
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

export async function loadMyRoleRequests(client: SupabaseClient): Promise<RoleRequest[]> {
  const { data, error } = await client.rpc('my_professional_role_requests')
  if (error || !Array.isArray(data) || !data.every((row: unknown) => object(row) && typeof row.id === 'string' && isProfessionalRole(row.requested_role) && ['pending','approved','denied'].includes(String(row.status)) && typeof row.created_at === 'string' && (row.decided_at === null || typeof row.decided_at === 'string'))) throw new Error('Role requests unavailable')
  return data as RoleRequest[]
}
export async function requestProfessionalRole(client: SupabaseClient, role: ProfessionalRole): Promise<void> {
  if (!isProfessionalRole(role)) throw new Error('Invalid professional role')
  const { data, error } = await client.rpc('request_professional_role', { requested_role: role })
  if (error || typeof data !== 'string') throw new Error('Unable to request role')
}
export async function loadPendingRoleRequests(client: SupabaseClient): Promise<PendingRoleRequest[]> {
  const { data, error } = await client.rpc('pending_professional_role_requests')
  if (error || !Array.isArray(data) || !data.every((row: unknown) => object(row) && typeof row.id === 'string' && typeof row.requester_id === 'string' && typeof row.display_name === 'string' && (row.email === null || typeof row.email === 'string') && isProfessionalRole(row.requested_role) && typeof row.created_at === 'string')) throw new Error('Role review unavailable')
  return data as PendingRoleRequest[]
}
export async function reviewProfessionalRoleRequest(client: SupabaseClient, requestId: string, decision: 'approved' | 'denied'): Promise<void> {
  if (!requestId || (decision !== 'approved' && decision !== 'denied')) throw new Error('Invalid review')
  const { error } = await client.rpc('review_professional_role_request', { request_id: requestId, decision })
  if (error) throw new Error('Unable to review request')
}
