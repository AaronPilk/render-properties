import type { SupabaseClient } from '@supabase/supabase-js'

export type Territory = { id: string; postal_code: string; name: string; exclusive: boolean }
export type TerritoryGrant = { id: string; lender_id: string; display_name: string; starts_at: string; ends_at: string; revoked_at: string | null }
export type MemberTerritory = { postal_code: string; name: string; exclusive: boolean; starts_at: string; ends_at: string }
const isObject = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x)
const isBase = (x: unknown): x is MemberTerritory => isObject(x) && typeof x.postal_code === 'string' && typeof x.name === 'string' && typeof x.exclusive === 'boolean' && typeof x.starts_at === 'string' && typeof x.ends_at === 'string'
const isTerritory = (x: unknown): x is Territory => isObject(x) && typeof x.id === 'string' && typeof x.postal_code === 'string' && typeof x.name === 'string' && typeof x.exclusive === 'boolean'
const isGrant = (x: unknown): x is TerritoryGrant => isObject(x) && typeof x.id === 'string' && typeof x.lender_id === 'string' && typeof x.display_name === 'string' && typeof x.starts_at === 'string' && typeof x.ends_at === 'string' && (x.revoked_at === null || typeof x.revoked_at === 'string')
export function validTerritory(postalCode: string, name: string): boolean { return /^\d{5}$/.test(postalCode) && name.trim().length > 0 && name.trim().length <= 120 }
/** Interpret the value explicitly as UTC; reject invalid or normalized calendar dates. */
export function parseUtcInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const time = new Date(`${value}:00Z`)
  if (!Number.isFinite(time.getTime()) || time.toISOString().slice(0, 16) !== value) return null
  return time.toISOString()
}
export async function loadTerritories(client: SupabaseClient, search = ''): Promise<Territory[]> {
  if (search && !/^\d{1,5}$/.test(search)) throw new Error('Invalid ZIP search.')
  const { data, error } = await client.rpc('admin_territories', { p_search: search || null })
  if (error || !Array.isArray(data) || !data.every(isTerritory)) throw new Error('Unable to load territories.')
  return data
}
export async function loadTerritoryGrants(client: SupabaseClient, territory: string): Promise<TerritoryGrant[]> {
  const { data, error } = await client.rpc('admin_territory_grants', { p_territory: territory })
  if (error || !Array.isArray(data) || !data.every(isGrant)) throw new Error('Unable to load territory grants.')
  return data
}
export async function loadMemberTerritories(client: SupabaseClient): Promise<MemberTerritory[]> {
  const { data, error } = await client.rpc('member_territories')
  if (error || !Array.isArray(data) || !data.every(isBase)) throw new Error('Unable to load territories.')
  return data
}
export async function createTerritory(client: SupabaseClient, postalCode: string, name: string, exclusive: boolean): Promise<void> {
  if (!validTerritory(postalCode, name) || typeof exclusive !== 'boolean') throw new Error('Invalid territory.')
  const { data, error } = await client.rpc('admin_create_territory', { p_postal_code: postalCode, p_name: name.trim(), p_exclusive: exclusive })
  if (error || typeof data !== 'string' || !data) throw new Error('Unable to create territory.')
}
export async function grantTerritory(client: SupabaseClient, territory: string, lender: string, start: string, end: string): Promise<void> {
  const startUtc = parseUtcInput(start), endUtc = parseUtcInput(end)
  if (!territory || !lender || !startUtc || !endUtc || startUtc >= endUtc) throw new Error('Invalid territory grant.')
  const { data, error } = await client.rpc('admin_grant_territory', { p_territory: territory, p_lender: lender, p_start: startUtc, p_end: endUtc })
  if (error || typeof data !== 'string' || !data) throw new Error('Unable to grant territory.')
}
export async function revokeTerritory(client: SupabaseClient, grant: string): Promise<void> {
  if (!grant) throw new Error('Invalid territory grant.')
  const { error } = await client.rpc('admin_revoke_territory', { p_grant: grant })
  if (error) throw new Error('Unable to revoke territory.')
}
