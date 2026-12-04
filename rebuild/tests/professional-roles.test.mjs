import test from 'node:test'
import assert from 'node:assert/strict'
import { isProfessionalRole, loadMyRoleRequests, requestProfessionalRole, loadPendingRoleRequests, reviewProfessionalRoleRequest } from '../src/onboarding/data.ts'

const id = '70000000-0000-4000-8000-000000000001'
function mock(responses) { const calls=[]; return { calls, client: { rpc: async (name, args) => { calls.push({ name, args }); return responses[name] ?? { data: null, error: null } } } } }

test('only professional roles can be requested through the client helper', async () => {
  const { client, calls } = mock({ request_professional_role: { data: id, error: null } })
  assert.equal(isProfessionalRole('admin'), false)
  await assert.rejects(requestProfessionalRole(client, 'admin'))
  assert.equal(calls.length, 0)
  await requestProfessionalRole(client, 'realtor')
  assert.deepEqual(calls[0], { name: 'request_professional_role', args: { requested_role: 'realtor' } })
})
test('member history validates result shape and limits status values', async () => {
  const valid = { id, requested_role: 'lender', status: 'pending', created_at: '2026-01-01', decided_at: null }
  assert.equal((await loadMyRoleRequests(mock({ my_professional_role_requests: { data: [valid], error: null } }).client)).length, 1)
  await assert.rejects(loadMyRoleRequests(mock({ my_professional_role_requests: { data: [{ ...valid, requested_role: 'admin' }], error: null } }).client))
  await assert.rejects(loadMyRoleRequests(mock({ my_professional_role_requests: { data: [{ ...valid, status: 'paid' }], error: null } }).client))
})
test('admin review uses the checked server RPC and does not call role table writes', async () => {
  const { client, calls } = mock({ pending_professional_role_requests: { data: [{ id, requester_id: id, display_name: 'Synthetic member', email: 'member@example.test', requested_role: 'vendor', created_at: '2026-01-01' }], error: null } })
  const pending = await loadPendingRoleRequests(client)
  assert.equal(pending.length, 1)
  assert.equal(pending[0].email, 'member@example.test')
  await reviewProfessionalRoleRequest(client, id, 'denied')
  assert.deepEqual(calls.map(call => call.name), ['pending_professional_role_requests', 'review_professional_role_request'])
  await assert.rejects(reviewProfessionalRoleRequest(client, id, 'admin'))
})
test('denied or malformed server responses never become successful admin results', async () => {
  await assert.rejects(loadPendingRoleRequests(mock({ pending_professional_role_requests: { data: null, error: { message: 'private' } } }).client), /Role review unavailable/)
  await assert.rejects(loadPendingRoleRequests(mock({ pending_professional_role_requests: { data: [{ id }], error: null } }).client))
  await assert.rejects(reviewProfessionalRoleRequest(mock({ review_professional_role_request: { error: { message: 'private' } } }).client, id, 'approved'), /Unable to review request/)
})

test('admin queue accepts absent email but rejects a malformed identity', async () => {
  const applicant = { id, requester_id: id, display_name: 'Member', email: null, requested_role: 'realtor', created_at: '2026-01-01' }
  assert.equal((await loadPendingRoleRequests(mock({ pending_professional_role_requests: { data: [applicant], error: null } }).client))[0].email, null)
  await assert.rejects(loadPendingRoleRequests(mock({ pending_professional_role_requests: { data: [{ ...applicant, email: 42 }], error: null } }).client))
})
