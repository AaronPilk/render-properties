import test from 'node:test'
import assert from 'node:assert/strict'
import { createBillingService } from '../worker/billing/service.ts'
import { reconcileBillingSubscription } from '../worker/billing/stripe-reconcile.ts'
const config = { supabaseUrl:'https://example.supabase.co', serviceKey:'synthetic-service-key', webhookSecret:'whsec_synthetic', stripeKey:'rk_test_synthetic', mode:'test' }
const id='10000000-0000-4000-8000-000000000001', claimId='10000000-0000-4000-8000-000000000002'
const json = value => new Response(JSON.stringify(value), { headers:{'content-type':'application/json'} })
test('service records a minimal verified event using server RPC and checks failures', async () => {
 const calls=[]
 const service = createBillingService(config, async (url, options) => { calls.push({url:String(url),options}); return json(true) })
 await service.webhook.record({ eventId:'evt_test',eventType:'customer.subscription.updated',subscriptionId:'sub_test',customerId:'cus_test',livemode:false,eventCreated:1,bodySha256:'a'.repeat(64) })
 assert.equal(calls[0].url, 'https://example.supabase.co/rest/v1/rpc/record_stripe_billing_event')
 assert.equal(JSON.parse(calls[0].options.body).p_event_id, 'evt_test')
 assert.equal(calls[0].options.redirect, 'error')
 await assert.rejects(createBillingService(config, async () => new Response('',{status:500})).webhook.record({}))
})
test('reconciles with claimed identity and never trusts webhook event status', async () => {
 const calls=[]
 const service=createBillingService(config, async (url, options) => {
   const path=String(url); calls.push(path)
   if (path.endsWith('pending_stripe_reconciliations')) return json([{id}])
   if (path.endsWith('claim_stripe_reconciliation')) return json([{claim_id:claimId,generation:1,stripe_subscription_id:'sub_example',stripe_customer_id:'cus_example',livemode:false}])
   if (path==='https://api.stripe.com/v1/subscriptions/sub_example') return json({object:'subscription',id:'sub_example',customer:'cus_example',livemode:false,status:'active'})
   if (path.endsWith('finish_stripe_reconciliation')) { assert.equal(JSON.parse(options.body).p_status,'active'); return json(true) }
   throw Error('unexpected')
 })
 assert.deepEqual(await service.pending(),[id])
 assert.equal(await reconcileBillingSubscription(id,service.reconciliation),'updated')
 assert.equal(calls.length,4)
})
test('configuration and service claim fail closed for untrusted host or live-mode mismatch', async () => {
 assert.throws(() => createBillingService({...config,supabaseUrl:'https://supabase.co.evil.test'},async () => json(true)))
 const service=createBillingService(config,async () => json([{claim_id:claimId,generation:1,stripe_subscription_id:'sub_example',stripe_customer_id:'cus_example',livemode:true}]))
 await assert.rejects(service.reconciliation.claim(id))
})
test('RPC fetches carry a timeout and reject streamed overlarge responses', async () => {
 let signal
 const service=createBillingService(config,async (_url,options) => {
  signal=options.signal
  return new Response(JSON.stringify([{id:'x'.repeat(70000)}]))
 })
 await assert.rejects(service.pending())
 assert.ok(signal instanceof AbortSignal)
})
