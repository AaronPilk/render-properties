import { validateLeadDraft } from './validation.ts'
import type { LeadDraft } from './validation.ts'

export const CONSENT_VERSION = 'inquiry-contact-v1'
const MAX_BYTES = 4096
const MAX_TOKEN = 2048
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export type IntakeRecord = LeadDraft & { id: string; contact: { name: string; email: string; phone?: string }; consentVersion: typeof CONSENT_VERSION }
export type IntakeDependencies = {
  origin: string
  limit: (clientIp: string) => Promise<boolean>
  verify: (token: string, clientIp: string) => Promise<boolean>
  save: (record: IntakeRecord) => Promise<void>
}
const response = (status: number, error?: string) => new Response(JSON.stringify(error ? { error } : { ok: true }), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
})
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)

async function readBounded(request: Request): Promise<string | null> {
  if (!request.body) return null
  const declared = request.headers.get('Content-Length')
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_BYTES)) return null
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.length
      if (size > MAX_BYTES) { await reader.cancel(); return null }
      chunks.push(chunk.value)
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)
  } catch { return null } finally { reader.releaseLock() }
}

/** Dependencies must be explicitly configured by the server; missing controls fail closed. */
export async function submitInquiry(request: Request, deps?: IntakeDependencies): Promise<Response> {
  if (request.method !== 'POST') return response(405, 'method_not_allowed')
  if (!deps) return response(503, 'intake_unavailable')
  if (request.headers.get('Origin') !== deps.origin) return response(403, 'invalid_origin')
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') || '')) return response(415, 'unsupported_media_type')
  // Only use the edge-provided address. Ensure a real shared limiter is bound in production.
  const ip = request.headers.get('CF-Connecting-IP')
  if (!ip || ip.length > 64 || !/^[a-f\d:.]+$/i.test(ip)) return response(503, 'intake_unavailable')
  try { if (!await deps.limit(ip)) return response(429, 'rate_limited') } catch { return response(503, 'intake_unavailable') }
  const text = await readBounded(request)
  if (!text) return response(400, 'invalid_request')
  let payload: unknown
  try { payload = JSON.parse(text) } catch { return response(400, 'invalid_request') }
  if (!record(payload) || Object.keys(payload).some((key) => !['id', 'kind', 'contact', 'location', 'consent', 'token'].includes(key))) return response(400, 'invalid_request')
  if (typeof payload.id !== 'string' || !UUID.test(payload.id) || payload.consent !== true || typeof payload.token !== 'string' || !payload.token || payload.token.length > MAX_TOKEN) return response(400, 'invalid_request')
  const validated = validateLeadDraft({ kind: payload.kind, contact: payload.contact, location: payload.location })
  if (!validated.ok || !validated.value.contact?.name || !validated.value.contact.email) return response(400, 'invalid_request')
  try {
    if (!await deps.verify(payload.token, ip)) return response(403, 'verification_failed')
    const { name, email, phone } = validated.value.contact
    await deps.save({ ...validated.value, id: payload.id, contact: { name, email, ...(phone && { phone }) }, consentVersion: CONSENT_VERSION })
    return response(201)
  } catch { return response(503, 'intake_unavailable') }
}

/** Public configuration reveals only the site key, and only if every control is wired. */
export function inquiryConfig(deps: IntakeDependencies | undefined, siteKey: string | undefined): Response {
  if (!deps || !siteKey) return response(503, 'intake_unavailable')
  return new Response(JSON.stringify({ enabled: true, siteKey }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}
