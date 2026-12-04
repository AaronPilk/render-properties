import test from 'node:test'
import assert from 'node:assert/strict'
import { validateLeadDraft } from '../worker/leads/validation.ts'
import { unavailableLeadIntake } from '../worker/leads/handler.ts'

test('accepts each recognized lead kind without inventing required business fields', () => {
  for (const kind of ['buyer', 'seller', 'refinance']) assert.deepEqual(validateLeadDraft({ kind }), { ok: true, value: { kind } })
})
test('normalizes valid limited contact and location fields', () => {
  const result = validateLeadDraft({ kind: 'buyer', contact: { name: ' Jane Doe ', email: ' jane@example.test ', phone: '+1 (704) 555-0123' }, location: { city: ' Charlotte ', state: 'NC', postalCode: '28202' } })
  assert.equal(result.ok, true)
  assert.equal(result.value.contact.email, 'jane@example.test')
  assert.equal(result.value.location.city, 'Charlotte')
})
test('rejects unexpected and financial fields instead of collecting them', () => {
  for (const input of [{ kind: 'refinance', income: 90000 }, { kind: 'buyer', contact: { email: 'x@example.test', ssn: '123' } }, { kind: 'seller', location: { address: 'sample' } }]) {
    assert.equal(validateLeadDraft(input).ok, false)
  }
})
test('rejects malformed and excessive input without echoing user data', () => {
  const value = 'secret-sample-value'
  for (const input of [null, [], { kind: 'unknown' }, { kind: 'buyer', contact: [] }, { kind: 'buyer', contact: { name: value.repeat(20) } }, { kind: 'seller', contact: { email: 'invalid' } }, { kind: 'refinance', contact: { phone: '123' } }, { kind: 'buyer', location: { city: 'hello\nworld' } }]) {
    const result = validateLeadDraft(input)
    assert.equal(result.ok, false)
    assert.equal(JSON.stringify(result).includes(value), false)
  }
})
test('disabled endpoint never reads request body and returns unavailable', async () => {
  const body = new ReadableStream({ pull() { throw new Error('body must not be consumed') } })
  const request = new Request('https://example.test/api/leads', { method: 'POST', body, duplex: 'half' })
  const response = unavailableLeadIntake(request)
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { error: 'intake_unavailable' })
  assert.equal(request.bodyUsed, false)
})
test('disabled endpoint rejects methods other than POST', () => {
  const response = unavailableLeadIntake(new Request('https://example.test/api/leads'))
  assert.equal(response.status, 405)
  assert.equal(response.headers.get('allow'), 'POST')
})
