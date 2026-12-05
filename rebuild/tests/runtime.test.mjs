import test from 'node:test'
import assert from 'node:assert/strict'
import { intakeDependencies, secureResponse } from '../worker/runtime.ts'
import worker from '../worker/index.ts'
import { supabaseServiceHeaders } from '../worker/supabase-headers.ts'
import { createBillingService } from '../worker/billing/service.ts'
import { createProvisioningStore } from '../worker/integrations/highlevel/provisioning.ts'
import { createIntakeDependencies } from '../worker/leads/dependencies.ts'
import { runIntegrationJobs } from '../worker/jobs.ts'

const env = {
  APP_ORIGIN: 'https://preview.example', SUPABASE_URL: 'https://development.supabase.co',
  SUPABASE_SERVICE_SECRET: 'synthetic-server-secret', TURNSTILE_SECRET_KEY: 'synthetic-turnstile-secret',
  TURNSTILE_SITE_KEY: 'public-site-key', INQUIRY_INTAKE_ENABLED: 'true',
  INQUIRY_RATE_LIMIT: { limit: async () => ({ success: true }) },
}
test('public intake requires explicit enablement and every control', () => {
  for (const key of Object.keys(env)) {
    assert.equal(intakeDependencies({ ...env, [key]: undefined }), undefined, key)
  }
  assert.equal(intakeDependencies({ ...env, INQUIRY_INTAKE_ENABLED: 'false' }), undefined)
  assert.equal(intakeDependencies({ ...env, SUPABASE_URL: 'https://attacker.example' }), undefined)
  assert.ok(intakeDependencies(env))
})
test('intake configuration discloses only the site key', async () => {
  const response = await worker.fetch(new Request('https://preview.example/api/inquiries/config'), env)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { enabled: true, siteKey: 'public-site-key' })
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
})
test('security headers protect member HTML and only allow configured auth host', () => {
  const response = secureResponse(new Response('<html/>', { headers: { 'Content-Type': 'text/html' } }), new Request('https://preview.example/app/profile'), env.SUPABASE_URL)
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  const csp = response.headers.get('Content-Security-Policy')
  assert.match(csp, /connect-src 'self' https:\/\/development.supabase.co/)
  assert.match(csp, /frame-ancestors 'none'/)
  assert.doesNotMatch(csp, /unsafe-eval|script-src[^;]*unsafe-inline/)
})
test('local Supabase is allowed only on a local page and configured hosts are constrained', () => {
  const html = () => new Response('<html/>', { headers: { 'Content-Type': 'text/html' } })
  const policy = (origin, backend) => secureResponse(html(), new Request(`${origin}/app/`), backend).headers.get('Content-Security-Policy')
  assert.match(policy('http://localhost:5173', 'http://127.0.0.1:54321'), /connect-src[^;]*http:\/\/127\.0\.0\.1:54321/)
  assert.match(policy('http://localhost:5173', ''), /script-src[^;]*'unsafe-inline'/)
  assert.doesNotMatch(policy('https://preview.example', 'http://127.0.0.1:54321'), /http:\/\/127\.0\.0\.1:54321/)
  assert.doesNotMatch(policy('https://preview.example', 'https://example.supabase.co:8443'), /https:\/\/example\.supabase\.co:8443/)
  assert.doesNotMatch(policy('https://preview.example', 'https://x.y.supabase.co'), /https:\/\/x\.y\.supabase\.co/)
})
test('health endpoint reveals no secrets and missing integrations remain disabled', async () => {
  const response = await worker.fetch(new Request('https://preview.example/api/health'), env)
  assert.deepEqual(await response.json(), { ok: true })
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})
test('service headers distinguish opaque keys from legacy JWTs', () => {
  assert.deepEqual(supabaseServiceHeaders('sb_secret_synthetic'), { apikey: 'sb_secret_synthetic' })
  assert.deepEqual(supabaseServiceHeaders('abc.def.ghi'), { apikey: 'abc.def.ghi', Authorization: 'Bearer abc.def.ghi' })
})
test('each server adapter sends an opaque secret as apikey only', async () => {
  const calls = []
  const fetcher = async (url, options) => {
    calls.push({ url: String(url), headers: new Headers(options.headers), redirect: options.redirect })
    if (String(url).endsWith('/claim_highlevel_provisioning')) return new Response(JSON.stringify('a0000000-0000-4000-8000-000000000001'))
    if (String(url).endsWith('/submit_consumer_inquiry')) return new Response(null, { status: 200 })
    return new Response('[]', { headers: { 'Content-Type': 'application/json' } })
  }
  const secret = 'sb_secret_synthetic'
  const billing = createBillingService({ supabaseUrl: env.SUPABASE_URL, serviceKey: secret, webhookSecret: 'whsec_synthetic', stripeKey: 'rk_test_synthetic', mode: 'test' }, fetcher)
  await billing.pending()
  const store = createProvisioningStore({ supabaseUrl: env.SUPABASE_URL, serviceSecret: secret }, fetcher)
  await store.claim('a0000000-0000-4000-8000-000000000002')
  const intake = createIntakeDependencies({ origin: env.APP_ORIGIN, supabaseUrl: env.SUPABASE_URL, supabaseSecret: secret, turnstileSecret: 'synthetic', rateLimit: env.INQUIRY_RATE_LIMIT }, fetcher)
  await intake.save({ id:'test', kind:'buyer', contact:{name:'Test',email:'test@example.test'}, consentVersion:'test' })
  await runIntegrationJobs({ SUPABASE_URL: env.SUPABASE_URL, SUPABASE_SERVICE_SECRET: secret, HIGHLEVEL_ENABLED:'true', HIGHLEVEL_API_TOKEN:'synthetic', HIGHLEVEL_COMPANY_ID:'synthetic' }, fetcher)
  assert.equal(calls.length, 4)
  for (const call of calls) { assert.equal(call.headers.get('apikey'), secret); assert.equal(call.headers.has('authorization'), false); assert.equal(call.redirect, 'error') }
})


test('location permission is restricted to the member app and push configuration is public-only', async () => {
  for (const path of ['/app', '/app/', '/app/directory']) {
    const response = secureResponse(new Response(''), new Request(`https://preview.example${path}`), env.SUPABASE_URL)
    assert.equal(response.headers.get('Permissions-Policy'), 'camera=(), microphone=(), geolocation=(self)')
  }
  for (const path of ['/', '/app-other', '/api/push/config']) {
    const response = secureResponse(new Response(''), new Request(`https://preview.example${path}`), env.SUPABASE_URL)
    assert.equal(response.headers.get('Permissions-Policy'), 'camera=(), microphone=(), geolocation=()')
  }
  const disabled = await worker.fetch(new Request('https://preview.example/api/push/config'), env)
  assert.deepEqual(await disabled.json(), { enabled: false })
  assert.equal(disabled.headers.get('Cache-Control'), 'no-store')
  const response = await worker.fetch(new Request('https://preview.example/api/push/config'), { ...env, PUSH_ENABLED: 'true', VAPID_PUBLIC_KEY: 'B' + 'A'.repeat(86), VAPID_PRIVATE_KEY: 'a'.repeat(43), VAPID_SUBJECT: 'https://preview.example' })
  assert.deepEqual(await response.json(), { enabled: true, publicKey: 'B' + 'A'.repeat(86) })
  const rejected = await worker.fetch(new Request('https://preview.example/api/push/config', { method: 'POST' }), env)
  assert.equal(rejected.status, 405)
})
