import test from 'node:test'
import assert from 'node:assert/strict'
import { loadAllocation, allocateLead } from '../src/admin/lead-allocation/data.ts'
function fake(results) { const calls = []; return { calls, client: { async rpc(name, args) { calls.push([name, args]); return results[name] ?? { data:null,error:null } } } } }
const lead = 'test-lead', lender = 'test-lender'
test('reads allocation and audit for the selected lead', async () => {
  const f = fake({admin_lead_workflow_state:{data:[{lender_id:lender,lender_name:'Test Lender',realtor_id:null,realtor_name:null,updated_at:'2026-01-01'}],error:null},admin_lead_workflow_audit:{data:[{actor_id:'admin',action:'allocated',previous_value:null,new_value:lender,occurred_at:'2026-01-01'}],error:null}})
  const result = await loadAllocation(f.client,lead)
  assert.equal(result.allocation.lender_id,lender)
  assert.equal(result.audit.length,1)
  assert.deepEqual(f.calls, [['admin_lead_workflow_state',{p_lead_id:lead}],['admin_lead_workflow_audit',{p_lead_id:lead}]])
})
test('unallocated is distinct from an error or invalid payload', async () => {
  const audit = {data:[],error:null}
  assert.equal((await loadAllocation(fake({admin_lead_workflow_state:{data:[],error:null},admin_lead_workflow_audit:audit}).client,lead)).allocation,null)
  for (const state of [{data:null,error:{message:'sensitive'}},{data:[{}],error:null},{data:[{},{}],error:null}]) await assert.rejects(loadAllocation(fake({admin_lead_workflow_state:state,admin_lead_workflow_audit:audit}).client,lead), /Unable to load/)
  await assert.rejects(loadAllocation(fake({admin_lead_workflow_state:{data:[],error:null},admin_lead_workflow_audit:{data:[{}],error:null}}).client,lead), /Unable to load/)
})
test('allocation sends IDs only and never exposes server errors', async () => {
  const f = fake({})
  await allocateLead(f.client, lead, lender)
  assert.deepEqual(f.calls,[['admin_allocate_lead',{p_lead_id:lead,p_lender_id:lender}]])
  await assert.rejects(allocateLead(fake({admin_allocate_lead:{data:null,error:{message:'sensitive'}}}).client,lead,lender), /^Error: Unable to allocate lead/)
})
