import type { SupabaseClient } from '@supabase/supabase-js'
export type Inquiry = { id: string; kind: 'buyer' | 'seller' | 'refinance'; contact_name: string; contact_email: string; contact_phone: string | null; city: string | null; state: string | null; postal_code: string | null; consent_version: string; consented_at: string; created_at: string; lead_id: string | null }
const obj = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const nullable = (value: unknown) => value === null || typeof value === 'string'
function isInquiry(value: unknown): value is Inquiry {
  return obj(value) && typeof value.id === 'string' && ['buyer','seller','refinance'].includes(String(value.kind)) &&
    typeof value.contact_name === 'string' && typeof value.contact_email === 'string' && nullable(value.contact_phone) &&
    nullable(value.city) && nullable(value.state) && nullable(value.postal_code) && typeof value.consent_version === 'string' &&
    typeof value.consented_at === 'string' && typeof value.created_at === 'string' && nullable(value.lead_id)
}
export async function loadInquiries(client: SupabaseClient): Promise<Inquiry[]> {
  const { data, error } = await client.rpc('admin_inquiry_inbox')
  if (error || !Array.isArray(data) || !data.every(isInquiry)) throw new Error('Inquiry inbox unavailable')
  return data
}
export async function convertInquiry(client: SupabaseClient, inquiryId: string): Promise<string> {
  const { data, error } = await client.rpc('admin_convert_inquiry', { p_inquiry: inquiryId })
  if (error || typeof data !== 'string') throw new Error('Unable to confirm conversion')
  return data
}
