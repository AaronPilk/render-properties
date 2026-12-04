type PublicConfig = { url: string; publishableKey: string }

/** Only the exact development preview receives its public fallback settings. */
export function resolveAuthConfig(hostname: string, configured: PublicConfig, preview: PublicConfig & { hostname: string }): PublicConfig {
  const url = configured.url.trim()
  const publishableKey = configured.publishableKey.trim()
  if (url || publishableKey) return { url, publishableKey }
  return hostname === preview.hostname ? { url: preview.url, publishableKey: preview.publishableKey } : { url: '', publishableKey: '' }
}
