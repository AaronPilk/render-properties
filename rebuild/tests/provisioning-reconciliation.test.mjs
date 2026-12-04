import test from 'node:test'
import assert from 'node:assert/strict'
import { markProvisioningUncertain, resolveProvisioningUncertain } from '../src/provisioning/data.ts'
const id='a0000000-0000-4000-8000-000000000001'
function client(result={data:null,error:null}) { const calls=[]; return {calls,value:{async rpc(...args){calls.push(args);return result}}} }
test('manual actions use only the audited RPCs with explicit outcomes',async()=>{
 const fake=client()
 await markProvisioningUncertain(fake.value,id)
 await resolveProvisioningUncertain(fake.value,id,'confirmed_created','location_123')
 await resolveProvisioningUncertain(fake.value,id,'confirmed_absent',null)
 assert.deepEqual(fake.calls,[['mark_highlevel_uncertain',{provisioning_id:id}],['resolve_highlevel_uncertain',{provisioning_id:id,resolution:'confirmed_created',location_id:'location_123'}],['resolve_highlevel_uncertain',{provisioning_id:id,resolution:'confirmed_absent',location_id:null}]])
})
test('invalid identities and resolutions fail without a request',async()=>{
 const fake=client()
 for(const action of [()=>markProvisioningUncertain(fake.value,'bad'),()=>resolveProvisioningUncertain(fake.value,id,'confirmed_created',null),()=>resolveProvisioningUncertain(fake.value,id,'confirmed_created','bad space'),()=>resolveProvisioningUncertain(fake.value,id,'confirmed_absent','location'),()=>resolveProvisioningUncertain(fake.value,id,'other',null)]) await assert.rejects(action(),/Invalid/)
 assert.deepEqual(fake.calls,[])
})
test('backend errors are not exposed',async()=>{
 const fake=client({data:null,error:{message:'sensitive'}})
 await assert.rejects(markProvisioningUncertain(fake.value,id),/^Error: Unable to update/)
 await assert.rejects(resolveProvisioningUncertain(fake.value,id,'confirmed_absent',null),/^Error: Unable to reconcile/)
})
