/** Server only. Opaque Supabase API keys are sent in apikey; legacy JWT keys
 * additionally need the bearer header. Never pass user tokens to this helper. */
export function supabaseServiceHeaders(key: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: key }
  if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) headers.Authorization = `Bearer ${key}`
  return headers
}
