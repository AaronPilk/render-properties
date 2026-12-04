/* The only cached response is a static offline notice. Never cache user data. */
const CACHE_PREFIX = 'render-offline-'
const CACHE_NAME = `${CACHE_PREFIX}v2`
const OFFLINE_PATH = '/member-offline.html'

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const offlineUrl = new URL(OFFLINE_PATH, self.location.origin).href
    const response = await fetch(new Request(offlineUrl, { credentials: 'omit', cache: 'no-store', redirect: 'error' }))
    if (!response.ok || !(response.headers.get('content-type') || '').includes('text/html')) throw new Error('Offline notice unavailable')
    const cache = await caches.open(CACHE_NAME)
    await cache.put(offlineUrl, response)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET' || request.mode !== 'navigate') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/app/')) return
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(CACHE_NAME)
    return (await cache.match(new URL(OFFLINE_PATH, self.location.origin).href)) || Response.error()
  }))
})
