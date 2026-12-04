import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { registerMemberServiceWorker } from '../src/pwa/register.ts'

const root = new URL('../public/', import.meta.url)
test('manifest scopes the installed app to the member workspace and provides appropriately sized icons', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', root), 'utf8'))
  assert.equal(manifest.scope, '/app/')
  assert.equal(manifest.start_url, '/app/')
  assert.equal(manifest.display, 'standalone')
  for (const size of [192, 512]) {
    const icon = manifest.icons.find(item => item.sizes === `${size}x${size}`)
    assert.ok(icon && icon.purpose.includes('maskable'))
    const png = await readFile(new URL(icon.src.slice(1), root))
    assert.equal(png.readUInt32BE(16), size)
    assert.equal(png.readUInt32BE(20), size)
  }
})

async function workerHarness() {
  const handlers = {}
  const saved = new Map()
  const deleted = []
  const names = ['render-offline-v1', 'render-offline-v2', 'another-app-cache']
  let network = async () => new Response('Static offline notice', { headers: { 'content-type': 'text/html' } })
  const self = { location: { origin: 'https://example.test' }, addEventListener(name, fn) { handlers[name] = fn }, async skipWaiting() {}, clients: { async claim() {} } }
  const cache = { async put(key, response) { saved.set(key, await response.text()) }, async match(key) { return saved.has(key) ? new Response(saved.get(key)) : undefined } }
  const caches = { async open() { return cache }, async keys() { return names }, async delete(name) { deleted.push(name) } }
  const source = await readFile(new URL('member-service-worker.js', root), 'utf8')
  runInNewContext(source, { self, caches, URL, Request, Response, fetch: request => network(request), Promise })
  const lifecycle = async name => { let pending; handlers[name]({ waitUntil(value) { pending = value } }); await pending }
  return { handlers, saved, deleted, lifecycle, setNetwork(fn) { network = fn } }
}
test('service worker stores only the static offline notice and leaves other app caches alone', async () => {
  const worker = await workerHarness()
  let offlineRequest
  worker.setNetwork(async request => { offlineRequest = request; return new Response('Static offline notice', { headers: { 'content-type': 'text/html' } }) })
  await worker.lifecycle('install')
  assert.equal(offlineRequest.credentials, 'omit')
  assert.equal(offlineRequest.cache, 'no-store')
  assert.deepEqual([...worker.saved.keys()], ['https://example.test/member-offline.html'])
  await worker.lifecycle('activate')
  assert.deepEqual(worker.deleted, ['render-offline-v1'])
})
test('failed or non-HTML offline notices do not populate the cache', async () => {
  const worker = await workerHarness()
  worker.setNetwork(async () => new Response('not an offline page', { headers: { 'content-type': 'application/json' } }))
  await assert.rejects(worker.lifecycle('install'))
  assert.equal(worker.saved.size, 0)
})
test('workspace navigation is network-only and falls back to the generic notice on network failure', async () => {
  const worker = await workerHarness()
  await worker.lifecycle('install')
  let result
  const event = { request: { method: 'GET', mode: 'navigate', url: 'https://example.test/app/messages' }, respondWith(value) { result = value } }
  worker.setNetwork(async () => new Response('private workspace'))
  worker.handlers.fetch(event)
  assert.equal(await (await result).text(), 'private workspace')
  assert.deepEqual([...worker.saved.values()], ['Static offline notice'])
  worker.setNetwork(async () => { throw new Error('offline') })
  worker.handlers.fetch(event)
  assert.equal(await (await result).text(), 'Static offline notice')
})
test('service worker never intercepts API, cross-origin, POST or non-workspace requests', async () => {
  const worker = await workerHarness()
  for (const request of [
    { method: 'GET', mode: 'cors', url: 'https://example.test/api/inquiries' },
    { method: 'GET', mode: 'cors', url: 'https://project.supabase.co/rest/v1/leads' },
    { method: 'POST', mode: 'navigate', url: 'https://example.test/app/' },
    { method: 'GET', mode: 'navigate', url: 'https://example.test/buy-property' },
    { method: 'GET', mode: 'navigate', url: 'https://elsewhere.test/app/' },
  ]) {
    let intercepted = false
    worker.handlers.fetch({ request, respondWith() { intercepted = true } })
    assert.equal(intercepted, false)
  }
})
test('service worker registration is restricted to a secure member-app scope', async () => {
  const priorNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const calls = []
  try {
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker: { register(...args) { calls.push(args); return Promise.resolve() } } } })
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { isSecureContext: true } })
    registerMemberServiceWorker()
    assert.deepEqual(calls, [['/member-service-worker.js', { scope: '/app/', updateViaCache: 'none' }]])
    globalThis.window.isSecureContext = false
    registerMemberServiceWorker()
    assert.equal(calls.length, 1)
  } finally {
    if (priorNavigator) Object.defineProperty(globalThis, 'navigator', priorNavigator); else delete globalThis.navigator
    if (priorWindow) Object.defineProperty(globalThis, 'window', priorWindow); else delete globalThis.window
  }
})

test('offline retry reloads the current deep link without logging callback tokens', async () => {
  const html = await readFile(new URL('member-offline.html', root), 'utf8')
  assert.match(html, /<a href="" id="retry">Try again<\/a>/)
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  assert.ok(script)
  let handler, reloads = 0, prevented = false
  runInNewContext(script, {
    document: { getElementById(id) { assert.equal(id, 'retry'); return { addEventListener(type, fn) { assert.equal(type, 'click'); handler = fn } } } },
    window: { location: { reload() { reloads++ } } },
  })
  handler({ preventDefault() { prevented = true } })
  assert.equal(prevented, true)
  assert.equal(reloads, 1)
})
