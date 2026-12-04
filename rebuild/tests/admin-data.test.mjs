import test from 'node:test'
import assert from 'node:assert/strict'
import { loadAdminDashboard } from '../src/admin/data.ts'

function clientFor({ role = true, roleError = false, level = 'aal2', mfaError = false, rpcError = false, result = { profiles: 2, leads: 1, matches: 0, recentLeads: [{ id: 'sample', type: 'buyer', status: 'new', city: null, state: null, createdAt: '2026-01-01' }] } } = {}) {
  const calls = []
  const chain = { select(value) { calls.push(['select', value]); return chain }, eq(field, value) { calls.push(['eq', field, value]); return chain }, async maybeSingle() { return { data: role ? { role: 'admin' } : null, error: roleError ? {} : null } } }
  return { calls, client: { from(name) { calls.push(['from', name]); return chain }, auth: { mfa: { async getAuthenticatorAssuranceLevel() { calls.push(['assurance']); return { data: { currentLevel: level }, error: mfaError ? {} : null } } } }, async rpc(name) { calls.push(['rpc', name]); return { data: result, error: rpcError ? {} : null } } } }
}

test('non-admin never requests administrative aggregates', async () => {
  const { client, calls } = clientFor({ role: false })
  assert.deepEqual(await loadAdminDashboard(client, 'user-a'), { status: 'forbidden' })
  assert.equal(calls.some(call => call[0] === 'rpc'), false)
})
test('admin without MFA is offered the MFA-required state without requesting data', async () => {
  const { client, calls } = clientFor({ level: 'aal1' })
  assert.deepEqual(await loadAdminDashboard(client, 'user-a'), { status: 'mfa-required' })
  assert.equal(calls.some(call => call[0] === 'rpc'), false)
})
test('MFA-assured admin receives database-calculated totals', async () => {
  const { client, calls } = clientFor()
  const result = await loadAdminDashboard(client, 'user-a')
  assert.equal(result.status, 'ready')
  assert.equal(result.data.leads, 1)
  assert.ok(calls.some(call => call[0] === 'rpc' && call[1] === 'admin_dashboard'))
})
test('missing, malformed or denied server responses never display dashboard data', async () => {
  for (const options of [{ roleError: true }, { mfaError: true }, { rpcError: true }, { result: { profiles: 2, leads: -1, matches: 0, recentLeads: [] } }, { result: null }]) {
    const { client } = clientFor(options)
    await assert.rejects(loadAdminDashboard(client, 'user-a'))
  }
})
