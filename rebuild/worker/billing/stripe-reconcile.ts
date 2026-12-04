import { boundedJson } from './net.ts'

/** Server-only reconciliation. The provider object is fetched over Stripe's API,
 * not inferred from event snapshots, since events can arrive out of order. */
export type SubscriptionClaim = { claimId: string; generation: number; subscriptionId: string; customerId: string; livemode: boolean }
export type ProviderSubscription = { customerId: string; livemode: boolean; status: string; periodEnd: string | null }
export type ReconciliationDependencies = {
  claim: (billingId: string) => Promise<SubscriptionClaim | null>
  load: (claim: SubscriptionClaim) => Promise<ProviderSubscription>
  finish: (billingId: string, claim: SubscriptionClaim, value: ProviderSubscription) => Promise<boolean>
}
const statuses = new Set(['incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused'])
const subscriptionId = /^sub_[A-Za-z0-9]{1,240}$/
const customerId = /^cus_[A-Za-z0-9]{1,240}$/
const isObject = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x)

/** The fetch implementation is injectable for testing. No call happens unless invoked. */
export async function fetchStripeSubscription(claim: SubscriptionClaim, key: string, fetcher: typeof fetch = fetch): Promise<ProviderSubscription> {
  if (!subscriptionId.test(claim.subscriptionId) || !customerId.test(claim.customerId) || typeof claim.livemode !== 'boolean' || typeof key !== 'string' || key.length > 512 || !(claim.livemode ? /^(sk|rk)_live_[A-Za-z0-9]+$/ : /^(sk|rk)_test_[A-Za-z0-9]+$/).test(key)) throw new Error('Stripe configuration unavailable')
  const response = await fetcher(`https://api.stripe.com/v1/subscriptions/${claim.subscriptionId}`, {
    method: 'GET', headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
  })
  if (!response.ok || !(response.headers.get('content-type') ?? '').toLowerCase().includes('application/json')) throw new Error('Stripe retrieval failed')
  const value = await boundedJson(response, 262144)
  if (!isObject(value) || value.object !== 'subscription' || value.id !== claim.subscriptionId || value.customer !== claim.customerId || value.livemode !== claim.livemode || typeof value.status !== 'string' || !statuses.has(value.status)) throw new Error('Stripe subscription mismatch')
  // Newer Stripe API versions put current_period_end on subscription items.
  // A multi-item subscription may have different periods, so leave it blank.
  let periodEnd: string | null = null
  if (isObject(value.items) && value.items.has_more === false && Array.isArray(value.items.data) && value.items.data.length === 1 && isObject(value.items.data[0])) {
    const seconds = value.items.data[0].current_period_end
    if (typeof seconds === 'number' && Number.isSafeInteger(seconds) && seconds > 0 && seconds < 8640000000000) periodEnd = new Date(seconds * 1000).toISOString()
  }
  return { customerId: claim.customerId, livemode: claim.livemode, status: value.status, periodEnd }
}
export async function reconcileBillingSubscription(billingId: string, deps: ReconciliationDependencies): Promise<'updated' | 'retry' | 'busy'> {
  try {
    const claim = await deps.claim(billingId)
    if (!claim) return 'busy'
    const value = await deps.load(claim)
    if (value.customerId !== claim.customerId || value.livemode !== claim.livemode || !statuses.has(value.status)) return 'retry'
    return await deps.finish(billingId, claim, value) ? 'updated' : 'retry'
  } catch { return 'retry' }
}
