import type { Professional } from '../lead-access/data'
import type { ProfessionalRole } from './data'

export type SearchResults = { key:string; status:'loading'|'error'|'ready'; items:Professional[] }
export function currentResults(results: SearchResults | null, key: string): SearchResults | null {
  return results?.key === key ? results : null
}
export function selectableProfessionals(found: Professional[], fallback: Professional[], selected: Professional | null, value: string, role?: ProfessionalRole, excludedIds: string[] = []): Professional[] {
  const available=found.filter(item => (!role || item.roles.includes(role)) && !excludedIds.includes(item.user_id))
  const retained=selected?.user_id===value ? selected : fallback.find(item=>item.user_id===value)
  return retained && value && !available.some(item=>item.user_id===value) ? [retained,...available] : available
}
