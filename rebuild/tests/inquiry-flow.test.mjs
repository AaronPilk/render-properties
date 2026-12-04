import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { submitInquiry } from '../worker/leads/intake.ts'
import { createIntakeDependencies } from '../worker/leads/dependencies.ts'

const id = '5fb6a631-07a4-4325-a61d-15c645528bd2'
const origin = 'https://preview.example.test'
const payload = { id, kind: 'buyer', contact: { name: 'Test Person', email: 'test@example.test' }, location: { city: 'Charlotte' }, consent: true, token: 'synthetic-token' }
const request = (body = payload, headers = {}) => new Request(`${origin}/api/inquiries`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1', ...headers }, body: JSON.stringify(body) })
const safeDeps = (save = async () => {}) => ({ origin, limit: async () => true, verify: async () => true, save })

test('synthetic inquiries persist in an isolated SQLite file and remain after reopening', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'render-inquiry-'))
  const path = join(dir, 'inquiries.sqlite')
  try {
    const db = new DatabaseSync(path)
    db.exec('create table inquiries (id text primary key, kind text not null, name text not null, email text not null, consent text not null)')
    const result = await submitInquiry(request(), safeDeps(async (entry) => db.prepare('insert into inquiries values (?, ?, ?, ?, ?)').run(entry.id, entry.kind, entry.contact.name, entry.contact.email, entry.consentVersion)))
    assert.equal(result.status, 201)
    db.close()
    const reopened = new DatabaseSync(path)
    assert.deepEqual({ ...reopened.prepare('select kind, consent from inquiries').get() }, { kind: 'buyer', consent: 'inquiry-contact-v1' })
    reopened.close()
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('missing controls, invalid origin, missing IP, or rate limit fail without storage', async () => {
  let saves = 0
  const deps = safeDeps(async () => { saves++ })
  assert.equal((await submitInquiry(request(), undefined)).status, 503)
  assert.equal((await submitInquiry(request(payload, { Origin: 'https://attacker.example' }), deps)).status, 403)
  assert.equal((await submitInquiry(request(payload, { 'CF-Connecting-IP': '' }), deps)).status, 503)
  assert.equal((await submitInquiry(request(), { ...deps, limit: async () => false })).status, 429)
  assert.equal(saves, 0)
})

test('invalid consent, financial data, missing contact and oversized bodies cannot be saved', async () => {
  let saves = 0
  const deps = safeDeps(async () => { saves++ })
  for (const value of [{ ...payload, consent: false }, { ...payload, income: 123 }, { ...payload, contact: { name: 'Test' } }, { ...payload, location: { city: 'x'.repeat(5000) } }]) assert.equal((await submitInquiry(request(value), deps)).status, 400)
  assert.equal(saves, 0)
})

test('failed verification and failed storage fail closed', async () => {
  let saves = 0
  assert.equal((await submitInquiry(request(), { ...safeDeps(async () => { saves++ }), verify: async () => false })).status, 403)
  assert.equal(saves, 0)
  assert.equal((await submitInquiry(request(), safeDeps(async () => { throw Error('secret internals') }))).status, 503)
})

test('provider adapter requires expected hostname and action and keeps service credentials server side', async () => {
  const config = { origin, supabaseUrl: 'https://project.supabase.co', supabaseSecret: 'server-secret', turnstileSecret: 'challenge-secret', rateLimit: { limit: async () => ({ success: true }) } }
  let calls = 0
  const fetcher = async (url) => {
    calls++
    if (String(url).includes('siteverify')) return Response.json({ success: true, action: 'submit_inquiry', hostname: 'attacker.example' })
    throw Error('unexpected storage call')
  }
  const deps = createIntakeDependencies(config, fetcher)
  assert.ok(deps)
  assert.equal((await submitInquiry(request(), deps)).status, 403)
  assert.equal(calls, 1)
  assert.equal(createIntakeDependencies({ ...config, supabaseUrl: 'https://evil.example' }, fetcher), undefined)
})

test('adapter sends a verified synthetic submission to the RPC without revealing credentials', async () => {
  const config = { origin, supabaseUrl: 'https://project.supabase.co', supabaseSecret: 'server-secret', turnstileSecret: 'challenge-secret', rateLimit: { limit: async () => ({ success: true }) } }
  let submitted
  const fetcher = async (url, options) => {
    if (String(url).includes('siteverify')) return Response.json({ success: true, action: 'submit_inquiry', hostname: 'preview.example.test' })
    assert.equal(new URL(url).pathname, '/rest/v1/rpc/submit_consumer_inquiry')
    submitted = JSON.parse(options.body)
    return new Response(null, { status: 204 })
  }
  const response = await submitInquiry(request(), createIntakeDependencies(config, fetcher))
  assert.equal(response.status, 201)
  assert.equal(submitted.p_kind, 'buyer')
  assert.equal(submitted.p_consent_version, 'inquiry-contact-v1')
  assert.doesNotMatch(await response.text(), /server-secret|challenge-secret|Test Person/)
})
