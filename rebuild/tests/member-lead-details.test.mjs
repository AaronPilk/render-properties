import test from 'node:test'
import assert from 'node:assert/strict'
import { loadLeadContact, loadLeadDetails } from '../src/member-leads/data.ts'
function client(result) {
 const calls=[]
 return { calls, value:{ from(table) { calls.push(['from',table]); return { select(fields) { calls.push(['select',fields]); return { eq(field,id) { calls.push(['eq',field,id]); return { maybeSingle:async () => result } } } } } } } }
}
const lead={id:'lead-a',lead_type:'buyer',status:'new',city:'Charlotte',state:'NC',postal_code:'28202',created_at:'2026-01-01',updated_at:'2026-01-01'}
test('detail fetch requests only existing fields for the selected record',async()=>{
 const fake=client({data:lead,error:null})
 assert.deepEqual(await loadLeadDetails(fake.value,'lead-a'),lead)
 assert.deepEqual(fake.calls,[['from','leads'],['select','id,lead_type,status,city,state,postal_code,created_at,updated_at'],['eq','id','lead-a']])
})
test('a missing or RLS-hidden record is unavailable',async()=>{
 const fake=client({data:null,error:null})
 assert.equal(await loadLeadDetails(fake.value,'lead-a'),null)
})
test('errors and malformed rows do not become valid details',async()=>{
 await assert.rejects(loadLeadDetails(client({data:null,error:{message:'secret'}}).value,'lead-a'),/Unable to load/)
 await assert.rejects(loadLeadDetails(client({data:{...lead,postal_code:123},error:null}).value,'lead-a'),/Unable to load/)
 await assert.rejects(loadLeadDetails(client({data:{...lead,id:'other-lead'},error:null}).value,'lead-a'),/Unable to load/)
})
test('contact reads use only the checked lead-specific RPC',async()=>{
 const calls=[]
 const row={contact_name:'Test Person',contact_email:'person@example.test',contact_phone:null,consent_version:'inquiry-contact-v1',consented_at:'2026-01-01'}
 const fake={rpc:async(name,args)=>{calls.push([name,args]);return {data:[row],error:null}}}
 assert.deepEqual(await loadLeadContact(fake,'lead-a'),row)
 assert.deepEqual(calls,[['member_lead_contact',{p_lead:'lead-a'}]])
})
test('missing contact remains unavailable and malformed or denied results fail',async()=>{
 assert.equal(await loadLeadContact({rpc:async()=>({data:[],error:null})},'lead-a'),null)
 for(const result of [{data:null,error:{message:'secret'}},{data:[{contact_name:'A'}],error:null},{data:[{},{}],error:null}]) {
  await assert.rejects(loadLeadContact({rpc:async()=>result},'lead-a'),/Unable to load/)
 }
})
