/** Public SEO is opt-in and restricted to explicitly reviewed pages. Values
 * come from deployment configuration, never request headers or query input. */
export type SeoConfig = {
  SEO_ENVIRONMENT?: string
  SEO_INDEXING_ENABLED?: string
  SEO_CANONICAL_ORIGIN?: string
  SEO_INDEXABLE_PATHS?: string
}

const supportedOrigins = new Set(['https://www.render.properties', 'https://render.properties'])
// One allowlist is shared by the asset router and every SEO endpoint. Adding a
// route here never makes it indexable: SEO_INDEXABLE_PATHS is a separate opt-in.
export const publicPaths = new Set([
  '/', '/buy-property', '/sell-property', '/refinance-quote',
  '/realtor-register', '/lender-register', '/vendor-register',
  '/for-loan-officers', '/for-real-estate-agents', '/how-it-works',
  '/lead-management', '/professional-connections', '/territories', '/resources',
  '/about', '/contact',
  '/resources/lead-follow-up', '/resources/lender-agent-collaboration', '/resources/understanding-refinancing',
  '/resources/building-an-agent-referral-network', '/resources/responding-to-new-leads',
  '/resources/evaluating-lead-programs', '/resources/writing-a-professional-profile',
  '/resources/contact-consent-and-outreach', '/resources/working-with-service-professionals',
  '/resources/mortgage-preapproval-basics', '/resources/preparing-to-buy-a-home',
  '/resources/preparing-to-sell-a-home', '/resources/using-render-on-your-phone',
])
// Curated site imagery only; member uploads and arbitrary files remain noindex.
const publicImages = new Set([
  '/media/home-exterior.webp', '/media/home-exterior-1280.webp', '/media/home-exterior-640.webp',
  '/media/house-detail.webp', '/media/house-detail-640.webp',
  '/media/interior.webp', '/media/interior-640.webp',
  '/media/neighborhood.webp', '/media/neighborhood-640.webp',
  '/media/social-share.webp', '/media/render-mark.webp', '/media/render-mark-64.png',
  '/media/connect-handshake.webp', '/media/connect-handshake-1280.webp', '/media/connect-handshake-640.webp',
  '/media/city-aerial.webp', '/media/city-aerial-1280.webp', '/media/city-aerial-640.webp',
  '/media/agent-phone.webp', '/media/agent-phone-640.webp',
  '/media/partners-review.webp', '/media/partners-review-640.webp',
  '/media/loan-officer-desk.webp', '/media/loan-officer-desk-640.webp',
  '/media/phone-map.webp', '/media/phone-map-640.webp',
  '/media/partners-walking.webp', '/media/partners-walking-640.webp',
  '/media/homeowners-consult.webp', '/media/homeowners-consult-640.webp',
  '/media/team-meeting.webp', '/media/team-meeting-640.webp',
  '/media/workspace-desk.webp', '/media/workspace-desk-640.webp',
  '/media/render-mark-color.webp', '/media/render-mark-light.webp',
  // Round-three photography and owner-supplied logo derivatives.
  '/media/kitchen-showing.webp', '/media/kitchen-showing-1280.webp', '/media/kitchen-showing-640.webp',
  '/media/agents-walkup.webp', '/media/agents-walkup-1280.webp', '/media/agents-walkup-640.webp',
  '/media/lender-office-laugh.webp', '/media/lender-office-laugh-1280.webp', '/media/lender-office-laugh-640.webp',
  '/media/agent-vacant-home.webp', '/media/agent-vacant-home-1280.webp', '/media/agent-vacant-home-640.webp',
  '/media/cafe-three-way.webp', '/media/cafe-three-way-1280.webp', '/media/cafe-three-way-640.webp',
  '/media/mixer-handshake.webp', '/media/mixer-handshake-1280.webp', '/media/mixer-handshake-640.webp',
  '/media/reading-tablet.webp', '/media/reading-tablet-1280.webp', '/media/reading-tablet-640.webp',
  '/media/agent-car-call.webp', '/media/agent-car-call-1280.webp', '/media/agent-car-call-640.webp',
  '/media/standing-desk-review.webp', '/media/standing-desk-review-1280.webp', '/media/standing-desk-review-640.webp',
  '/media/kitchen-table-review.webp', '/media/kitchen-table-review-1280.webp', '/media/kitchen-table-review-640.webp',
  '/media/team-standup.webp', '/media/team-standup-1280.webp', '/media/team-standup-640.webp',
  '/media/front-desk-call.webp', '/media/front-desk-call-1280.webp', '/media/front-desk-call-640.webp',
  '/media/open-house-sign.webp', '/media/open-house-sign-1280.webp', '/media/open-house-sign-640.webp',
  '/media/lender-signing.webp', '/media/lender-signing-1280.webp', '/media/lender-signing-640.webp',
  '/media/movers-boxes.webp', '/media/movers-boxes-1280.webp', '/media/movers-boxes-640.webp',
  '/media/patio-coffee.webp', '/media/patio-coffee-1280.webp', '/media/patio-coffee-640.webp',
  '/media/evening-reply.webp', '/media/evening-reply-1280.webp', '/media/evening-reply-640.webp',
  '/media/report-review.webp', '/media/report-review-1280.webp', '/media/report-review-640.webp',
  '/media/headshot-session.webp', '/media/headshot-session-1280.webp', '/media/headshot-session-640.webp',
  '/media/phone-contacts.webp', '/media/phone-contacts-1280.webp', '/media/phone-contacts-640.webp',
  '/media/inspector-roofline.webp', '/media/inspector-roofline-1280.webp', '/media/inspector-roofline-640.webp',
  '/media/sidewalk-map.webp', '/media/sidewalk-map-1280.webp', '/media/sidewalk-map-640.webp',
  '/media/lender-desk-call.webp', '/media/lender-desk-call-640.webp',
  '/media/agent-lockbox.webp', '/media/agent-lockbox-640.webp',
  '/media/inspector-basement.webp', '/media/inspector-basement-640.webp',
  '/media/couple-paperwork.webp', '/media/couple-paperwork-640.webp',
  '/media/desk-notes.webp', '/media/desk-notes-640.webp',
  '/media/render-logo-light.webp', '/media/render-logo-dark.webp', '/media/render-logo-full-light.webp', '/media/render-logo-full-dark.webp',
  '/media/render-logo-mark-light.webp', '/media/render-logo-mark-dark.webp', '/media/render-logo-icon-64.png',
])
const noindex = 'noindex, nofollow'

