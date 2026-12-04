import test from 'node:test'
import assert from 'node:assert/strict'
import { createLocation } from '../worker/integrations/highlevel/locations.ts'

const input = { name: '  Example Office  ', companyId: 'agency123' }
const credentials = { token: 'synthetic-only-token' }

test('creates a location with agency authentication through the server adapter', async () => {
  let count = 0
  const fetcher = async (url, init) => {
    count++
    assert.equal(url, 'https://services.leadconnectorhq.com/locations/')
    assert.equal(init.method, 'POST')
    assert.equal(init.headers.Version, 'v3')
    assert.equal(init.headers.Authorization, 'Bearer synthetic-only-token')
    assert.deepEqual(JSON.parse(init.body), { name: 'Example Office', companyId: 'agency123' })
    return Response.json({ id: 'location123', companyId: 'agency123' })
  }
  assert.deepEqual(await createLocation(input, credentials, fetcher), { status: 'created', locationId: 'location123' })
  assert.equal(count, 1)
})

test('invalid input makes no provider request', async () => {
  assert.deepEqual(await createLocation({ name: '', companyId: 'agency123' }, credentials, () => { throw Error('unexpected call') }), { status: 'rejected', code: 'invalid_input' })
})

test('ambiguous failures are not retried or treated as rejection', async () => {
  for (const fetcher of [async () => { throw Error('connection lost') }, async () => new Response('', { status: 503 }), async () => new Response('', { status: 429 })]) {
    let calls = 0
    const result = await createLocation(input, credentials, async (...args) => { calls++; return fetcher(...args) })
    assert.equal(result.status, 'unknown')
    assert.equal(calls, 1)
  }
})

test('definitive rejection and inconsistent provider result are distinguished', async () => {
  assert.equal((await createLocation(input, credentials, async () => new Response('', { status: 403 }))).status, 'rejected')
  assert.equal((await createLocation(input, credentials, async () => Response.json({ id: 'location123', companyId: 'other' }))).status, 'unknown')
  assert.equal((await createLocation(input, credentials, async () => Response.json({}))).status, 'unknown')
})
