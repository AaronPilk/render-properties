import test from 'node:test'
import assert from 'node:assert/strict'
import { changeLeadAccess, loadAccessOptions, loadLeadAccess } from '../src/admin/lead-access/data.ts'

function fake({ error = false, malformed = false } = {}) {
  const calls = []
  return { calls, client: { async rpc(name, args) { calls.push([name,args]); return { data: malformed ? null : [], error: error ? { message: 'sensitive' } : null } } } }
}
test('lead and professional options use authorized RPCs rather than direct table access', async () => {
  const { client, calls } = fake()
  assert.deepEqual(await loadAccessOptions(client), { leads: [], professionals: [] })
  assert.deepEqual(calls, [['admin_access_leads', undefined], ['admin_access_professionals', undefined]])
})
test('detail and audit reads are scoped to the selected lead', async () => {
  const { client, calls } = fake()
  assert.deepEqual(await loadLeadAccess(client, 'lead-id'), { grants: [], audit: [] })
  assert.deepEqual(calls, [['admin_lead_access', { p_lead: 'lead-id' }], ['admin_lead_access_audit', { p_lead: 'lead-id' }]])
})
test('grant and revoke do not supply acting admin identity', async () => {
  const { client, calls } = fake()
  await changeLeadAccess(client, 'lead-id', 'professional-id', 'grant')
  await changeLeadAccess(client, 'lead-id', 'professional-id', 'revoke')
  assert.deepEqual(calls, [['admin_change_lead_access', { p_lead:'lead-id', p_professional:'professional-id', p_action:'grant' }], ['admin_change_lead_access', { p_lead:'lead-id', p_professional:'professional-id', p_action:'revoke' }]])
})
test('unavailable and malformed responses fail without surfacing provider details', async () => {
  const denied = fake({ error:true }).client
  await assert.rejects(loadAccessOptions(denied), /Unable to load/)
  await assert.rejects(loadLeadAccess(denied, 'lead-id'), /Unable to load/)
  await assert.rejects(changeLeadAccess(denied, 'lead-id', 'user-id', 'grant'), /Unable to change/)
  const malformed = fake({ malformed:true }).client
  await assert.rejects(loadAccessOptions(malformed))
  await assert.rejects(loadLeadAccess(malformed,'lead-id'))
})
