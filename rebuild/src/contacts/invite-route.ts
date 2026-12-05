const key = 'render.pending-contact-invitation'
const lifetime = 60 * 60 * 1000
export type InviteStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export function tokenFromHash(hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token')
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null
}
export function rememberInvite(storage: InviteStorage, hash: string, now = Date.now()): void {
  const token = tokenFromHash(hash)
  if (token) { try { storage.setItem(key, JSON.stringify({ token, savedAt: now })) } catch { /* The original link remains usable when storage is disabled. */ } }
}
export function pendingInvitePath(storage: InviteStorage, now = Date.now()): string | null {
  try {
    const saved = JSON.parse(storage.getItem(key) ?? 'null')
    if (!saved || typeof saved.savedAt !== 'number' || saved.savedAt > now || now - saved.savedAt > lifetime || typeof saved.token !== 'string' || !/^[a-f0-9]{64}$/.test(saved.token)) { storage.removeItem(key); return null }
    return `/app/invite#token=${saved.token}`
  } catch { return null }
}
export function clearPendingInvite(storage: InviteStorage): void { try { storage.removeItem(key) } catch { /* No persistent fallback for bearer tokens. */ } }