function safeMediaPath(path: string): boolean {
  return /^\/media\/[a-z0-9/._-]+$/i.test(path) && !path.split('/').some(part => part === '.' || part === '..')
}

/** Derive structured breadcrumbs only from the generator's visible navigation. */
function breadcrumbs(html: string, currentPath: string, origin: string): object | null {
  const nav = [...html.matchAll(/<nav\b([^>]*)>([\s\S]*?)<\/nav>/gi)].find(([, attributes]) =>
    (attributes.match(/\bclass=["']([^"']+)["']/i)?.[1] ?? '').split(/\s+/).includes('breadcrumb'))?.[2]
  if (!nav) return null
  const elements = [...nav.matchAll(/<(a|span)\b([^>]*\bdata-seo-breadcrumb\b[^>]*)>([^<]*)<\/\1>/gi)]
  if (elements.length < 2) return null
  const items: object[] = []
  for (const [index, element] of elements.entries()) {
    const [, tag, attributes, rawName] = element
    const isLast = index === elements.length - 1
    const name = rawName.replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#(?:39|x27);/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').trim()
    if (!name || name.length > 160) return null
    const path = tag.toLowerCase() === 'a' ? attributes.match(/\bhref=["']([^"']+)["']/i)?.[1] : isLast && /\baria-current=["']page["']/i.test(attributes) ? currentPath : undefined
    if (!path || !publicPaths.has(path) || (isLast && path !== currentPath) || (!isLast && tag.toLowerCase() !== 'a')) return null
    items.push({ '@type': 'ListItem', position: index + 1, name, item: `${origin}${path}` })
  }
  return { '@type': 'BreadcrumbList', itemListElement: items }
}

/** Build absolute social-image URLs only from safe local media paths. */
function absoluteSocialImages(html: string, origin: string): string {
  return html.replace(/<meta\b[^>]*(?:property|name)=["'](?:og:image|twitter:image)["'][^>]*>/gi, tag => {
    const content = tag.match(/\bcontent=["']([^"']+)["']/i)?.[1]
    if (!content || !safeMediaPath(content)) return tag
    return tag.replace(content, `${origin}${content}`)
  })
}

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
export async function seoResource(request: Request, config: SeoConfig, fetchPublicPage?: (path: string) => Promise<Response>, fetchMedia?: (path: string) => Promise<Response>): Promise<Response | null> {
  const url = new URL(request.url)
  if (url.pathname !== '/robots.txt' && url.pathname !== '/sitemap.xml' && url.pathname !== '/llms.txt') return null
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
  let verified: { path: string; title: string; description: string; lastmod: string | null; image: string | null }[]
  const mediaChecks = new Map<string, Promise<boolean>>()
  try {
    const results = await Promise.all(configured.paths.map(async path => {
      const page = await fetchPublicPage(path)
      const processed = await applySeo(new Request(`${configured.origin}${path}`), config, page)
      if (processed.status !== 200 || processed.headers.has('X-Robots-Tag')) return null
      const html = await processed.text()
      // Dates are supplied by the content author, not the deployment clock.
      const date = html.match(/<meta\s+name=["']render:last-modified["']\s+content=["'](\d{4}-\d{2}-\d{2})["']\s*\/?\s*>/i)?.[1]
      const parsed = date ? new Date(`${date}T00:00:00Z`) : null
      const lastmod = parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null
      // Plain safe labels are derived from each approved page, never user input.
      const title = (html.match(/<title\b[^>]*>([^<]*)<\/title>/i)?.[1] ?? path)
        .replace(/&(?:amp|#38);/gi, '&').replace(/&(?:lt|gt|quot|#39);/gi, ' ')
        .replace(/[[\]\r\n]/g, ' ').trim().slice(0, 160) || path
      const description = (html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i)?.[1] ?? '')
        .replace(/&(?:amp|#38);/gi, '&').replace(/&(?:lt|gt|quot|#39);/gi, ' ')
        .replace(/[\r\n]/g, ' ').trim().slice(0, 320)
      let image: string | null = null
      if (url.pathname === '/sitemap.xml' && fetchMedia) {
        // The generator marks the page's visible hero image with high priority.
        const tag = html.match(/<img\b[^>]*\bfetchpriority=["']high["'][^>]*>/i)?.[0]
        const src = tag?.match(/\bsrc=["']([^"']+)["']/i)?.[1]
        const alt = tag?.match(/\balt=["']([^"']+)["']/i)?.[1]
        if (src && alt?.trim() && safeMediaPath(src) && publicImages.has(src)) {
          if (!mediaChecks.has(src)) mediaChecks.set(src, fetchMedia(src).then(asset => asset.status === 200 && /^image\/(?:png|jpeg|webp|avif)(?:\s*;|$)/i.test(asset.headers.get('Content-Type') ?? '')).catch(() => false))
          if (await mediaChecks.get(src)) image = src
        }
      }
      return { path, title, description, lastmod, image }
    }))
    verified = results.filter((page): page is { path: string; title: string; description: string; lastmod: string | null; image: string | null } => page !== null)
  } catch { return plain('', 'text/plain; charset=utf-8', 503) }
  if (url.pathname === '/llms.txt') {
    const links = verified.map(({ path, title, description }) => `- [${title}](${configured.origin}${path})${description ? `: ${description}` : ''}`).join('\n')
    const body = `# Render Properties\n\n## Public pages\n\n${links}\n`
    return plain(request.method === 'HEAD' ? '' : body, 'text/plain; charset=utf-8', 200, true)
  }
  const urls = verified.map(({ path, lastmod, image }) => `  <url><loc>${configured.origin}${path}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${image ? `<image:image><image:loc>${configured.origin}${image}</image:loc></image:image>` : ''}</url>`).join('\n')
  const imageNamespace = verified.some(page => page.image) ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : ''
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${imageNamespace}>\n${urls}\n</urlset>\n`
  return plain(request.method === 'HEAD' ? '' : body, 'application/xml; charset=utf-8', 200, true)
}

/** Apply noindex by default. A successful known production HTML template can
 * opt in only if it has the expected single preview robots tag and no existing
 * canonical metadata; otherwise keep it noindex for manual review. */
export async function applySeo(request: Request, config: SeoConfig, response: Response, fetchPublicPage?: (path: string) => Promise<Response>): Promise<Response> {
  const headers = new Headers(response.headers)
  const configured = settings(request, config)
  const url = new URL(request.url)
  // Keep sitemap imagery indexable on the opted-in canonical host, while every
  // unreviewed asset and every preview remains noindex.
  const imageCanPublish = configured && publicImages.has(url.pathname) && response.status === 200 &&
    !response.headers.has('X-Robots-Tag') && /^image\/(?:png|jpeg|webp|avif)(?:\s*;|$)/i.test(headers.get('Content-Type') ?? '') &&
    (request.method === 'GET' || request.method === 'HEAD')
  if (imageCanPublish) return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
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
  const breadcrumb = breadcrumbs(html, url.pathname, configured.origin)
  const structuredData = JSON.stringify({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': `${configured.origin}/#organization`, name: 'Render Properties', url: `${configured.origin}/` },
    { '@type': 'WebSite', '@id': `${configured.origin}/#website`, name: 'Render Properties', url: `${configured.origin}/`, publisher: { '@id': `${configured.origin}/#organization` } },
    ...(breadcrumb ? [breadcrumb] : []),
  ] }).replace(/</g, '\\u003c')
  const modified = absoluteSocialImages(html, configured.origin).replace(robotsTags[0], '<meta name="robots" content="index, follow">')
    .replace(/<\/head\s*>/i, `<link rel="canonical" href="${canonical}"><meta property="og:url" content="${canonical}"><script type="application/ld+json">${structuredData}</script></head>`)
  headers.delete('X-Robots-Tag')
  headers.delete('Content-Length')
  headers.delete('ETag')
  headers.set('Cache-Control', 'no-store')
  return new Response(modified, { status: response.status, statusText: response.statusText, headers })
}
