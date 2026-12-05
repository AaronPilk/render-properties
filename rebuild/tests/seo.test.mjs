import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { applySeo, publicPaths, seoResource } from '../worker/seo.ts'
import { pages } from '../scripts/marketing-content.mjs'

const liveOrigin = 'https://www.render.properties'
const prod = { SEO_ENVIRONMENT: 'production', SEO_INDEXING_ENABLED: 'true', SEO_CANONICAL_ORIGIN: liveOrigin, SEO_INDEXABLE_PATHS: '/,/buy-property,/sell-property,/refinance-quote,/realtor-register,/lender-register,/vendor-register' }
const req = (url, init) => new Request(url, init)
const html = body => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } })
const template = '<html><head><title>Example</title><meta name="robots" content="noindex, nofollow"></head><body>Content</body></html>'

test('marketing route registry matches the generator without exposing member paths', () => {
  assert.deepEqual([...publicPaths].sort(), ['/', ...pages.map(page => page.path)].sort())
  assert.ok([...publicPaths].every(path => !path.startsWith('/app') && !path.startsWith('/api')))
})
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
test('sitemap uses only valid author-supplied modification dates', async () => {
  const config = { ...prod, SEO_INDEXABLE_PATHS: '/,/buy-property,/sell-property' }
  const pages = {
    '/': template.replace('</head>', '<meta name="render:last-modified" content="2026-11-03"></head>'),
    '/buy-property': template.replace('</head>', '<meta name="render:last-modified" content="2026-02-30"></head>'),
    '/sell-property': template,
  }
  const result = await (await seoResource(req(`${liveOrigin}/sitemap.xml`), config, async path => html(pages[path]))).text()
  assert.equal((result.match(/<lastmod>/g) ?? []).length, 1)
  assert.match(result, /<lastmod>2026-11-03<\/lastmod>/)
})
test('sitemap includes only visible, verified local hero images', async () => {
  const config = { ...prod, SEO_INDEXABLE_PATHS: '/,/buy-property,/sell-property' }
  const sources = {
    '/': template.replace('Content', '<img src="/media/home-exterior.webp" alt="A home" fetchpriority="high">'),
    '/buy-property': template.replace('Content', '<img src="/media/home-exterior.webp" alt="A home" fetchpriority="high">'),
    '/sell-property': template.replace('Content', '<img src="/media/../private.webp" alt="Bad" fetchpriority="high">'),
  }
  const fetched = []
  const fetchMedia = async path => { fetched.push(path); return new Response(null, { headers: { 'content-type': 'image/webp' } }) }
  const sitemap = await (await seoResource(req(`${liveOrigin}/sitemap.xml`), config, async path => html(sources[path]), fetchMedia)).text()
  assert.deepEqual(fetched, ['/media/home-exterior.webp'])
  assert.equal((sitemap.match(/<image:loc>/g) ?? []).length, 2)
  assert.ok(sitemap.includes(`<image:loc>${liveOrigin}/media/home-exterior.webp</image:loc>`))
  assert.doesNotMatch(sitemap, /private\.webp/)
  const missing = await (await seoResource(req(`${liveOrigin}/sitemap.xml`), config, async path => html(sources[path]), async () => new Response(null, { status: 404 }))).text()
  assert.doesNotMatch(missing, /<image:loc>/)
  assert.equal((missing.match(/<loc>/g) ?? []).length, 3)
})

