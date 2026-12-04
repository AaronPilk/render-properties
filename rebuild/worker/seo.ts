/** Public SEO is opt-in and restricted to explicitly reviewed pages. Values
 * come from deployment configuration, never request headers or query input. */
export type SeoConfig = {
  SEO_ENVIRONMENT?: string
  SEO_INDEXING_ENABLED?: string
  SEO_CANONICAL_ORIGIN?: string
  SEO_INDEXABLE_PATHS?: string
}

const supportedOrigins = new Set(['https://www.render.properties', 'https://render.properties'])
const publicPaths = new Set(['/', '/buy-property', '/sell-property', '/refinance-quote', '/realtor-register', '/lender-register', '/vendor-register'])
const noindex = 'noindex, nofollow'

function settings(request: Request, config: SeoConfig): { origin: string; paths: string[] } | null {
  const origin = config.SEO_CANONICAL_ORIGIN
  if (config.SEO_ENVIRONMENT !== 'production' || config.SEO_INDEXING_ENABLED !== 'true' || !origin || !supportedOrigins.has(origin)) return null
  const url = new URL(request.url)
  // No forwarded-host or Host header is trusted; a noncanonical host remains noindex.
  if (url.origin !== origin) return null
  const raw = config.SEO_INDEXABLE_PATHS?.trim()
  if (!raw) return null
  const paths = raw.split(',').map(path => path.trim())
  if (paths.some(path => !publicPaths.has(path)) || new Set(paths).size !== paths.length) return null
  return { origin, paths }
}

function plain(body: string, contentType: string, status = 200, indexable = false): Response {
  const headers = new Headers({ 'Content-Type': contentType, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' })
  if (!indexable) headers.set('X-Robots-Tag', noindex)
  return new Response(body, { status, headers })
}

/** robots/sitemap endpoints; return null for other requests. */
export async function seoResource(request: Request, config: SeoConfig, fetchPublicPage?: (path: string) => Promise<Response>): Promise<Response | null> {
  const url = new URL(request.url)
  if (url.pathname !== '/robots.txt' && url.pathname !== '/sitemap.xml') return null
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain('', 'text/plain; charset=utf-8', 405)
  const configured = settings(request, config)
  if (url.pathname === '/robots.txt') {
    // Leave previews crawlable so crawlers can see their noindex headers.
    const body = `User-agent: *\nDisallow:\n${configured ? `Sitemap: ${configured.origin}/sitemap.xml\n` : ''}`
    return plain(request.method === 'HEAD' ? '' : body, 'text/plain; charset=utf-8', 200, !!configured)
  }
  if (!configured) return plain('', 'text/plain; charset=utf-8', 404)
  // A listed URL must actually serve a template that can pass the same
  // production metadata checks. Asset fetch failures abort instead of guessing.
  if (!fetchPublicPage) return plain('', 'text/plain; charset=utf-8', 503)
  let verified: string[]
  try {
    const results = await Promise.all(configured.paths.map(async path => {
      const page = await fetchPublicPage(path)
      const processed = await applySeo(new Request(`${configured.origin}${path}`), config, page)
      return processed.status === 200 && !processed.headers.has('X-Robots-Tag') ? path : null
    }))
    verified = results.filter((path): path is string => path !== null)
  } catch { return plain('', 'text/plain; charset=utf-8', 503) }
  const urls = verified.map(path => `  <url><loc>${configured.origin}${path}</loc></url>`).join('\n')
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
  return plain(request.method === 'HEAD' ? '' : body, 'application/xml; charset=utf-8', 200, true)
}

/** Apply noindex by default. A successful known production HTML template can
 * opt in only if it has the expected single preview robots tag and no existing
 * canonical metadata; otherwise keep it noindex for manual review. */
export async function applySeo(request: Request, config: SeoConfig, response: Response, fetchPublicPage?: (path: string) => Promise<Response>): Promise<Response> {
  const headers = new Headers(response.headers)
  const configured = settings(request, config)
  const url = new URL(request.url)
  const canPublish = configured && configured.paths.includes(url.pathname) && response.status === 200 &&
    !response.headers.has('X-Robots-Tag') && !headers.has('Content-Encoding') &&
    (headers.get('content-type') || '').toLowerCase().includes('text/html') && (request.method === 'GET' || request.method === 'HEAD')
  headers.set('X-Robots-Tag', noindex)
  if (!canPublish) return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  if (request.method === 'HEAD') {
    // A HEAD asset has no body to validate. Recheck the same static template
    // through a trusted internal GET, not a URL supplied by the caller.
    if (!fetchPublicPage) return new Response(null, { status: response.status, statusText: response.statusText, headers })
    try {
      const page = await fetchPublicPage(url.pathname)
      const checked = await applySeo(new Request(`${configured.origin}${url.pathname}`), config, page)
      return new Response(null, { status: checked.status, statusText: checked.statusText, headers: checked.headers })
    } catch {
      return new Response(null, { status: response.status, statusText: response.statusText, headers })
    }
  }

  const html = await response.text()
  const robotsTags = html.match(/<meta\b[^>]*\bname\s*=\s*["']robots["'][^>]*>/gi) ?? []
  const expectedRobots = /^<meta\b[^>]*\bname\s*=\s*["']robots["'][^>]*\bcontent\s*=\s*["']noindex\s*,\s*nofollow["'][^>]*>$/i
  const hasCanonical = /<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*>/i.test(html)
  const hasOgUrl = /<meta\b[^>]*\bproperty\s*=\s*["']og:url["'][^>]*>/i.test(html)
  if (robotsTags.length !== 1 || !expectedRobots.test(robotsTags[0]) || hasCanonical || hasOgUrl || !/<\/head\s*>/i.test(html)) {
    return new Response(html, { status: response.status, statusText: response.statusText, headers })
  }
  const canonical = `${configured.origin}${url.pathname}`
  const modified = html.replace(robotsTags[0], '<meta name="robots" content="index, follow">')
    .replace(/<\/head\s*>/i, `<link rel="canonical" href="${canonical}"><meta property="og:url" content="${canonical}"></head>`)
  headers.delete('X-Robots-Tag')
  headers.delete('Content-Length')
  headers.delete('ETag')
  headers.set('Cache-Control', 'no-store')
  return new Response(modified, { status: response.status, statusText: response.statusText, headers })
}
