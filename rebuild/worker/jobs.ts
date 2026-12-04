import { createBillingService } from './billing/service.ts'
import { boundedJson } from './billing/net.ts'
import { reconcileBillingSubscription } from './billing/stripe-reconcile.ts'
import { createProvisioningStore, processProvisioning } from './integrations/highlevel/provisioning.ts'
import type { RuntimeSecrets } from './runtime.ts'
import { supabaseServiceHeaders } from './supabase-headers.ts'

type JobEnvironment = RuntimeSecrets & { SUPABASE_URL?: string; STRIPE_WEBHOOKS_ENABLED?: string; STRIPE_LIVEMODE?: string; HIGHLEVEL_ENABLED?: string }
export function billingRuntime(env: JobEnvironment, fetcher: typeof fetch = fetch) {
  if (env.STRIPE_WEBHOOKS_ENABLED !== 'true' || !['true', 'false'].includes(env.STRIPE_LIVEMODE ?? '') || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_SECRET || !env.STRIPE_WEBHOOK_SECRET || !env.STRIPE_SECRET_KEY) return undefined
  // Mode must match the key before even recording webhook state.
  if (!(env.STRIPE_LIVEMODE === 'true' ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(env.STRIPE_SECRET_KEY)) return undefined
  try { return createBillingService({ supabaseUrl: env.SUPABASE_URL, serviceKey: env.SUPABASE_SERVICE_SECRET, webhookSecret: env.STRIPE_WEBHOOK_SECRET, stripeKey: env.STRIPE_SECRET_KEY, mode: env.STRIPE_LIVEMODE === 'true' ? 'live' : 'test' }, fetcher) }
  catch { return undefined }
}

/** Cron only. Each run is bounded; no public route can invoke a provider job. */
export async function runIntegrationJobs(env: JobEnvironment, fetcher: typeof fetch = fetch) {
  const result = { billingUpdated: 0, billingDeferred: 0, highlevelRecorded: 0, highlevelDeferred: 0, errors: 0 }
  const billing = billingRuntime(env, fetcher)
  if (billing) {
    try {
      for (const id of (await billing.pending()).slice(0, 10)) {
        const outcome = await reconcileBillingSubscription(id, billing.reconciliation)
        if (outcome === 'updated') result.billingUpdated++; else result.billingDeferred++
      }
    } catch { result.errors++ }
  }
  if (env.HIGHLEVEL_ENABLED !== 'true' || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_SECRET || !env.HIGHLEVEL_API_TOKEN || !env.HIGHLEVEL_COMPANY_ID) return result
  const store = createProvisioningStore({ supabaseUrl: env.SUPABASE_URL, serviceSecret: env.SUPABASE_SERVICE_SECRET }, fetcher)
  if (!store) { result.errors++; return result }
  const rpc = async (name: string, body: object): Promise<unknown> => {
    const response = await fetcher(new URL(`/rest/v1/rpc/${name}`, env.SUPABASE_URL), {
      method: 'POST', headers: { ...supabaseServiceHeaders(env.SUPABASE_SERVICE_SECRET!), 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000), redirect: 'error',
    })
    if (!response.ok) throw new Error('Job storage unavailable')
    return boundedJson(response, 65536)
  }
  try {
    const pending = await rpc('pending_highlevel_jobs', {})
    if (!Array.isArray(pending) || pending.length > 10) throw new Error('Invalid queue response')
    const seen = new Set<string>()
    for (const item of pending) {
      if (!item || typeof item.id !== 'string') throw new Error('Invalid queue response')
      if (seen.has(item.id)) { result.highlevelDeferred++; continue }
      seen.add(item.id)
      const outcome = await processProvisioning(item.id, {
        enabled: true, store, companyId: env.HIGHLEVEL_COMPANY_ID, token: env.HIGHLEVEL_API_TOKEN,
        providerFetch: fetcher,
        resolveName: async user => {
          const name = await rpc('highlevel_provisioning_name', { p_user: user })
          if (typeof name !== 'string' || !name.trim() || name.length > 120) throw new Error('Profile unavailable')
          return name
        },
      })
      if (outcome.status === 'recorded') result.highlevelRecorded++; else result.highlevelDeferred++
    }
  } catch { result.errors++ }
  return result
}
