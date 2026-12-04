import type { SupabaseClient } from '@supabase/supabase-js'

export type ProfessionalRole = 'realtor' | 'lender' | 'vendor'
export type VendorCategory = { slug: string; name: string }
export type DirectoryProfile = {
  user_id: string; display_name: string; roles: ProfessionalRole[]
  company_name: string | null; city: string | null; state_code: string | null; postal_code: string | null
  bio: string | null; specialties: string | null; services_description: string | null; service_area: string | null
  business_website: string | null; license_identifier: string | null; business_phone: string | null
  vendor_category_slugs: string[]; vendor_category_names: string[]
  connection_id: string | null; connection_status: 'pending' | 'accepted' | null
  connection_direction: 'sent' | 'received' | null; can_request: boolean; distance_miles: number | null
}
export type DirectoryFilters = { query?: string; role?: ProfessionalRole | ''; city?: string; state?: string; postalCode?: string; vendorCategory?: string; page?: number; pageSize?: number; radiusMiles?: number }
export type DirectoryResults = { items: DirectoryProfile[]; total: number; page: number; pageSize: number }
export type DirectorySettings = { directory_published: boolean; directory_contact_visible: boolean; vendor_category_slugs: string[] }

const roles: string[] = ['realtor', 'lender', 'vendor']
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const nullableFields = ['company_name','city','state_code','postal_code','bio','specialties','services_description','service_area','business_website','license_identifier','business_phone','connection_id'] as const
function record(value: unknown): value is Record<string, unknown> { return !!value && typeof value === 'object' && !Array.isArray(value) }
function stringArray(value: unknown): value is string[] { return Array.isArray(value) && value.every(item => typeof item === 'string') }
function parseProfile(value: unknown): DirectoryProfile {
  if (!record(value) || typeof value.user_id !== 'string' || !uuid.test(value.user_id) || typeof value.display_name !== 'string'
    || !stringArray(value.roles) || value.roles.length === 0 || value.roles.some(role => !roles.includes(role))
    || nullableFields.some(field => value[field] !== null && typeof value[field] !== 'string')
    || !stringArray(value.vendor_category_slugs) || !stringArray(value.vendor_category_names)
    || value.vendor_category_slugs.length !== value.vendor_category_names.length
    || ![null, 'pending', 'accepted'].includes(value.connection_status as string | null)
    || ![null, 'sent', 'received'].includes(value.connection_direction as string | null)
    || typeof value.can_request !== 'boolean'
    || (value.distance_miles != null && (typeof value.distance_miles !== 'number' || !Number.isFinite(value.distance_miles) || value.distance_miles < 0))) throw new Error('Unable to load professional details.')
  return { ...value, distance_miles: value.distance_miles ?? null } as DirectoryProfile
}

export async function searchDirectory(client: SupabaseClient, filters: DirectoryFilters = {}): Promise<DirectoryResults> {
  const page = filters.page ?? 1, pageSize = filters.pageSize ?? 12
  if (!Number.isInteger(page) || page < 1 || page > 10000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) throw new Error('Choose a valid results page.')
  if (filters.radiusMiles !== undefined && (!Number.isInteger(filters.radiusMiles) || filters.radiusMiles < 10 || filters.radiusMiles > 500 || !/^\d{5}(-\d{4})?$/.test((filters.postalCode ?? '').trim()))) throw new Error('Enter a ZIP code and a distance from 10 to 500 miles.')
  const { data, error } = await client.rpc('search_professionals', {
    p_query: (filters.query ?? '').trim(), p_role: filters.role ?? '', p_city: (filters.city ?? '').trim(),
    p_state: (filters.state ?? '').trim().toUpperCase(), p_postal_code: (filters.postalCode ?? '').trim(),
    p_vendor_category: filters.vendorCategory ?? '', p_page: page, p_page_size: pageSize, p_radius_miles: filters.radiusMiles ?? null,
  })
  if (error?.code === '22023' && error.message === 'Directory center ZIP not found') throw new Error('We could not find that ZIP code. Try another ZIP or remove the distance filter.')
  if (error || !record(data) || !Array.isArray(data.items) || !Number.isInteger(data.total) || (data.total as number) < 0
    || data.page !== page || data.pageSize !== pageSize || data.items.length > pageSize) throw new Error('Unable to search the directory. Check your filters and try again.')
  return { items: data.items.map(parseProfile), total: data.total as number, page, pageSize }
}

export async function loadDirectoryProfile(client: SupabaseClient, profileId: string): Promise<DirectoryProfile | null> {
  if (!uuid.test(profileId)) return null
  const { data, error } = await client.rpc('professional_profile', { p_user_id: profileId })
  if (error) throw new Error('Unable to load this professional profile.')
  return data === null ? null : parseProfile(data)
}

export async function loadVendorCategories(client: SupabaseClient): Promise<VendorCategory[]> {
  const { data, error } = await client.from('vendor_categories').select('slug,name').eq('active', true).order('name')
  if (error || !Array.isArray(data) || data.some(item => !record(item) || typeof item.slug !== 'string' || typeof item.name !== 'string')) throw new Error('Unable to load vendor categories.')
  return data as VendorCategory[]
}

export async function loadDirectorySettings(client: SupabaseClient, userId: string): Promise<DirectorySettings> {
  const [profile, categories] = await Promise.all([
    client.from('profiles').select('directory_published,directory_contact_visible').eq('user_id', userId).maybeSingle(),
    client.from('profile_vendor_categories').select('category_slug').eq('user_id', userId),
  ])
  if (profile.error || categories.error || (profile.data !== null && (!record(profile.data) || typeof profile.data.directory_published !== 'boolean' || typeof profile.data.directory_contact_visible !== 'boolean'))
    || !Array.isArray(categories.data) || categories.data.some(item => !record(item) || typeof item.category_slug !== 'string')) throw new Error('Unable to load your directory settings.')
  return { directory_published: profile.data?.directory_published === true, directory_contact_visible: profile.data?.directory_contact_visible === true,
    vendor_category_slugs: categories.data.map(item => item.category_slug as string) }
}

export async function saveDirectorySettings(client: SupabaseClient, _userId: string, settings: DirectorySettings): Promise<void> {
  if (typeof settings.directory_published !== 'boolean' || typeof settings.directory_contact_visible !== 'boolean'
    || !stringArray(settings.vendor_category_slugs) || settings.vendor_category_slugs.length > 20) throw new Error('Check your directory settings.')
  // Identity comes only from auth.uid(); callers cannot nominate another owner.
  const { error } = await client.rpc('save_directory_settings', {
    p_published: settings.directory_published, p_contact_visible: settings.directory_contact_visible,
    p_category_slugs: [...new Set(settings.vendor_category_slugs)],
  })
  if (error) throw new Error('Unable to save your directory settings.')
}
