import { inquiryConfig, submitInquiry } from './leads/intake.ts'
import { applySeo, seoResource, type SeoConfig } from './seo.ts'

/** Public pages and the member workspace share a deployment, not a UI shell. */
const publicPages = new Set([
  '/buy-property', '/sell-property', '/refinance-quote',
  '/realtor-register', '/lender-register', '/vendor-register',
])

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    // The intake stays disabled until all trusted server-side controls are
    // wired and tested in an isolated environment.
    if (url.pathname === '/api/inquiries/config') return request.method === 'GET' ? inquiryConfig(undefined, undefined) : new Response(null, { status: 405 })
    if (url.pathname === '/api/inquiries') return submitInquiry(request)
    // Keep the member entry point inside the installable app's /app/ scope.
    if (url.pathname === '/app' && (request.method === 'GET' || request.method === 'HEAD')) {
      return new Response(null, { status: 308, headers: { Location: `/app/${url.search}`, 'X-Robots-Tag': 'noindex, nofollow' } })
    }
    const seo = env as Env & SeoConfig
    const fetchPublicPage = (path: string) => {
      const assetPath = path === '/' ? '/marketing/' : `/marketing${path}`
      return env.ASSETS.fetch(new Request(new URL(assetPath, url), { method: 'GET' }))
    }
    const seoResult = await seoResource(request, seo, fetchPublicPage)
    if (seoResult) return seoResult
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
    const headers = new Headers(response.headers)
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  },
} satisfies ExportedHandler<Env>
