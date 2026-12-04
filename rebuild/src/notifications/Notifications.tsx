import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { eventLabels, loadNotifications, markRead, notificationDestination, type Notification } from './data'

export function Notifications({ client }: { client: SupabaseClient }) {
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const refresh = useCallback(async () => {
    setLoading(true); setError('')
    try { setItems(await loadNotifications(client)) } catch { setError('Notifications could not be loaded. Please try again.') }
    finally { setLoading(false) }
  }, [client])
  useEffect(() => { let active = true; loadNotifications(client).then(data => { if (active) setItems(data) }, () => { if (active) setError('Notifications could not be loaded. Please try again.') }).finally(() => { if (active) setLoading(false) }); return () => { active = false } }, [client])
  return <section className="workspace-card" aria-label="Notifications">
    <h2>Updates for you</h2><p>Connection requests, messages, and lead activity.</p>
    <button type="button" className="workspace-primary" disabled={loading || pending !== null} onClick={refresh}>{loading ? 'Loading…' : 'Refresh'}</button>
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {!loading && !error && items.length === 0 && <p>You’re all caught up. Updates will appear here as your work progresses.</p>}
    <div className="workspace-list">{items.map(item => <article key={item.id}><div><strong>{!item.read_at && <span aria-label="Unread">● </span>}{eventLabels[item.event_kind]}</strong><p>{new Date(item.created_at).toLocaleString()}</p><a href={notificationDestination(item.event_kind)}>Open {item.event_kind === 'message_received' ? 'messages' : item.event_kind.startsWith('lead_') ? 'leads' : item.event_kind === 'role_reviewed' ? 'profile' : 'connections'}</a></div>{!item.read_at && <button type="button" disabled={pending !== null} onClick={async () => {
      setPending(item.id); setError('')
      try { await markRead(client, item.id); setItems(current => current.map(row => row.id === item.id ? { ...row, read_at: new Date().toISOString() } : row)) }
      catch { setError('That update could not be marked as read. Please try again.') }
      finally { setPending(null) }
    }}>{pending === item.id ? 'Saving…' : 'Mark read'}</button>}</article>)}</div>
    {items.length === 100 && <p>Showing the latest 100 updates.</p>}
  </section>
}
