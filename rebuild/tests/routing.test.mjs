import test from 'node:test'
import assert from 'node:assert/strict'
import worker from '../worker/index.ts'

// The stub models the behavior expected from the static asset binding; actual
// Worker integration is checked separately with a local Wrangler server.
function assetBinding() {
  return { ASSETS: { async fetch(request) {
    const path = new URL(request.url).pathname
    if (path === '/marketing/') return new Response('public page')
    if (path === '/') return new Response('workspace shell')
    if (path === '/marketing/buy-property') return new Response('buyer page')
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

test('missing public pages remain 404', async () => {
  assert.equal((await get('/missing-page')).status, 404)
})

test('worker preview host sends noindex for public content', async () => {
  const preview = await get('/', 'render-properties-rebuild.aaron-9c3.workers.dev')
  assert.equal(preview.headers.get('X-Robots-Tag'), 'noindex, nofollow')
  assert.equal((await get('/')).headers.get('X-Robots-Tag'), null)
})

test('public pages resolve to their own HTML rather than the app', async () => {
  assert.equal(await (await get('/buy-property')).text(), 'buyer page')
})
