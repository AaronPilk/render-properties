import { inquiryConfig, submitInquiry } from './leads/intake.ts'
import { applySeo, publicPaths, seoResource, type SeoConfig } from './seo.ts'
import { intakeDependencies, secureResponse, type RuntimeSecrets } from './runtime.ts'
import { stripeWebhook } from './billing/stripe-webhook.ts'
import { billingRuntime, runIntegrationJobs } from './jobs.ts'
import { dispatchPush, pushConfig, type PushEnvironment } from './push/dispatch.ts'

/** Public pages and the member workspace share a deployment, not a UI shell. */
export default {
  async scheduled(controller, env, ctx) {
    // Separate invocations keep push bursts within their own connection/subrequest budget.
    if (controller.cron === '* * * * *') {
      ctx.waitUntil(dispatchPush(env as Env & PushEnvironment).then(result => { console.log(JSON.stringify({ event: 'push_dispatch', ...result })) }).catch(() => { console.error('Push dispatch unavailable') }))
    } else if (controller.cron === '*/5 * * * *') {
      ctx.waitUntil(runIntegrationJobs(env).then(result => { console.log(JSON.stringify({ event: 'integration_jobs', ...result })) }).catch(() => { console.error('Integration jobs unavailable') }))
    }
  },
  async fetch(request, env) {
    const url = new URL(request.url)
    const config = env as Env & RuntimeSecrets & PushEnvironment
    const finish = (response: Response) => secureResponse(response, request, env.SUPABASE_URL)
    if (url.pathname === '/api/health') return finish(request.method === 'GET' || request.method === 'HEAD'
      ? new Response(request.method === 'HEAD' ? null : JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } })
      : new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } }))
    if (url.pathname === '/api/push/config') return finish(request.method === 'GET' ? Response.json(pushConfig(config)) : new Response(null, { status: 405, headers: { Allow: 'GET' } }))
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
    const fetchMedia = (path: string) => env.ASSETS.fetch(new Request(new URL(path, url), { method: 'HEAD' }))
    const seoResult = await seoResource(request, seo, fetchPublicPage, fetchMedia)
    if (seoResult) return finish(seoResult)
    const isWorkspace = url.pathname === '/app' || url.pathname.startsWith('/app/')
    let assetUrl = url
    if (url.pathname === '/') {
      assetUrl = new URL('/marketing/', url)
    } else if (publicPaths.has(url.pathname)) {
      assetUrl = new URL(`/marketing${url.pathname}`, url)
    } else if (isWorkspace) {
      assetUrl = new URL('/', url)
    }

    // Missing public navigation gets a helpful page with a real 404. Missing
    // scripts, images and API routes retain their original asset response.
    let asset = await env.ASSETS.fetch(new Request(assetUrl, request))
    const publicNavigation = !isWorkspace && (request.method === 'GET' || request.method === 'HEAD') &&
      (request.headers.get('Accept') || '').toLowerCase().includes('text/html') &&
      !/^\/(?:api|marketing|media)(?:\/|$)/.test(url.pathname) &&
      !/\.(?!html?$)[a-z0-9]{1,8}$/i.test(url.pathname)
    if (asset.status === 404 && publicNavigation) {
      try {
        const fallback = await env.ASSETS.fetch(new Request(new URL('/marketing/not-found', url), { method: request.method }))
        if (fallback.status === 200 && (fallback.headers.get('Content-Type') || '').toLowerCase().includes('text/html')) {
          asset = new Response(request.method === 'HEAD' ? null : fallback.body, { status: 404, statusText: 'Not Found', headers: fallback.headers })
        }
      } catch { /* Preserve the original 404 if the fallback is unavailable. */ }
    }
    const response = await applySeo(request, seo, asset, fetchPublicPage)
    return finish(response)
  },
} satisfies ExportedHandler<Env>
