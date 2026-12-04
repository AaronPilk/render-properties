import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { applySeo, seoResource } from '../worker/seo.ts'

const liveOrigin = 'https://www.render.properties'
const prod = { SEO_ENVIRONMENT: 'production', SEO_INDEXING_ENABLED: 'true', SEO_CANONICAL_ORIGIN: liveOrigin, SEO_INDEXABLE_PATHS: '/,/buy-property,/sell-property,/refinance-quote,/realtor-register,/lender-register,/vendor-register' }
const req = (url, init) => new Request(url, init)
const html = body => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } })
const template = '<html><head><title>Example</title><meta name="robots" content="noindex, nofollow"></head><body>Content</body></html>'

test('all preview and staging hosts stay noindex even with production configuration', async () => {
  for (const origin of ['https://render-properties-rebuild.aaron-9c3.workers.dev', 'https://staging.render.properties', 'https://other.example', 'http://www.render.properties']) {
    const request = req(`${origin}/`)
    const response = await applySeo(request, prod, html(template))
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
    assert.match(await response.text(), /noindex, nofollow/)
    assert.equal((await seoResource(req(`${origin}/sitemap.xml`), prod)).status, 404)
    assert.doesNotMatch(await (await seoResource(req(`${origin}/robots.txt`), prod)).text(), /Sitemap:/)
  }
})
test('indexing requires explicit trusted production, enablement, origin and approved paths', async () => {
  const request = req(`${liveOrigin}/`)
  for (const config of [{}, { ...prod, SEO_ENVIRONMENT: 'staging' }, { ...prod, SEO_INDEXING_ENABLED: 'false' }, { ...prod, SEO_CANONICAL_ORIGIN: 'https://staging.render.properties' }, { ...prod, SEO_INDEXABLE_PATHS: '/' + ',/app/' }, { ...prod, SEO_INDEXABLE_PATHS: '' }, { ...prod, SEO_INDEXABLE_PATHS: '/,/' }]) {
    const response = await applySeo(request, config, html(template))
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow')
  }
})
test('canonical HTML is bound to the verified origin and fixed path, never query or spoofed forwarded host', async () => {
  const request = req(`${liveOrigin}/buy-property?next=https%3A%2F%2Fevil.example`, { headers: { 'x-forwarded-host': 'evil.example', host: 'evil.example' } })
  const result = await applySeo(request, prod, html(template))
  const output = await result.text()
  assert.equal(result.headers.get('x-robots-tag'), null)
  assert.match(output, /<meta name="robots" content="index, follow">/)
  assert.ok(output.includes(`<link rel="canonical" href="${liveOrigin}/buy-property">`))
  assert.ok(output.includes(`<meta property="og:url" content="${liveOrigin}/buy-property">`))
  assert.doesNotMatch(output, /evil\.example/)
  assert.equal(result.headers.get('cache-control'), 'no-store')
})
test('production HEAD verifies the same template as GET and returns the same index headers without a body', async () => {
  const path = '/buy-property'
  const getRequest = req(`${liveOrigin}${path}`)
  const headRequest = req(`${liveOrigin}${path}?campaign=test`, { method: 'HEAD' })
  const getResponse = await applySeo(getRequest, prod, html(template))
  let fetchedPath
  const headResponse = await applySeo(headRequest, prod, new Response(null, { headers: { 'content-type': 'text/html; charset=utf-8' } }), async target => { fetchedPath = target; return html(template) })
  assert.equal(fetchedPath, path)
  assert.equal(headResponse.status, getResponse.status)
  for (const header of ['x-robots-tag', 'content-type', 'cache-control']) assert.equal(headResponse.headers.get(header), getResponse.headers.get(header))
  assert.equal(await headResponse.text(), '')
})
test('HEAD fails closed if validation is unavailable and previews do not fetch an extra template', async () => {
  const head = req(`${liveOrigin}/`, { method: 'HEAD' })
  const asset = () => new Response(null, { headers: { 'content-type': 'text/html' } })
  assert.equal((await applySeo(head, prod, asset())).headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal((await applySeo(head, prod, asset(), async () => { throw new Error('unavailable') })).headers.get('x-robots-tag'), 'noindex, nofollow')
  let fetched = false
  const preview = req('https://staging.render.properties/', { method: 'HEAD' })
  const result = await applySeo(preview, prod, asset(), async () => { fetched = true; return html(template) })
  assert.equal(result.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal(fetched, false)
})
test('only explicitly allowed, valid HTML templates can lose noindex', async () => {
  const cases = [
    [`${liveOrigin}/app/`, html(template)],
    [`${liveOrigin}/unknown`, html(template)],
    [`${liveOrigin}/`, new Response('missing', { status: 404, headers: { 'content-type': 'text/html' } })],
    [`${liveOrigin}/`, new Response('not html', { headers: { 'content-type': 'text/plain' } })],
    [`${liveOrigin}/`, html('<html><head></head><body>No robots tag</body></html>')],
    [`${liveOrigin}/`, new Response(template, { headers: { 'content-type': 'text/html', 'x-robots-tag': 'noindex' } })],
    [`${liveOrigin}/`, new Response(template, { headers: { 'content-type': 'text/html', 'content-encoding': 'gzip' } })],
    [`${liveOrigin}/`, html(template.replace('</head>', '<link rel="canonical" href="https://evil.example"></head>'))],
    [`${liveOrigin}/`, html(template.replace('</head>', '<meta name="robots" content="noindex, nofollow"></head>'))],
  ]
  for (const [url, response] of cases) assert.equal((await applySeo(req(url), prod, response)).headers.get('x-robots-tag'), 'noindex, nofollow')
})
test('production robots and sitemap contain only explicitly approved canonical pages', async () => {
  const config = { ...prod, SEO_INDEXABLE_PATHS: '/,/buy-property' }
  const robots = await (await seoResource(req(`${liveOrigin}/robots.txt`), config)).text()
  assert.match(robots, /Disallow:\n/)
  assert.ok(robots.includes(`Sitemap: ${liveOrigin}/sitemap.xml`))
  const response = await seoResource(req(`${liveOrigin}/sitemap.xml`), config, async () => html(template))
  const sitemap = await response.text()
  assert.match(response.headers.get('content-type'), /application\/xml/)
  assert.ok(sitemap.includes(`<loc>${liveOrigin}/</loc>`))
  assert.ok(sitemap.includes(`<loc>${liveOrigin}/buy-property</loc>`))
  assert.doesNotMatch(sitemap, /sell-property|\/app\/|workers\.dev/)
})
test('sitemap omits missing or unready templates and fails closed on asset errors', async () => {
  const config = { ...prod, SEO_INDEXABLE_PATHS: '/,/buy-property,/sell-property' }
  const request = req(`${liveOrigin}/sitemap.xml`)
  const response = await seoResource(request, config, async path => path === '/' ? html(template) : path === '/buy-property' ? new Response('missing', { status: 404 }) : html('<html><head></head></html>'))
  const result = await response.text()
  assert.ok(result.includes(`<loc>${liveOrigin}/</loc>`))
  assert.doesNotMatch(result, /buy-property|sell-property/)
  assert.equal((await seoResource(request, config)).status, 503)
  assert.equal((await seoResource(request, config, async () => { throw new Error('asset fetch failed') })).status, 503)
})
test('each current public template supports the strict production metadata transform', async () => {
  const pages = [['/', 'index'], ['/buy-property', 'buy-property'], ['/sell-property', 'sell-property'], ['/refinance-quote', 'refinance-quote'], ['/realtor-register', 'realtor-register'], ['/lender-register', 'lender-register'], ['/vendor-register', 'vendor-register']]
  for (const [path, file] of pages) {
    const source = await readFile(new URL(`../public/marketing/${file}.html`, import.meta.url), 'utf8')
    const response = await applySeo(req(`${liveOrigin}${path}`), prod, html(source))
    assert.equal(response.headers.get('x-robots-tag'), null, path)
    const result = await response.text()
    assert.ok(result.includes(`<link rel="canonical" href="${liveOrigin}${path}">`), path)
  }
})
