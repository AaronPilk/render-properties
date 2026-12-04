import test from 'node:test'
import assert from 'node:assert/strict'
import { validStripeLink, linkStripeSubscription } from '../src/billing/link-data.ts'
const input = {userId:'a0000000-0000-4000-8000-000000000001',customerId:'cus_Test123',subscriptionId:'sub_Test123',livemode:false}
test('valid IDs and explicit mode reach only the audited admin RPC',async()=>{
 const calls=[]
 await linkStripeSubscription({rpc:async(...args)=>{calls.push(args);return {data:'synthetic-id',error:null}}},input)
 assert.deepEqual(calls,[['admin_link_stripe_subscription',{p_user:input.userId,p_customer:input.customerId,p_subscription:input.subscriptionId,p_livemode:false}]])
})
test('malformed IDs or nonboolean mode never reach the RPC',async()=>{
 const f={rpc:async()=>{throw new Error('unexpected call')}}
 for(const bad of [{...input,userId:'bad'},{...input,customerId:'cus_'},{...input,subscriptionId:'sub_x-y'},{...input,livemode:'live'}]) {
  assert.equal(validStripeLink(bad),false)
  await assert.rejects(linkStripeSubscription(f,bad),/Invalid billing link/)
 }
})
test('denials and malformed responses do not leak server details',async()=>{
 for(const result of [{data:null,error:{message:'sensitive'}},{data:null,error:null}]) await assert.rejects(linkStripeSubscription({rpc:async()=>result},input),/^Error: Unable to link billing record/)
})
