import { createLocation } from './locations.ts'
import { boundedJson } from '../../billing/net.ts'
import type { CreateLocationResult } from './locations.ts'
import { supabaseServiceHeaders } from '../../supabase-headers.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export type ProvisioningStore = {
  claim: (recordId: string) => Promise<string>
  targetForClaim: (recordId: string, claimId: string) => Promise<string>
  complete: (recordId: string, claimId: string, outcome: CreateLocationResult) => Promise<void>
}
export type ProcessorConfig = {
  enabled: boolean
  store: ProvisioningStore
  companyId: string
  token: string
  /** Must read target-specific data from a trusted source; never from a client request. */
  resolveName: (targetUserId: string) => Promise<string>
  providerFetch?: typeof fetch
}
export type ProcessResult =
  | { status: 'disabled' | 'invalid_config' | 'claim_unconfirmed' | 'completion_unconfirmed' }
  | { status: 'recorded'; outcome: 'created' | 'rejected' | 'unknown' }

/**
 * Only an explicitly enabled trusted server process may invoke this function.
 * A failed claim may have committed; never call the provider without a returned
 * claim and never retry it here. An unfinished claim requires reconciliation.
 */
export async function processProvisioning(recordId: string, config: ProcessorConfig): Promise<ProcessResult> {
  if (!config.enabled) return { status: 'disabled' }
  if (!UUID.test(recordId) || !/^[a-zA-Z0-9_-]{1,100}$/.test(config.companyId) || !config.token.trim()) return { status: 'invalid_config' }
  let claimId: string
  try {
    claimId = await config.store.claim(recordId)
    if (!UUID.test(claimId)) return { status: 'claim_unconfirmed' }
  } catch { return { status: 'claim_unconfirmed' } }
  let outcome: CreateLocationResult
  try {
    const target = await config.store.targetForClaim(recordId, claimId)
    if (!UUID.test(target)) throw new Error('Invalid claim context')
    const name = await config.resolveName(target)
    outcome = await createLocation({ name, companyId: config.companyId }, { token: config.token }, config.providerFetch)
  } catch {
    // The failure may have occurred during a provider call. Unknown is never retried.
    outcome = { status: 'unknown', code: 'unexpected_response' }
  }
  try { await config.store.complete(recordId, claimId, outcome) }
  catch { return { status: 'completion_unconfirmed' } }
  return { status: 'recorded', outcome: outcome.status }
}

/** Service credentials are server-only. This adapter performs no automatic retry. */
export function createProvisioningStore(config: { supabaseUrl: string; serviceSecret: string }, fetcher: typeof fetch = fetch): ProvisioningStore | undefined {
  let url: URL
  try { url = new URL(config.supabaseUrl) } catch { return undefined }
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co') || url.pathname !== '/' || url.search || url.hash || url.username || url.password || !config.serviceSecret.trim()) return undefined
  async function rpc(name: string, body: object): Promise<Response> {
    const response = await fetcher(new URL(`/rest/v1/rpc/${name}`, url), {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...supabaseServiceHeaders(config.serviceSecret) },
      body: JSON.stringify(body), signal: AbortSignal.timeout(5000), redirect: 'error',
    })
    if (!response.ok) throw new Error('Provisioning storage unavailable')
    return response
  }
  return {
    async claim(recordId) {
      const result: unknown = await boundedJson(await rpc('claim_highlevel_provisioning', { provisioning_id: recordId }), 16384)
      if (typeof result !== 'string' || !UUID.test(result)) throw new Error('Claim unavailable')
      return result
    },
    async targetForClaim(recordId, claimId) {
      const result: unknown = await boundedJson(await rpc('highlevel_claim_context', { provisioning_id: recordId, claim_id: claimId }), 16384)
      if (typeof result !== 'string' || !UUID.test(result)) throw new Error('Claim context unavailable')
      return result
    },
    async complete(recordId, claimId, outcome) {
      await rpc('complete_highlevel_provisioning', {
        provisioning_id: recordId, claim_id: claimId, outcome: outcome.status,
        location_id: outcome.status === 'created' ? outcome.locationId : null,
      })
    },
  }
}
