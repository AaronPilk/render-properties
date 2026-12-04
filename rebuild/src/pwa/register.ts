/** Register only for the member app. The worker caches a static offline notice;
 * all app documents, assets, API calls, and user data remain network-only. */
export function registerMemberServiceWorker(): void {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return
  navigator.serviceWorker.register('/member-service-worker.js', { scope: '/app/', updateViaCache: 'none' }).catch(() => {
    // Offline handling is optional. Never expose internal errors or user data.
  })
}
