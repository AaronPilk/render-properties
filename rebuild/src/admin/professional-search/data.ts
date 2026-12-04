import type { SupabaseClient } from '@supabase/supabase-js'
import type { Professional } from '../lead-access/data'
export type ProfessionalRole = 'lender' | 'realtor'

export function normalizeProfessionalQuery(value: string): string | null {
  const term=value.trim()
  return Array.from(term).length >= 2 && Array.from(term).length <= 100 && !Array.from(term).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ? term : null
}
export async function searchProfessionals(client: SupabaseClient, query: string, role?: ProfessionalRole): Promise<Professional[]> {
  const term=normalizeProfessionalQuery(query)
  if (!term || (role !== undefined && role !== 'lender' && role !== 'realtor')) throw new Error('Enter at least two characters.')
  const {data,error}=await client.rpc('admin_search_professionals',{p_query:term,p_role:role ?? null})
  if (error || !Array.isArray(data) || data.length > 50 || !data.every(item =>
    item && typeof item === 'object' && typeof item.user_id === 'string' &&
    typeof item.display_name === 'string' && (item.email === null || typeof item.email === 'string') &&
    Array.isArray(item.roles) && item.roles.length > 0 && item.roles.every((r: unknown) => r === 'lender' || r === 'realtor') &&
    (!role || item.roles.includes(role)))) throw new Error('Unable to search professionals.')
  return data as Professional[]
}
