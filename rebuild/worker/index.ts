/** Public pages and the member workspace share a deployment, not a UI shell. */
const publicPages = new Set([
  '/buy-property', '/sell-property', '/refinance-quote',
  '/realtor-register', '/lender-register', '/vendor-register',
])

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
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
    const response = await env.ASSETS.fetch(new Request(assetUrl, request))
    const headers = new Headers(response.headers)
    // This is a public preview, not an access-control mechanism. Keep all Worker
    // preview hosts and the member workspace out of search engine indexes.
    if (url.hostname.endsWith('.workers.dev') || isWorkspace) {
      headers.set('X-Robots-Tag', 'noindex, nofollow')
    }
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  },
} satisfies ExportedHandler<Env>
