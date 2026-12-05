import { buildPushPayload } from '@block65/webcrypto-web-push'
import { boundedJson } from '../billing/net.ts'
import { supabaseServiceHeaders } from '../supabase-headers.ts'

export type PushEnvironment = { PUSH_ENABLED?: string; SUPABASE_URL?: string; SUPABASE_SERVICE_SECRET?: string; VAPID_PUBLIC_KEY?: string; VAPID_PRIVATE_KEY?: string; VAPID_SUBJECT?: string }
type Claim = { delivery_id: string; claim_id: string; endpoint: string; p256dh: string; auth_secret: string }
const id = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function allowedEndpoint(raw: string): boolean {
  if (raw.length > 2048 || !/^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\/[A-Za-z0-9_./~%:-]+$/.test(raw)) return false
  try { const url = new URL(raw); return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.search && !url.hash } catch { return false }
}
function validClaim(x: unknown): x is Claim {
  if (!x || typeof x !== 'object') return false
  const c = x as Record<string, unknown>
  return typeof c.delivery_id === 'string' && id.test(c.delivery_id) && typeof c.claim_id === 'string' && id.test(c.claim_id)
    && typeof c.endpoint === 'string' && allowedEndpoint(c.endpoint) && typeof c.p256dh === 'string' && /^[A-Za-z0-9_-]{87}$/.test(c.p256dh)
    && typeof c.auth_secret === 'string' && /^[A-Za-z0-9_-]{22}$/.test(c.auth_secret)
}
/** Cron only. The push service accepting a request does not mean a user saw it. */
export async function dispatchPush(env: PushEnvironment, fetcher: typeof fetch = fetch): Promise<{ accepted: number; deferred: number; failed: number }> {
  const counts = { accepted: 0, deferred: 0, failed: 0 }
  if (!pushConfig(env).enabled || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_SECRET || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) return counts
  const base = new URL(env.SUPABASE_URL)
  if (base.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(base.hostname) || base.port || base.pathname !== '/' || base.username || base.password || base.search || base.hash) throw new Error('Invalid push storage configuration')
  const serviceHeaders = supabaseServiceHeaders(env.SUPABASE_SERVICE_SECRET)
  async function rpc(name: string, body: object): Promise<unknown> {
    const response = await fetcher(new URL(`/rest/v1/rpc/${name}`, base), { method: 'POST', headers: { ...serviceHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000), redirect: 'error' })
    if (!response.ok) throw new Error('Push storage unavailable')
    return boundedJson(response, 65536)
  }
  const claims = await rpc('claim_push_deliveries', {})
  if (!Array.isArray(claims) || claims.length > 20 || claims.some(claim => !validClaim(claim))) throw new Error('Invalid push claim')
  // Four concurrent sends stay below Workers' six simultaneous connections.
  // One claim + at most 20 sends and 20 acknowledgments = 41 subrequests.
  const queue = claims as Claim[]
  let next = 0
  async function processQueue(): Promise<void> {
    while (next < queue.length) {
      const claim = queue[next++]
      let result: 'accepted' | 'expired' | 'retry' | 'failed' = 'retry'
      try {
        const payload = await buildPushPayload({ data: 'update', options: { ttl: 300, urgency: 'normal', topic: 'render-update' } }, { endpoint: claim.endpoint, expirationTime: null, keys: { p256dh: claim.p256dh, auth: claim.auth_secret } }, { subject: env.VAPID_SUBJECT, publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY })
        const response = await fetcher(claim.endpoint, { ...payload, redirect: 'error', signal: AbortSignal.timeout(8000) })
        result = response.ok ? 'accepted' : response.status === 404 || response.status === 410 ? 'expired' : response.status === 429 || response.status >= 500 ? 'retry' : 'failed'
        if (response.body) await response.body.cancel().catch(() => undefined)
      } catch { result = 'retry' }
      try {
        await rpc('finish_push_delivery', { p_delivery: claim.delivery_id, p_claim: claim.claim_id, p_result: result })
        if (result === 'accepted') counts.accepted++
        else if (result === 'retry') counts.deferred++
        else counts.failed++
      } catch { counts.deferred++ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, () => processQueue()))
  return counts
}

/** Public configuration contains only the public VAPID key; absent/incomplete setup fails closed. */
export function pushConfig(env: PushEnvironment): { enabled: boolean; publicKey?: string } {
  if (env.PUSH_ENABLED !== 'true' || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_SECRET || !env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) return { enabled: false }
  if (!/^[A-Za-z0-9_-]{87}$/.test(env.VAPID_PUBLIC_KEY) || !/^[A-Za-z0-9_-]{43}$/.test(env.VAPID_PRIVATE_KEY)) return { enabled: false }
  try {
    const url = new URL(env.SUPABASE_URL)
    if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) || url.port || url.pathname !== '/' || url.username || url.password || url.search || url.hash) return { enabled: false }
  } catch { return { enabled: false } }
  try { if (atob(env.VAPID_PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/') + '=').charCodeAt(0) !== 4) return { enabled: false } } catch { return { enabled: false } }
  if (!/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(env.VAPID_SUBJECT)) return { enabled: false }
  return { enabled: true, publicKey: env.VAPID_PUBLIC_KEY }
}
