/** Server-only HighLevel sub-account request.
 * This adapter is not wired to an endpoint or sign-up automation. The caller
 * must authorize the action, persist an attempt before calling, and reconcile
 * uncertain outcomes before considering another create request.
 */
const API_URL = 'https://services.leadconnectorhq.com/locations/'
const API_VERSION = 'v3'

export type CreateLocationResult =
  | { status: 'created'; locationId: string }
  | { status: 'rejected'; code: 'invalid_input' | 'provider_rejected' }
  | { status: 'unknown'; code: 'network_or_timeout' | 'unexpected_response' | 'provider_error' }

type CreateLocationInput = { name: string; companyId: string }
type AgencyCredentials = { token: string }

/** Avoid leaking provider response bodies or credentials into logs/errors. */
export async function createLocation(
  input: CreateLocationInput,
  credentials: AgencyCredentials,
  fetcher: typeof fetch = fetch,
): Promise<CreateLocationResult> {
  const name = input.name.trim()
  const companyId = input.companyId.trim()
  if (!name || name.length > 150 || !/^[a-zA-Z0-9_-]{1,100}$/.test(companyId) || !credentials.token.trim()) {
    return { status: 'rejected', code: 'invalid_input' }
  }
  let response: Response
  try {
    response = await fetcher(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${credentials.token}`,
        Version: API_VERSION,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name, companyId }),
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    })
  } catch {
    return { status: 'unknown', code: 'network_or_timeout' }
  }
  // Timeouts, throttling, conflicts, 5xx and other ambiguous responses must be
  // reconciled with HighLevel before any retry; creation may have succeeded.
  if ([400, 401, 403, 422].includes(response.status)) return { status: 'rejected', code: 'provider_rejected' }
  if (!response.ok) return { status: 'unknown', code: 'provider_error' }
  try {
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || !('id' in data) || typeof data.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(data.id)) {
      return { status: 'unknown', code: 'unexpected_response' }
    }
    if ('companyId' in data && data.companyId !== companyId) return { status: 'unknown', code: 'unexpected_response' }
    return { status: 'created', locationId: data.id }
  } catch {
    return { status: 'unknown', code: 'unexpected_response' }
  }
}
