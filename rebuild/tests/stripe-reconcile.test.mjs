import test from 'node:test'
import assert from 'node:assert/strict'
import { fetchStripeSubscription, reconcileBillingSubscription } from '../worker/billing/stripe-reconcile.ts'
const claim = { claimId: 'claim', generation: 3, subscriptionId: 'sub_example', customerId: 'cus_example', livemode: false }
const subscription = { object:'subscription', id:'sub_example', customer:'cus_example', livemode:false, status:'active', items:{ has_more:false, data:[{ current_period_end:1800000000 }] } }
const respond = value => new Response(JSON.stringify(value), { headers: { 'content-type':'application/json' } })
test('retrieves only the expected Stripe subscription with a mode-specific key', async () => {
  let url, options
  const got = await fetchStripeSubscription(claim, 'rk_test_example', async (u, o) => { url=u; options=o; return respond(subscription) })
  assert.equal(url, 'https://api.stripe.com/v1/subscriptions/sub_example')
  assert.equal(options.redirect, 'error')
  assert.equal(options.cache, 'no-store')
  assert.equal(got.status, 'active')
  assert.equal(got.periodEnd, new Date(1800000000000).toISOString())
  await assert.rejects(fetchStripeSubscription(claim, 'sk_live_wrong', async () => { throw Error('must not call') }))
})
test('refuses wrong customer or mode and does not invent multi-item periods', async () => {
  for (const value of [{ ...subscription, customer:'cus_wrong' }, { ...subscription, livemode:true }]) await assert.rejects(fetchStripeSubscription(claim, 'rk_test_example', async () => respond(value)))
  const multi = { ...subscription, items: { has_more:false, data:[{ current_period_end:1800000000 }, { current_period_end:1900000000 }] } }
  assert.equal((await fetchStripeSubscription(claim, 'rk_test_example', async () => respond(multi))).periodEnd, null)
})
test('a rejected, stale or failed reconciliation never reports success', async () => {
  let finish = 0
  const value = { customerId:'cus_example', livemode:false, status:'active', periodEnd:null }
  const deps = { claim:async () => claim, load:async () => value, finish:async () => { finish++; return false } }
  assert.equal(await reconcileBillingSubscription('billing', deps), 'retry')
  assert.equal(finish, 1)
  assert.equal(await reconcileBillingSubscription('billing', { ...deps, load:async () => ({ ...value, customerId:'cus_wrong' }) }), 'retry')
  assert.equal(finish, 1)
  assert.equal(await reconcileBillingSubscription('billing', { ...deps, claim:async () => null }), 'busy')
  assert.equal(await reconcileBillingSubscription('billing', { ...deps, finish:async () => true }), 'updated')
})
test('Stripe responses are size limited and fetch carries a timeout', async () => {
 let signal
 await assert.rejects(fetchStripeSubscription(claim, 'rk_test_example', async (_url, options) => {
  signal=options.signal
  return respond({ padding:'x'.repeat(262145) })
 }))
 assert.ok(signal instanceof AbortSignal)
})