test('current public hero images are available to an explicitly opted-in sitemap but stay noindex on preview', async () => {
  // This is an isolated configuration fixture, not a change to deployment settings.
  const config = { ...prod, SEO_INDEXABLE_PATHS: [...publicPaths].join(',') }
  const heroes = new Map()
  const fetchPage = async path => {
    const file = path === '/' ? 'index' : path.slice(1)
    const source = await readFile(new URL(`../public/marketing/${file}.html`, import.meta.url), 'utf8')
    const tag = source.match(/<img\b[^>]*\bfetchpriority="high"[^>]*>/i)?.[0]
    const image = tag?.match(/\bsrc="([^"]+)"/i)?.[1]
    assert.ok(image?.startsWith('/media/'), `${path} has a local visible hero`)
    heroes.set(path, image)
    return html(source)
  }
  const fetchImage = async path => {
    const bytes = await readFile(new URL(`../public${path}`, import.meta.url))
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF', path)
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP', path)
    return new Response(bytes, { headers: { 'Content-Type': 'image/webp' } })
  }
  const response = await seoResource(req(`${liveOrigin}/sitemap.xml`), config, fetchPage, fetchImage)
  assert.equal(response.status, 200)
  const sitemap = await response.text()
  assert.equal((sitemap.match(/<image:loc>/g) ?? []).length, publicPaths.size)
  const entries = sitemap.match(/<url>[\s\S]*?<\/url>/g) ?? []
  for (const [path, image] of heroes) {
    const entry = entries.find(value => value.includes(`<loc>${liveOrigin}${path}</loc>`))
    assert.ok(entry?.includes(`<image:loc>${liveOrigin}${image}</image:loc>`), path)
    const preview = await applySeo(req(`https://preview.workers.dev${image}`), config, await fetchImage(image))
    assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow', image)
  }
  const previewSitemap = await seoResource(req('https://preview.workers.dev/sitemap.xml'), config, fetchPage, fetchImage)
  assert.equal(previewSitemap.status, 404)
})
test('only reviewed sitemap images are indexable on the configured production host', async () => {
  const image = () => new Response('image', { headers: { 'content-type': 'image/webp' } })
  assert.equal((await applySeo(req(`${liveOrigin}/media/home-exterior.webp`), prod, image())).headers.get('x-robots-tag'), null)
  for (const path of ['/media/unknown.webp', '/media/private.webp']) {
    assert.equal((await applySeo(req(`${liveOrigin}${path}`), prod, image())).headers.get('x-robots-tag'), 'noindex, nofollow')
  }
  for (const path of ['/media/home-exterior-640.webp', '/media/social-share.webp', '/media/render-mark-64.png']) {
    const contentType = path.endsWith('.png') ? 'image/png' : 'image/webp'
    const response = await applySeo(req(`${liveOrigin}${path}`), prod, new Response(null, { headers: { 'content-type': contentType } }))
    assert.equal(response.headers.get('x-robots-tag'), null, path)
  }
  assert.equal((await applySeo(req('https://preview.workers.dev/media/home-exterior.webp'), prod, image())).headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal((await applySeo(req(`${liveOrigin}/media/home-exterior.webp`), prod, html(template))).headers.get('x-robots-tag'), 'noindex, nofollow')
})
test('llms guide contains only reviewed, indexable pages and is absent on preview', async () => {
  const config = { ...prod, SEO_INDEXABLE_PATHS: '/,/buy-property' }
  const guidePage = template.replace('</head>', '<meta name="description" content="A useful description"></head>')
  const response = await seoResource(req(`${liveOrigin}/llms.txt`), config, async path => path === '/' ? html(guidePage) : html('<html><head></head></html>'))
  const content = await response.text()
  assert.match(content, /# Render Properties/)
  assert.ok(content.includes(`[Example](${liveOrigin}/): A useful description`))
  assert.doesNotMatch(content, /buy-property|\/app\/|workers\.dev/)
  const preview = await seoResource(req('https://staging.render.properties/llms.txt'), config)
  assert.equal(preview.status, 404)
  assert.equal(preview.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal((await seoResource(req(`${liveOrigin}/llms.txt`), config)).status, 503)
})
test('production structured data uses only the selected canonical origin', async () => {
  const output = await (await applySeo(req(`${liveOrigin}/buy-property?test=1`), prod, html(template))).text()
  const json = [...output.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].at(-1)?.[1]
  const data = JSON.parse(json)
  assert.equal(data['@context'], 'https://schema.org')
  assert.deepEqual(data['@graph'].map(item => item['@type']), ['Organization', 'WebSite'])
  assert.equal(data['@graph'][0].url, `${liveOrigin}/`)
  assert.ok(!json.includes('test=1'))
  const preview = await (await applySeo(req('https://staging.render.properties/'), prod, html(template))).text()
  assert.doesNotMatch(preview, /"@type":"Organization"/)
})
test('visible breadcrumbs and safe social images use absolute verified production URLs', async () => {
  const path = '/resources/lead-follow-up'
  const config = { ...prod, SEO_INDEXABLE_PATHS: `/,/resources,${path}` }
  const breadcrumb = '<nav class="breadcrumb wrap" aria-label="Breadcrumb"><a data-seo-breadcrumb href="/">Home</a><a data-seo-breadcrumb href="/resources">Resources</a><span data-seo-breadcrumb aria-current="page">Lead &amp; follow-up</span></nav>'
  const source = template.replace('</head>', '<meta property="og:image" content="/media/share.jpg"><meta name="twitter:image" content="/media/share.jpg"></head>').replace('Content', breadcrumb)
  const output = await (await applySeo(req(`${liveOrigin}${path}`), config, html(source))).text()
  assert.ok(output.includes(`content="${liveOrigin}/media/share.jpg"`))
  const json = [...output.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].at(-1)?.[1]
  const data = JSON.parse(json)
  const crumbs = data['@graph'].find(item => item['@type'] === 'BreadcrumbList').itemListElement
  assert.deepEqual(crumbs.map(item => [item.name, item.item]), [['Home', `${liveOrigin}/`], ['Resources', `${liveOrigin}/resources`], ['Lead & follow-up', `${liveOrigin}${path}`]])
  const unsafe = source.replace('href="/resources"', 'href="//evil.example"').replaceAll('/media/share.jpg', '/media/../secret.jpg')
  const result = await (await applySeo(req(`${liveOrigin}${path}`), config, html(unsafe))).text()
  assert.doesNotMatch(result, /"@type":"BreadcrumbList"/)
  assert.doesNotMatch(result, /https:\/\/www\.render\.properties\/media\/\.\./)
})
test('each generated public template supports the production metadata transform', async () => {
  const config = { ...prod, SEO_INDEXABLE_PATHS: [...publicPaths].join(',') }
  for (const path of publicPaths) {
    const file = path === '/' ? 'index' : path.slice(1)
    const source = await readFile(new URL(`../public/marketing/${file}.html`, import.meta.url), 'utf8')
    const preview = await applySeo(req(`https://preview.workers.dev${path}`), config, html(source))
    assert.equal(preview.headers.get('x-robots-tag'), 'noindex, nofollow', path)
    const previewHtml = await preview.text()
    assert.doesNotMatch(previewHtml, /<link\b[^>]*rel=["']canonical["']/i, path)
    assert.doesNotMatch(previewHtml, /<meta\b[^>]*property=["']og:url["']/i, path)
    const response = await applySeo(req(`${liveOrigin}${path}`), config, html(source))
    assert.equal(response.headers.get('x-robots-tag'), null, path)
    const result = await response.text()
    assert.ok(result.includes(`<link rel="canonical" href="${liveOrigin}${path}">`), path)
    assert.ok(result.includes(`property="og:image" content="${liveOrigin}/media/`), path)
    const scripts = [...result.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)].map(match => JSON.parse(match[1]))
    const graph = scripts.find(script => script['@graph'])['@graph']
    if (path !== '/') assert.ok(graph.some(item => item['@type'] === 'BreadcrumbList'), path)
  }
})
