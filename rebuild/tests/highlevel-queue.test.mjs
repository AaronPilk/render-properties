import test from 'node:test'
import assert from 'node:assert/strict'
import { loadProvisioningQueue, requestProvisioning } from '../src/provisioning/data.ts'
const id = '92000000-0000-4000-8000-000000000001'
function fake(responses) { const calls=[]; return { calls, client: { rpc: async (name,args) => { calls.push({ name,args }); return responses[name] } } } }
test('a valid manual request calls the admin database RPC, never the provider', async () => {
  const {client,calls}=fake({ request_highlevel_provisioning: { data:id, error:null } })
  await requestProvisioning(client,id)
  assert.deepEqual(calls,[{name:'request_highlevel_provisioning',args:{target:id}}])
})
test('bad targets do not call the server', async () => {
  const {client,calls}=fake({})
  await assert.rejects(requestProvisioning(client,'admin'))
  assert.equal(calls.length,0)
})
test('queue validates states, null email, and fails closed on malformed results', async () => {
  const item={id,target_user_id:id,display_name:'Synthetic member',email:null,state:'reconciliation_required',provider_location_id:null,created_at:'2026-01-01'}
  assert.equal((await loadProvisioningQueue(fake({highlevel_provisioning_queue:{data:[item],error:null}}).client))[0].state,'reconciliation_required')
  await assert.rejects(loadProvisioningQueue(fake({highlevel_provisioning_queue:{data:[{...item,state:'automatically_retried'}],error:null}}).client))
  await assert.rejects(loadProvisioningQueue(fake({highlevel_provisioning_queue:{data:null,error:{message:'private'}}}).client),/Provisioning queue unavailable/)
})
