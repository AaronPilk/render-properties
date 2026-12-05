import type { SupabaseClient } from '@supabase/supabase-js'

export function webPushAvailable(): boolean {
  return window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}
export function isIosBrowser(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}
export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}
export function decodePublicKey(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]{87}$/.test(value)) throw new Error('Push notifications are not configured.')
  const raw = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '=')
  if (raw.length !== 65 || raw.charCodeAt(0) !== 4) throw new Error('Push notifications are not configured.')
  return Uint8Array.from(raw, c => c.charCodeAt(0))
}
/** A missing registration or subscription is an unregistered device. */
export async function getDeviceState(client: SupabaseClient): Promise<boolean> {
  const worker = await navigator.serviceWorker.getRegistration('/app/')
  if (!worker?.active) return false
  const subscription = await worker.pushManager.getSubscription()
  if (!subscription) return false
  const { data, error } = await client.rpc('push_device_enabled', { p_endpoint: subscription.endpoint })
  if (error || typeof data !== 'boolean') throw new Error('Unable to check notification settings.')
  return data
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/app/')
  const worker = existing?.active ? existing : await navigator.serviceWorker.register('/member-service-worker.js', { scope: '/app/', updateViaCache: 'none' })
  if (worker.active) return worker
  await new Promise<void>((resolve, reject) => {
    let observed: ServiceWorker | null = null
    const cleanup = () => { clearTimeout(timer); worker.removeEventListener('updatefound', check); observed?.removeEventListener('statechange', check) }
    const fail = () => { cleanup(); reject(new Error('The app is still getting ready. Please refresh and try again.')) }
    const check = () => {
      if (worker.active) { cleanup(); resolve(); return }
      const next = worker.installing || worker.waiting
      if (next !== observed) { observed?.removeEventListener('statechange', check); observed = next; observed?.addEventListener('statechange', check) }
      if (observed?.state === 'redundant') fail()
    }
    const timer = setTimeout(fail, 10000)
    worker.addEventListener('updatefound', check)
    check()
  })
  return worker
}
export async function enableDevice(client: SupabaseClient, publicKey: string): Promise<void> {
  // The caller obtains permission from the click gesture before asynchronous operations.
  const worker = await registration()
  const key = decodePublicKey(publicKey)
  const existing = await worker.pushManager.getSubscription()
  if (existing?.options?.applicationServerKey) {
    const saved = new Uint8Array(existing.options.applicationServerKey)
    if (saved.length !== key.length || saved.some((value, index) => value !== key[index])) throw new Error('This device uses an older notification key. Disable notifications in your browser and try again.')
  }
  const subscription = existing || await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  const json = subscription.toJSON()
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error('The browser did not provide a valid subscription.')
  const expiration = json.expirationTime ? new Date(json.expirationTime).toISOString() : null
  const { error } = await client.rpc('enroll_push_device', { p_endpoint: json.endpoint, p_p256dh: json.keys.p256dh, p_auth: json.keys.auth, p_expiration: expiration })
  if (error) throw new Error('Unable to register this device. It may already belong to another Render account.')
}
export async function disableDevice(client: SupabaseClient): Promise<void> {
  const worker = await navigator.serviceWorker.getRegistration('/app/')
  if (!worker?.active) return
  const subscription = await worker.pushManager.getSubscription()
  if (!subscription) return
  const { error } = await client.rpc('unenroll_push_device', { p_endpoint: subscription.endpoint })
  if (error) throw new Error('Unable to disable this device. Please try again.')
  if (!await subscription.unsubscribe()) throw new Error('The server is disabled, but the browser could not clear its subscription.')
}
