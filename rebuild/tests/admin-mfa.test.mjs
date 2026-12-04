import test from 'node:test'
import assert from 'node:assert/strict'
import { beginTotpEnrollment, listAdminFactors, verifyTotp } from '../src/admin/mfa.ts'

function makeClient({ factors = [], enrollment, listError = false, enrollError = false, verifyError = false } = {}) {
  const calls = []
  const client = { auth: { mfa: {
    async listFactors() { calls.push(['list']); return { data: { all: factors }, error: listError ? {} : null } },
    async enroll(options) { calls.push(['enroll', options]); return { data: enrollment ?? { id: 'new-factor', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'synthetic-key' } }, error: enrollError ? {} : null } },
    async challengeAndVerify(options) { calls.push(['verify', options]); return { data: {}, error: verifyError ? {} : null } },
  } } }
  return { calls, client }
}

test('lists verified and unfinished TOTP factors without discarding either', async () => {
  const { client } = makeClient({ factors: [
    { id: 'verified', status: 'verified', factor_type: 'totp', friendly_name: 'My app' },
    { id: 'pending', status: 'unverified', factor_type: 'totp' },
  ] })
  assert.deepEqual(await listAdminFactors(client), { verified: [{ id: 'verified', label: 'My app' }], pending: [{ id: 'pending', label: 'Authenticator 1' }], otherVerified: false })
})
test('a verified non-TOTP method is not misrepresented as a TOTP factor', async () => {
  const { client } = makeClient({ factors: [{ id: 'phone', status: 'verified', factor_type: 'phone' }] })
  assert.deepEqual(await listAdminFactors(client), { verified: [], pending: [], otherVerified: true })
})
test('creates an authenticator enrollment and retains the secret only as the returned value', async () => {
  const { client, calls } = makeClient()
  assert.deepEqual(await beginTotpEnrollment(client), { factorId: 'new-factor', qrCode: 'data:image/svg+xml;utf-8,<svg/>', secret: 'synthetic-key' })
  assert.deepEqual(calls, [['enroll', { factorType: 'totp' }]])
})
test('rejects non-embedded QR values and failed factor operations', async () => {
  await assert.rejects(beginTotpEnrollment(makeClient({ enrollment: { id: 'x', totp: { secret: 'x', qr_code: 'https://example.test/secret' } } }).client))
  await assert.rejects(beginTotpEnrollment(makeClient({ enrollError: true }).client))
  await assert.rejects(listAdminFactors(makeClient({ listError: true }).client))
})
test('requires six digits and completes an MFA challenge with the selected factor', async () => {
  const { client, calls } = makeClient()
  await assert.rejects(verifyTotp(client, 'factor', '12-34'))
  assert.equal(calls.length, 0)
  await verifyTotp(client, 'factor', '123456')
  assert.deepEqual(calls, [['verify', { factorId: 'factor', code: '123456' }]])
})
test('a failed verification never completes the flow', async () => {
  const { client } = makeClient({ verifyError: true })
  await assert.rejects(verifyTotp(client, 'factor', '123456'))
})
