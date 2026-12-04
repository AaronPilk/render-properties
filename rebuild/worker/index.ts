import { inquiryConfig, submitInquiry } from './leads/intake.ts'
import { applySeo, seoResource, type SeoConfig } from './seo.ts'
import { intakeDependencies, secureResponse, type RuntimeSecrets } from './runtime.ts'
import { stripeWebhook } from './billing/stripe-webhook.ts'
import { billingRuntime, runIntegrationJobs } from './jobs.ts'

/** Public pages and the member workspace share a deployment, not a UI shell. */
const publicPages = new Set([
  '/buy-property', '/sell-property', '/refinance-quote',
  '/realtor-register', '/lender-register', '/vendor-register',
])

export default {
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(runIntegrationJobs(env).then(result => { console.log(JSON.stringify({ event: 'integration_jobs', ...result })) }))
  },
  async fetch(request, env) {
    const url = new URL(request.url)
    const config = env as Env & RuntimeSecrets
    const finish = (response: Response) => secureResponse(response, request, env.SUPABASE_URL)
    if (url.pathname === '/api/health') return finish(request.method === 'GET' || request.method === 'HEAD'
      ? new Response(request.method === 'HEAD' ? null : JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } })
      : new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } }))
    if (url.pathname === '/api/inquiries/config') return finish(request.method === 'GET' ? inquiryConfig(intakeDependencies(config), config.TURNSTILE_SITE_KEY) : new Response(null, { status: 405, headers: { Allow: 'GET' } }))
    if (url.pathname === '/api/inquiries') return finish(await submitInquiry(request, intakeDependencies(config)))
    if (url.pathname === '/api/webhooks/stripe') return finish(await stripeWebhook(request, billingRuntime(config)?.webhook))
    // Keep the member entry point inside the installable app's /app/ scope.
    if (url.pathname === '/app' && (request.method === 'GET' || request.method === 'HEAD')) {
      return finish(new Response(null, { status: 308, headers: { Location: `/app/${url.search}`, 'X-Robots-Tag': 'noindex, nofollow' } }))
    }
    const seo = env as Env & SeoConfig
    const fetchPublicPage = (path: string) => {
      const assetPath = path === '/' ? '/marketing/' : `/marketing${path}`
      return env.ASSETS.fetch(new Request(new URL(assetPath, url), { method: 'GET' }))
    }
    const seoResult = await seoResource(request, seo, fetchPublicPage)
    if (seoResult) return finish(seoResult)
    const isWorkspace = url.pathname === '/app' || url.pathname.startsWith('/app/')
    let assetUrl = url
    if (url.pathname === '/') {
      assetUrl = new URL('/marketing/', url)
    } else if (publicPages.has(url.pathname)) {
      assetUrl = new URL(`/marketing${url.pathname}`, url)
    } else if (isWorkspace) {
      assetUrl = new URL('/', url)
    }

    // Missing public assets return a real 404. Only the workspace uses the SPA shell.
    const response = await applySeo(request, seo, await env.ASSETS.fetch(new Request(assetUrl, request)), fetchPublicPage)
    return finish(response)
  },
} satisfies ExportedHandler<Env>
