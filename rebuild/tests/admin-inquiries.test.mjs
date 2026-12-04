import test from 'node:test'
import assert from 'node:assert/strict'
import { loadInquiries, convertInquiry } from '../src/admin/inquiries/data.ts'
const id='95000000-0000-4000-8000-000000000001'
const example={id,kind:'buyer',contact_name:'Synthetic Person',contact_email:'person@example.test',contact_phone:null,city:'Test City',state:'NC',postal_code:null,consent_version:'inquiry-contact-v1',consented_at:'2026-01-01',created_at:'2026-01-01',lead_id:null}
function fake(responses){const calls=[];return {calls,client:{rpc:async(name,args)=>{calls.push({name,args});return responses[name]}}}}
test('inquiry details are read through the checked admin RPC',async()=>{
 const {client,calls}=fake({admin_inquiry_inbox:{data:[example],error:null}})
 assert.equal((await loadInquiries(client))[0].id,id)
 assert.deepEqual(calls,[{name:'admin_inquiry_inbox',args:undefined}])
})
test('conversion uses only the inquiry id and returns the server lead id',async()=>{
 const {client,calls}=fake({admin_convert_inquiry:{data:id,error:null}})
 assert.equal(await convertInquiry(client,id),id)
 assert.deepEqual(calls,[{name:'admin_convert_inquiry',args:{p_inquiry:id}}])
})
test('unauthorized, malformed and failed responses do not expose data',async()=>{
 await assert.rejects(loadInquiries(fake({admin_inquiry_inbox:{data:null,error:{message:'private'}}}).client),/Inquiry inbox unavailable/)
 await assert.rejects(loadInquiries(fake({admin_inquiry_inbox:{data:[{...example,kind:'admin'}],error:null}}).client))
 await assert.rejects(convertInquiry(fake({admin_convert_inquiry:{data:null,error:{message:'private'}}}).client,id),/Unable to confirm conversion/)
})
