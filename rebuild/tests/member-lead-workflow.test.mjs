import test from 'node:test'
import assert from 'node:assert/strict'
import { loadLeadWorkflow, loadAssignableRealtors, loadLeadNotes, assignLeadRealtor, updateLeadStatus, addLeadNote } from '../src/member-leads/workflow-data.ts'
function fake(results) {
  const calls = []
  return { calls, client: { async rpc(name, args) { calls.push([name, args]); return results[name] ?? { data: null, error: null } } } }
}
const lead = 'synthetic-lead', realtor = 'synthetic-realtor'
test('reads only the selected lead through server authorized RPCs', async () => {
  const f = fake({
    lead_workflow_state: { data: [{ lender_id: 'lender', realtor_id: null, is_owner: true, status: 'new' }], error: null },
    assignable_realtors: { data: [{ user_id: realtor, display_name: 'Test Realtor' }], error: null },
    list_lead_notes: { data: [{ id: 'note', body: 'Remember to follow up', created_at: '2026-01-01' }], error: null },
  })
  assert.equal((await loadLeadWorkflow(f.client, lead)).is_owner, true)
  assert.equal((await loadAssignableRealtors(f.client, lead))[0].user_id, realtor)
  assert.equal((await loadLeadNotes(f.client, lead))[0].body, 'Remember to follow up')
  assert.deepEqual(f.calls, [
    ['lead_workflow_state', { p_lead_id: lead }], ['assignable_realtors', { p_lead_id: lead }], ['list_lead_notes', { p_lead_id: lead }],
  ])
})
test('unavailable or invalid workflow and notes fail closed', async () => {
  assert.equal(await loadLeadWorkflow(fake({lead_workflow_state:{data:[],error:null}}).client, lead), null)
  for (const result of [{data:null,error:{message:'private error'}},{data:[{}],error:null},{data:[{},{}],error:null}]) {
    await assert.rejects(loadLeadWorkflow(fake({lead_workflow_state:result}).client, lead), /Unable to load/)
  }
  await assert.rejects(loadAssignableRealtors(fake({assignable_realtors:{data:[{user_id:realtor}],error:null}}).client, lead), /Unable to load/)
  await assert.rejects(loadLeadNotes(fake({list_lead_notes:{data:[{body:'missing id'}],error:null}}).client, lead), /Unable to load/)
})
test('mutations send only explicit IDs and values to checked RPCs', async () => {
  const f = fake({})
  await assignLeadRealtor(f.client, lead, realtor)
  await updateLeadStatus(f.client, lead, 'in_progress')
  await addLeadNote(f.client, lead, 'Reminder')
  await assignLeadRealtor(f.client, lead, null)
  assert.deepEqual(f.calls, [
    ['assign_lead_realtor', {p_lead_id:lead,p_realtor_id:realtor}],
    ['update_lead_status', {p_lead_id:lead,p_status:'in_progress'}],
    ['add_lead_note', {p_lead_id:lead,p_body:'Reminder'}],
    ['assign_lead_realtor', {p_lead_id:lead,p_realtor_id:null}],
  ])
  await assert.rejects(updateLeadStatus(f.client, lead, 'arbitrary'), /Invalid lead status/)
  assert.equal(f.calls.length, 4)
})
test('server mutation failures are surfaced without leaking backend messages', async () => {
  const f = fake({assign_lead_realtor:{data:null,error:{message:'private'}}, update_lead_status:{data:null,error:{message:'private'}}, add_lead_note:{data:null,error:{message:'private'}}})
  await assert.rejects(assignLeadRealtor(f.client,lead,realtor), /^Error: Unable to assign/)
  await assert.rejects(updateLeadStatus(f.client,lead,'closed'), /^Error: Unable to update/)
  await assert.rejects(addLeadNote(f.client,lead,'test'), /^Error: Unable to save/)
})
