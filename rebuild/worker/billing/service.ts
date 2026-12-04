import { boundedJson } from './net.ts'
import { supabaseServiceHeaders } from '../supabase-headers.ts'
import type { StripeEvent, StripeWebhookDependencies } from './stripe-webhook.ts'
import { fetchStripeSubscription } from './stripe-reconcile.ts'
import type { ReconciliationDependencies, SubscriptionClaim } from './stripe-reconcile.ts'

/** Server environment only: never include these variables in a client bundle. */
export type BillingServerConfig = { supabaseUrl: string; serviceKey: string; webhookSecret: string; stripeKey: string; mode: 'test' | 'live' }
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function createBillingService(config: BillingServerConfig, fetcher: typeof fetch = fetch): { webhook: StripeWebhookDependencies; reconciliation: ReconciliationDependencies; pending: () => Promise<string[]> } {
  const origin = new URL(config.supabaseUrl)
  if (origin.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(origin.hostname) || origin.port || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash || !config.serviceKey || config.serviceKey.length > 8192 || !/^whsec_[A-Za-z0-9_]{1,500}$/.test(config.webhookSecret) || !config.stripeKey || config.stripeKey.length > 512 || !['test','live'].includes(config.mode) || !(config.mode === 'live' ? /^(sk|rk)_live_[A-Za-z0-9]+$/ : /^(sk|rk)_test_[A-Za-z0-9]+$/).test(config.stripeKey)) throw new Error('Billing configuration unavailable')
  async function rpc(name: string, body: Record<string, unknown>): Promise<unknown> {
    const result = await fetcher(new URL(`/rest/v1/rpc/${name}`, origin), {
      method: 'POST', headers: { ...supabaseServiceHeaders(config.serviceKey), 'Content-Type': 'application/json' }, body: JSON.stringify(body), redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
    })
    if (!result.ok) throw new Error('Billing storage unavailable')
    return boundedJson(result, 65536)
  }
  const webhook: StripeWebhookDependencies = {
    signingSecrets: [config.webhookSecret], livemode: config.mode === 'live',
    async record(event: StripeEvent) {
      const result = await rpc('record_stripe_billing_event', { p_event_id: event.eventId, p_event_type: event.eventType, p_subscription: event.subscriptionId, p_customer: event.customerId, p_livemode: event.livemode, p_created: event.eventCreated, p_hash: event.bodySha256 })
      if (typeof result !== 'boolean') throw new Error('Billing storage unavailable')
    },
  }
  const reconciliation: ReconciliationDependencies = {
    async claim(billingId: string) {
      if (!uuid.test(billingId)) throw new Error('Billing unavailable')
      const result = await rpc('claim_stripe_reconciliation', { p_subscription: billingId, p_livemode: config.mode === 'live' })
      if (!Array.isArray(result) || result.length > 1) throw new Error('Billing unavailable')
      if (!result.length) return null
      const item = result[0]
      if (!isObject(item) || typeof item.claim_id !== 'string' || !uuid.test(item.claim_id) || typeof item.generation !== 'number' || !Number.isSafeInteger(item.generation) || typeof item.stripe_subscription_id !== 'string' || typeof item.stripe_customer_id !== 'string' || item.livemode !== (config.mode === 'live')) throw new Error('Billing unavailable')
      return { claimId:item.claim_id, generation:item.generation, subscriptionId:item.stripe_subscription_id, customerId:item.stripe_customer_id, livemode:item.livemode } as SubscriptionClaim
    },
    load: claim => fetchStripeSubscription(claim, config.stripeKey, fetcher),
    async finish(billingId, claim, value) {
      const result = await rpc('finish_stripe_reconciliation', { p_subscription: billingId, p_claim: claim.claimId, p_generation: claim.generation, p_customer: value.customerId, p_livemode: value.livemode, p_status: value.status, p_period_end: value.periodEnd })
      if (typeof result !== 'boolean') throw new Error('Billing unavailable')
      return result
    },
  }
  return { webhook, reconciliation, async pending() {
    const result = await rpc('pending_stripe_reconciliations', { p_livemode: config.mode === 'live' })
    if (!Array.isArray(result) || !result.every(item => isObject(item) && typeof item.id === 'string' && uuid.test(item.id))) throw new Error('Billing unavailable')
    return result.map(item => item.id as string)
  } }
}
