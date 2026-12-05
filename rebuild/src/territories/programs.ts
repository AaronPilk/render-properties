import type { SupabaseClient } from '@supabase/supabase-js'

export type RoutingPolicy = { enabled: boolean; source_scope: 'render_inquiries' | 'all_unowned'; updated_at: string }
export type TerritoryPackage = { id: string; name: string; lender_name: string; postal_codes: string[]; starts_at: string; ends_at: string; active_grants: number; total_grants: number }
export type RouteResult = { status: 'ready' | 'disabled' | 'routed' | 'already_owned' | 'outside_scope' | 'missing_zip' | 'no_active_owner' | 'owner_ineligible' | 'review_required'; lender_name?: string; postal_code?: string }
const object = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const statuses = ['ready','disabled','routed','already_owned','outside_scope','missing_zip','no_active_owner','owner_ineligible','review_required']
export function parsePackageZips(value: string): string[] {
  const codes = value.trim().split(/[\s,;]+/).filter(Boolean)
  if (!codes.length || codes.length > 200 || codes.some(zip => !/^\d{5}$/.test(zip)) || new Set(codes).size !== codes.length) throw new Error('Enter 1–200 unique five-digit ZIP codes.')
  return codes.sort()
}
export async function loadTerritoryPrograms(client: SupabaseClient): Promise<{ policy: RoutingPolicy; packages: TerritoryPackage[] }> {
  const [policy, packages] = await Promise.all([client.rpc('admin_territory_routing_policy'), client.rpc('admin_territory_packages')])
  if (policy.error || !object(policy.data) || typeof policy.data.enabled !== 'boolean' || !['render_inquiries','all_unowned'].includes(String(policy.data.source_scope)) || typeof policy.data.updated_at !== 'string'
    || packages.error || !Array.isArray(packages.data) || packages.data.some(item => !object(item) || ['id','name','lender_name','starts_at','ends_at'].some(key => typeof item[key] !== 'string') || !Array.isArray(item.postal_codes) || item.postal_codes.some(zip => typeof zip !== 'string' || !/^\d{5}$/.test(zip)) || typeof item.active_grants !== 'number' || typeof item.total_grants !== 'number')) throw new Error('Unable to load territory programs.')
  return { policy: policy.data as RoutingPolicy, packages: packages.data as TerritoryPackage[] }
}
export async function saveRoutingPolicy(client: SupabaseClient, enabled: boolean, scope: RoutingPolicy['source_scope']): Promise<void> {
  if (typeof enabled !== 'boolean' || !['render_inquiries','all_unowned'].includes(scope)) throw new Error('Invalid routing policy.')
  const { error } = await client.rpc('admin_save_territory_routing_policy', { p_enabled: enabled, p_source_scope: scope })
  if (error) throw new Error('Could not save routing policy.')
}
export async function grantTerritoryPackage(client: SupabaseClient, name: string, lender: string, zips: string, start: string, end: string): Promise<void> {
  if (!name.trim() || name.trim().length > 120 || !lender || !Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)) || Date.parse(start) >= Date.parse(end)) throw new Error('Check the package name, lender and dates.')
  const { error } = await client.rpc('admin_grant_territory_package', { p_name: name.trim(), p_lender: lender, p_zips: parsePackageZips(zips), p_start: start, p_end: end })
  if (error) throw new Error('Package could not be reserved. Check that every ZIP is an existing exclusive territory and that no dates overlap.')
}
export async function revokeTerritoryPackage(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.rpc('admin_revoke_territory_package', { p_package: id })
  if (error) throw new Error('Could not revoke this package.')
}
export async function territoryRoute(client: SupabaseClient, lead: string, apply = false): Promise<RouteResult> {
  const { data, error } = await client.rpc(apply ? 'admin_route_lead_by_territory' : 'admin_preview_territory_route', { p_lead: lead })
  if (error || !object(data) || !statuses.includes(String(data.status)) || (data.lender_name !== undefined && typeof data.lender_name !== 'string') || (data.postal_code !== undefined && typeof data.postal_code !== 'string')) throw new Error('Could not check ZIP routing.')
  return data as RouteResult
}
