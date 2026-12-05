import { createIntakeDependencies } from './leads/dependencies.ts'

/** Server-only secrets. These never belong in VITE_ variables. */
export type RuntimeSecrets = {
  SUPABASE_SERVICE_SECRET?: string
  TURNSTILE_SECRET_KEY?: string
  TURNSTILE_SITE_KEY?: string
  STRIPE_WEBHOOK_SECRET?: string
  STRIPE_SECRET_KEY?: string
  HIGHLEVEL_API_TOKEN?: string
  HIGHLEVEL_COMPANY_ID?: string
}

export type IntakeEnvironment = RuntimeSecrets & {
  APP_ORIGIN?: string
  SUPABASE_URL?: string
  INQUIRY_INTAKE_ENABLED?: string
  INQUIRY_RATE_LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

export function intakeDependencies(env: IntakeEnvironment, fetcher: typeof fetch = fetch) {
  if (env.INQUIRY_INTAKE_ENABLED !== 'true' || !env.APP_ORIGIN || !env.SUPABASE_URL || !env.SUPABASE_SERVICE_SECRET || !env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY || !env.INQUIRY_RATE_LIMIT) return undefined
  return createIntakeDependencies({
    origin: env.APP_ORIGIN, supabaseUrl: env.SUPABASE_URL,
    supabaseSecret: env.SUPABASE_SERVICE_SECRET, turnstileSecret: env.TURNSTILE_SECRET_KEY,
    rateLimit: env.INQUIRY_RATE_LIMIT,
  }, fetcher)
}

/** Apply to HTML, static assets and every API response, including errors. */
export function secureResponse(response: Response, request: Request, backendUrl?: string): Response {
  const headers = new Headers(response.headers)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('X-Frame-Options', 'DENY')
  const url = new URL(request.url)
  const memberPage = url.pathname === '/app' || url.pathname.startsWith('/app/')
  headers.set('Permissions-Policy', `camera=(), microphone=(), geolocation=${memberPage ? '(self)' : '()'}`)
  if (url.protocol === 'https:') headers.set('Strict-Transport-Security', 'max-age=31536000')
  if (url.pathname.startsWith('/app') || url.pathname.startsWith('/api/')) {
    headers.set('Cache-Control', 'no-store')
    headers.set('X-Robots-Tag', 'noindex, nofollow')
  }
  if (headers.get('Content-Type')?.includes('text/html')) {
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    let backend = ''
    try {
      const parsed = new URL(backendUrl || '')
      const hosted = parsed.protocol === 'https:' && /^[a-z0-9-]+\.supabase\.co$/.test(parsed.hostname) && !parsed.port
      const localBackend = local && parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)
      if (!parsed.username && !parsed.password && (hosted || localBackend)) backend = parsed.origin
    } catch { /* unconfigured */ }
    headers.set('Content-Security-Policy', [
      "default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'",
      "form-action 'self'", `script-src 'self' https://challenges.cloudflare.com${local ? " 'unsafe-inline'" : ''}`,
      "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob:",
      `connect-src 'self' ${backend} https://challenges.cloudflare.com${local ? ' ws://localhost:* ws://127.0.0.1:*' : ''}`,
      "frame-src https://challenges.cloudflare.com", "worker-src 'self'", "manifest-src 'self'",
    ].join('; '))
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}
