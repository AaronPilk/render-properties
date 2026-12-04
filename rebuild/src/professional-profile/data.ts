import type { SupabaseClient } from '@supabase/supabase-js'

export type ProfileFields = {
  display_name: string; first_name: string; last_name: string; bio: string
  company_name: string; city: string; state_code: string; postal_code: string
  business_website: string; license_identifier: string; business_phone: string
  specialties: string; services_description: string; service_area: string
}
export const emptyProfile: ProfileFields = { display_name:'', first_name:'', last_name:'', bio:'', company_name:'', city:'', state_code:'', postal_code:'', business_website:'', license_identifier:'', business_phone:'', specialties:'', services_description:'', service_area:'' }
const keys = Object.keys(emptyProfile) as (keyof ProfileFields)[]
const limits: Record<keyof ProfileFields,number> = { display_name:120, first_name:120, last_name:120, bio:5000, company_name:160, city:100, state_code:2, postal_code:10, business_website:2048, license_identifier:100, business_phone:25, specialties:1000, services_description:2000, service_area:500 }

// These validations improve feedback; database constraints and RLS are the
// security boundary. User-supplied license identifiers are not verified.
export function normalizeProfile(fields: ProfileFields): Record<keyof ProfileFields,string | null> {
  const values = {} as Record<keyof ProfileFields,string | null>
  for (const key of keys) {
    if (typeof fields[key] !== 'string') throw new Error('Check your profile details.')
    const value = fields[key].trim()
    if (value.length > limits[key] || (!['bio', 'specialties', 'services_description', 'service_area'].includes(key) && [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127))) throw new Error('Check your profile details.')
    values[key] = value || null
  }
  if (values.state_code && !/^[A-Z]{2}$/.test(values.state_code)) throw new Error('Enter a two-letter state abbreviation.')
  if (values.postal_code && !/^\d{5}(-\d{4})?$/.test(values.postal_code)) throw new Error('Enter a five-digit ZIP code or ZIP+4.')
  if (values.business_phone && (!/^\+?[0-9(). -]+$/.test(values.business_phone) || !/^\d{7,15}$/.test(values.business_phone.replace(/\D/g,'')))) throw new Error('Enter a valid phone number with 7 to 15 digits.')
  if (values.business_website) {
    try {
      const url = new URL(values.business_website)
      if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || /\s/.test(values.business_website)) throw new Error()
    } catch { throw new Error('Enter a complete website address beginning with https:// or http://.') }
  }
  return values
}

export async function loadProfessionalProfile(client: SupabaseClient, userId: string): Promise<ProfileFields> {
  const result = await client.from('profiles').select(keys.join(',')).eq('user_id', userId).maybeSingle()
  if (result.error) throw new Error('Unable to load your profile.')
  if (!result.data) return { ...emptyProfile }
  const row: unknown = result.data
  if (typeof row !== 'object' || row === null || Array.isArray(row)) throw new Error('Unable to load your profile.')
  const fields = { ...emptyProfile }
  for (const key of keys) {
    const value: unknown = (row as Record<string, unknown>)[key]
    if (value !== null && typeof value !== 'string') throw new Error('Unable to load your profile.')
    fields[key] = value ?? ''
  }
  return fields
}

export async function saveProfessionalProfile(client: SupabaseClient, userId: string, fields: ProfileFields): Promise<void> {
  const values = normalizeProfile(fields)
  const update = () => client.from('profiles').update(values).eq('user_id', userId).select('user_id').maybeSingle()
  const updated = await update()
  if (updated.error) throw new Error('Unable to save your profile.')
  if (updated.data) return
  const inserted = await client.from('profiles').insert({ user_id:userId, ...values }).select('user_id').maybeSingle()
  if (!inserted.error && inserted.data) return
  if (inserted.error?.code === '23505') {
    const retry = await update()
    if (!retry.error && retry.data) return
  }
  throw new Error('Unable to save your profile.')
}
