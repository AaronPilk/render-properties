import test from 'node:test'
import assert from 'node:assert/strict'
import { billingRuntime, runIntegrationJobs } from '../worker/jobs.ts'
const testId='10000000-0000-4000-8000-000000000001', claimId='10000000-0000-4000-8000-000000000002'
const json = value => new Response(JSON.stringify(value), { headers:{'content-type':'application/json'} })
const billingEnv={ SUPABASE_URL:'https://example.supabase.co', SUPABASE_SERVICE_SECRET:'service-synthetic', STRIPE_WEBHOOKS_ENABLED:'true', STRIPE_LIVEMODE:'false', STRIPE_WEBHOOK_SECRET:'whsec_synthetic', STRIPE_SECRET_KEY:'rk_test_synthetic' }

test('disabled integrations do not perform any outbound requests', async () => {
 const result=await runIntegrationJobs({},async () => { throw Error('unexpected outbound request') })
 assert.deepEqual(result,{ billingUpdated:0,billingDeferred:0,highlevelRecorded:0,highlevelDeferred:0,errors:0 })
})
test('billing fails closed when Stripe mode and secret disagree', async () => {
 let calls=0
 const fetcher=async () => { calls++; throw Error('unexpected') }
 assert.equal(billingRuntime({...billingEnv, STRIPE_LIVEMODE:'true'},fetcher),undefined)
 const result=await runIntegrationJobs({...billingEnv, STRIPE_LIVEMODE:'true'},fetcher)
 assert.equal(calls,0)
 assert.equal(result.billingUpdated,0)
})
test('billing job processes a claimed subscription and writes only fetched provider status', async () => {
 const calls=[]
 const fetcher=async (url,options) => {
  const path=String(url); calls.push({path,options})
  if(path.endsWith('/pending_stripe_reconciliations')) return json([{id:testId}])
  if(path.endsWith('/claim_stripe_reconciliation')) return json([{claim_id:claimId,generation:2,stripe_subscription_id:'sub_synthetic',stripe_customer_id:'cus_synthetic',livemode:false}])
  if(path === 'https://api.stripe.com/v1/subscriptions/sub_synthetic') return json({object:'subscription',id:'sub_synthetic',customer:'cus_synthetic',livemode:false,status:'past_due'})
  if(path.endsWith('/finish_stripe_reconciliation')) { assert.equal(JSON.parse(options.body).p_status,'past_due'); return json(true) }
  throw Error('unexpected route')
 }
 const result=await runIntegrationJobs(billingEnv,fetcher)
 assert.equal(result.billingUpdated,1)
 assert.equal(result.errors,0)
 assert.equal(calls.length,4)
 assert.ok(calls.every(call=>call.options.signal instanceof AbortSignal))
})
test('unconfirmed HighLevel claim never invokes provider, including duplicate queue IDs', async () => {
 let providerCalls=0, claims=0
 const env={ SUPABASE_URL:'https://example.supabase.co', SUPABASE_SERVICE_SECRET:'synthetic', HIGHLEVEL_ENABLED:'true', HIGHLEVEL_API_TOKEN:'synthetic', HIGHLEVEL_COMPANY_ID:'company' }
 const fetcher=async url => {
  const path=String(url)
  if(path.endsWith('/pending_highlevel_jobs')) return json([{id:testId},{id:testId}])
  if(path.endsWith('/claim_highlevel_provisioning')) { claims++; return claims === 1 ? new Response(null,{status:503}) : json(claimId) }
  providerCalls++; throw Error('provider must not run')
 }
 const result=await runIntegrationJobs(env,fetcher)
 assert.equal(claims,1)
 assert.equal(providerCalls,0)
 assert.equal(result.highlevelDeferred,2)
})
test('oversized HighLevel queue response is rejected before processing', async () => {
 const env={ SUPABASE_URL:'https://example.supabase.co', SUPABASE_SERVICE_SECRET:'synthetic', HIGHLEVEL_ENABLED:'true', HIGHLEVEL_API_TOKEN:'synthetic', HIGHLEVEL_COMPANY_ID:'company' }
 let calls=0
 const result=await runIntegrationJobs(env,async () => { calls++; return json([{id:'x'.repeat(70000)}]) })
 assert.equal(result.errors,1)
 assert.equal(calls,1)
})
