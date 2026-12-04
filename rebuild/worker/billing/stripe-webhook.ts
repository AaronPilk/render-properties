/** Stripe snapshot webhook verifier. No network or provider SDK is invoked here.
 * The server must inject the endpoint secret, expected Stripe mode and a
 * service-only event recorder. Never expose these values to the browser. */
export type StripeEvent = {
  eventId: string; eventType: string; subscriptionId: string; customerId: string
  livemode: boolean; eventCreated: number; bodySha256: string
}
export type StripeWebhookDependencies = {
  signingSecrets: readonly string[]
  livemode: boolean
  record: (event: StripeEvent) => Promise<void>
  nowSeconds?: () => number
}
const MAX_BODY = 128 * 1024
const TOLERANCE_SECONDS = 300
const identifier = /^(evt|sub|cus)_[A-Za-z0-9]{1,240}$/
const supported = new Set(['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'])
const object = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
const response = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } })
const hex = (bytes: Uint8Array) => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')

async function readRaw(req: Request): Promise<Uint8Array | null> {
  const length = req.headers.get('content-length')
  if (length && (!/^\d+$/.test(length) || Number(length) > MAX_BODY)) return null
  if (!req.body) return null
  const reader = req.body.getReader(), chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > MAX_BODY) { await reader.cancel(); return null }
      chunks.push(part.value)
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length }
    return bytes
  } catch { return null } finally { reader.releaseLock() }
}

async function authenticate(raw: Uint8Array, header: string, secrets: readonly string[], now: number): Promise<boolean> {
  if (header.length > 4096 || !Number.isSafeInteger(now)) return false
  const pairs = header.split(',').map(part => part.trim().split('='))
  const timestamps = pairs.filter(pair => pair.length === 2 && pair[0] === 't')
  const signatures = pairs.filter(pair => pair.length === 2 && pair[0] === 'v1').map(pair => pair[1])
  if (timestamps.length !== 1 || !/^\d{1,12}$/.test(timestamps[0][1]) || signatures.length < 1 || signatures.length > 8) return false
  const timestamp = Number(timestamps[0][1])
  if (Math.abs(now - timestamp) > TOLERANCE_SECONDS) return false
  const prefix = new TextEncoder().encode(`${timestamps[0][1]}.`)
  const signed = new Uint8Array(prefix.length + raw.length); signed.set(prefix); signed.set(raw, prefix.length)
  for (const secret of secrets) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    for (const signature of signatures) {
      if (!/^[a-f0-9]{64}$/i.test(signature)) continue
      const bytes = new Uint8Array(signature.match(/../g)!.map(pair => parseInt(pair, 16)))
      if (await crypto.subtle.verify('HMAC', key, bytes, signed)) return true
    }
  }
  return false
}

export async function stripeWebhook(request: Request, deps?: StripeWebhookDependencies): Promise<Response> {
  if (request.method !== 'POST') return response(405)
  if (!deps || typeof deps.livemode !== 'boolean' || !Array.isArray(deps.signingSecrets) || deps.signingSecrets.length < 1 || deps.signingSecrets.length > 2 || deps.signingSecrets.some(secret => !secret || secret.length > 512)) return response(503)
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return response(415)
  const raw = await readRaw(request), signature = request.headers.get('stripe-signature')
  if (!raw || !signature) return response(400)
  try {
    if (!await authenticate(raw, signature, deps.signingSecrets, deps.nowSeconds?.() ?? Math.floor(Date.now() / 1000))) return response(400)
    let parsed: unknown
    try { parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(raw)) } catch { return response(400) }
    if (!object(parsed) || parsed.object !== 'event' || typeof parsed.id !== 'string' || !identifier.test(parsed.id) || !parsed.id.startsWith('evt_') || typeof parsed.type !== 'string' || typeof parsed.livemode !== 'boolean' || parsed.livemode !== deps.livemode || !Number.isSafeInteger(parsed.created) || (parsed.created as number) < 0 || parsed.account != null || parsed.context != null) return response(400)
    if (!supported.has(parsed.type)) return response(200)
    const data = parsed.data
    if (!object(data) || !object(data.object) || data.object.object !== 'subscription' || typeof data.object.id !== 'string' || !identifier.test(data.object.id) || !data.object.id.startsWith('sub_') || typeof data.object.customer !== 'string' || !identifier.test(data.object.customer) || !data.object.customer.startsWith('cus_') || data.object.livemode !== parsed.livemode) return response(400)
    await deps.record({ eventId: parsed.id, eventType: parsed.type, subscriptionId: data.object.id, customerId: data.object.customer, livemode: parsed.livemode, eventCreated: parsed.created as number, bodySha256: hex(new Uint8Array(await crypto.subtle.digest('SHA-256', raw))) })
    return response(200)
  } catch { return response(503) }
}
