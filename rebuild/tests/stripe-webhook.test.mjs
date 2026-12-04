import test from 'node:test'
import assert from 'node:assert/strict'
import { stripeWebhook } from '../worker/billing/stripe-webhook.ts'

const secret = 'whsec_synthetic_example'
const now = 1730000000
const event = { id: 'evt_synthetic', object: 'event', type: 'customer.subscription.updated', livemode: false, created: now - 10, data: { object: { object: 'subscription', id: 'sub_synthetic', customer: 'cus_synthetic', livemode: false } } }
async function sign(body, timestamp = now, key = secret) {
  const cryptoKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const bytes = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(`${timestamp}.${body}`))
  return `t=${timestamp},v1=${Buffer.from(bytes).toString('hex')}`
}
async function req(value = event, overrides = {}) {
  const body = typeof value === 'string' ? value : JSON.stringify(value)
  return new Request('https://example.test/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': await sign(body), ...overrides }, body })
}
const deps = (record = async () => {}) => ({ signingSecrets: [secret], livemode: false, record, nowSeconds: () => now })
test('verifies exact raw bytes and forwards only minimized signed fields', async () => {
  const seen = []
  assert.equal((await stripeWebhook(await req(), deps(async item => seen.push(item)))).status, 200)
  assert.deepEqual(Object.keys(seen[0]).sort(), ['bodySha256','customerId','eventCreated','eventId','eventType','livemode','subscriptionId'].sort())
  assert.match(seen[0].bodySha256, /^[0-9a-f]{64}$/)
})
test('rejects modified bodies, stale signatures, wrong mode, cross-account and malformed JSON', async () => {
  const body = JSON.stringify(event)
  for (const request of [
    await req({ ...event, id: 'evt_changed' }, { 'stripe-signature': await sign(body) }),
    await req(event, { 'stripe-signature': await sign(body, now - 301) }),
    await req({ ...event, livemode: true }),
    await req({ ...event, account: 'acct_other' }),
    await req('{invalid'),
  ]) assert.equal((await stripeWebhook(request, deps())).status, 400)
})
test('fails closed without dependencies or when persistence fails; ignores authenticated irrelevant events', async () => {
  assert.equal((await stripeWebhook(await req())).status, 503)
  assert.equal((await stripeWebhook(await req(), deps(async () => { throw Error('database failed') }))).status, 503)
  assert.equal((await stripeWebhook(await req({ ...event, type: 'invoice.created' }), deps(async () => { throw Error('unexpected') }))).status, 200)
})
test('accepts matching rotated signatures, rejects duplicate timestamps and oversized bodies', async () => {
  const body = JSON.stringify(event), valid = await sign(body)
  const rotated = valid + ',v1=' + '0'.repeat(64)
  assert.equal((await stripeWebhook(await req(event, { 'stripe-signature': rotated }), deps())).status, 200)
  assert.equal((await stripeWebhook(await req(event, { 'stripe-signature': valid + `,t=${now}` }), deps())).status, 400)
  assert.equal((await stripeWebhook(await req('x'.repeat(128 * 1024 + 1)), deps())).status, 400)
})
