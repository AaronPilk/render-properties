import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import worker from '../worker/index.ts'
import { guides } from '../scripts/marketing-guides.mjs'

// The stub models the behavior expected from the static asset binding; actual
// Worker integration is checked separately with a local Wrangler server.
function assetBinding() {
  return { ASSETS: { async fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/marketing/') return new Response('public page')
    if (path === '/') return new Response('workspace shell')
    if (path === '/marketing/buy-property') return new Response('buyer page')
    if (path === '/marketing/resources/lead-follow-up') return new Response('resource page')
    if (path === '/marketing/not-found') return new Response(request.method === 'HEAD' ? null : 'helpful missing page', { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    if (path === '/marketing/site.css') return new Response('style')
    return new Response('not found', { status: 404 })
  } } }
}

async function get(path, hostname = 'example.com') {
  return worker.fetch(new Request(`https://${hostname}${path}`), assetBinding())
}

test('public and workspace routes serve separate shells', async () => {
  assert.equal(await (await get('/')).text(), 'public page')
  const app = await get('/app/sign-in')
  assert.equal(await app.text(), 'workspace shell')
  assert.equal(app.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})

test('bare workspace entry redirects into the installed app scope', async () => {
  const response = await get('/app?from=welcome')
  assert.equal(response.status, 308)
  assert.equal(response.headers.get('Location'), '/app/?from=welcome')
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})

test('missing public pages remain 404', async () => {
  assert.equal((await get('/missing-page')).status, 404)
})

test('missing public navigations receive a helpful noindex page without changing asset or API errors', async () => {
  const request = path => new Request(`https://example.com${path}`, { headers: { Accept: 'text/html' } })
  const missing = await worker.fetch(request('/missing-page?name=secret'), assetBinding())
  assert.equal(missing.status, 404)
  assert.equal(missing.headers.get('X-Robots-Tag'), 'noindex, nofollow')
  assert.equal(await missing.text(), 'helpful missing page')
  const head = await worker.fetch(new Request('https://example.com/missing-page', { method: 'HEAD', headers: { Accept: 'text/html' } }), assetBinding())
  assert.equal(head.status, 404)
  assert.equal(await head.text(), '')
  for (const path of ['/media/missing.webp', '/missing.js', '/api/missing']) {
    const response = await worker.fetch(request(path), assetBinding())
    assert.equal(response.status, 404)
    assert.equal(await response.text(), 'not found')
  }
})

test('worker preview host sends noindex for public content', async () => {
  const preview = await get('/', 'render-properties-rebuild.aaron-9c3.workers.dev')
  assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow')
  assert.equal((await get('/')).headers.get('X-Robots-Tag'), 'noindex, nofollow')
})

test('internal marketing asset paths cannot become duplicate indexable pages', async () => {
  const production = {
    ...assetBinding(), SEO_ENVIRONMENT: 'production', SEO_INDEXING_ENABLED: 'true',
    SEO_CANONICAL_ORIGIN: 'https://www.render.properties', SEO_INDEXABLE_PATHS: '/',
  }
  const direct = await worker.fetch(new Request('https://www.render.properties/marketing/'), production)
  assert.equal(direct.headers.get('X-Robots-Tag'), 'noindex, nofollow')
  const preview = await get('/marketing/')
  assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})

test('public pages resolve to their own HTML rather than the app', async () => {
  assert.equal(await (await get('/buy-property')).text(), 'buyer page')
  const resource = await get('/resources/lead-follow-up')
  assert.equal(await resource.text(), 'resource page')
  assert.equal(resource.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})

test('new resource guides serve their own HTML for GET and HEAD without opting into indexing', async () => {
  const env = {
    SEO_ENVIRONMENT: 'production', SEO_INDEXING_ENABLED: 'true',
    SEO_CANONICAL_ORIGIN: 'https://www.render.properties', SEO_INDEXABLE_PATHS: '/',
    ASSETS: { async fetch(request) {
      const path = new URL(request.url).pathname
      const guide = guides.find(page => `/marketing${page.path}` === path)
      if (!guide) return new Response('missing', { status: 404 })
      const source = await readFile(new URL(`../public/marketing${guide.path}.html`, import.meta.url), 'utf8')
      return new Response(request.method === 'HEAD' ? null : source, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    } },
  }
  for (const guide of guides) {
    const source = await readFile(new URL(`../public/marketing${guide.path}.html`, import.meta.url), 'utf8')
    for (const origin of ['https://preview.workers.dev', 'https://www.render.properties']) {
      for (const method of ['GET', 'HEAD']) {
        const response = await worker.fetch(new Request(`${origin}${guide.path}`, { method }), env)
        assert.equal(response.status, 200, `${method} ${guide.path}`)
        assert.equal(response.headers.get('X-Robots-Tag'), 'noindex, nofollow', guide.path)
        assert.equal(await response.text(), method === 'HEAD' ? '' : source, guide.path)
      }
    }
  }
})

test('public inquiry routes remain unavailable until trusted controls are configured', async () => {
  assert.equal((await get('/api/inquiries/config')).status, 503)
  const post = new Request('https://example.com/api/inquiries', { method: 'POST', body: 'not consumed' })
  assert.equal((await worker.fetch(post, assetBinding())).status, 503)
  assert.equal(post.bodyUsed, false)
  assert.equal((await get('/api/inquiries')).status, 405)
})

test('worker applies canonical metadata and sitemap only for explicitly configured production', async () => {
  const html = await readFile(new URL('../public/marketing/index.html', import.meta.url), 'utf8')
  const env = {
    SEO_ENVIRONMENT: 'production', SEO_INDEXING_ENABLED: 'true',
    SEO_CANONICAL_ORIGIN: 'https://www.render.properties', SEO_INDEXABLE_PATHS: '/',
    ASSETS: { async fetch(request) {
      if (new URL(request.url).pathname !== '/marketing/') return new Response('missing', { status: 404 })
      return new Response(request.method === 'HEAD' ? null : html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    } },
  }
  const production = await worker.fetch(new Request('https://www.render.properties/?campaign=test'), env)
  assert.equal(production.headers.get('X-Robots-Tag'), null)
  assert.match(await production.text(), /rel="canonical" href="https:\/\/www\.render\.properties\/"/)
  const head = await worker.fetch(new Request('https://www.render.properties/', { method: 'HEAD' }), env)
  assert.equal(head.headers.get('X-Robots-Tag'), null)
  assert.equal(await head.text(), '')
  const sitemap = await worker.fetch(new Request('https://www.render.properties/sitemap.xml'), env)
  assert.match(await sitemap.text(), /<loc>https:\/\/www\.render\.properties\/<\/loc>/)
  const preview = await worker.fetch(new Request('https://preview.workers.dev/'), env)
  assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow')
})
