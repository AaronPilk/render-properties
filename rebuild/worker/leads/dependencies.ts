import type { IntakeDependencies, IntakeRecord } from './intake.ts'
import { supabaseServiceHeaders } from '../supabase-headers.ts'

export type IntakeConfig = {
  origin: string
  supabaseUrl: string
  supabaseSecret: string
  turnstileSecret: string
  rateLimit: { limit: (options: { key: string }) => Promise<{ success: boolean }> }
}

/** Construct only on the trusted Worker. Never expose secrets or accept config from a browser. */
export function createIntakeDependencies(config: IntakeConfig, fetcher: typeof fetch = fetch): IntakeDependencies | undefined {
  let origin: URL
  let backend: URL
  try { origin = new URL(config.origin); backend = new URL(config.supabaseUrl) } catch { return undefined }
  if (origin.protocol !== 'https:' || origin.origin !== config.origin || backend.protocol !== 'https:' || !backend.hostname.endsWith('.supabase.co') || backend.pathname !== '/' || backend.search || backend.hash || backend.username || backend.password || !config.supabaseSecret || !config.turnstileSecret || !config.rateLimit?.limit) return undefined
  return {
    origin: origin.origin,
    limit: async (ip) => (await config.rateLimit.limit({ key: ip })).success === true,
    verify: async (token, ip) => {
      const result = await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: config.turnstileSecret, response: token, remoteip: ip }),
        signal: AbortSignal.timeout(5000), redirect: 'error',
      })
      if (!result.ok) return false
      const value: unknown = await result.json()
      return typeof value === 'object' && value !== null && 'success' in value && value.success === true && 'action' in value && value.action === 'submit_inquiry' && 'hostname' in value && value.hostname === origin.hostname
    },
    save: async (entry: IntakeRecord) => {
      const result = await fetcher(new URL('/rest/v1/rpc/submit_consumer_inquiry', backend), {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...supabaseServiceHeaders(config.supabaseSecret) },
        body: JSON.stringify({ p_id: entry.id, p_kind: entry.kind, p_name: entry.contact.name, p_email: entry.contact.email, p_phone: entry.contact.phone ?? null, p_city: entry.location?.city ?? null, p_state: entry.location?.state ?? null, p_postal_code: entry.location?.postalCode ?? null, p_consent_version: entry.consentVersion }),
        signal: AbortSignal.timeout(5000), redirect: 'error',
      })
      if (!result.ok) throw new Error('intake_storage_failed')
    },
  }
}
