import type { SupabaseClient } from '@supabase/supabase-js'

export const eventLabels = {
  match_requested: 'You have a new connection request',
  match_accepted: 'Your connection request was accepted',
  message_received: 'You have a new message',
  lead_shared: 'A lead was shared with you',
  lead_access_removed: 'Your access to a lead changed',
  role_reviewed: 'Your professional access request was reviewed',
} as const
export type Notification = { id: string; event_kind: keyof typeof eventLabels; entity_id: string; created_at: string; read_at: string | null }

export async function loadNotifications(client: SupabaseClient): Promise<Notification[]> {
  const { data, error } = await client.from('member_notifications').select('id,event_kind,entity_id,created_at,read_at')
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100)
  if (error || !Array.isArray(data)) throw new Error('Unable to load notifications')
  return data.filter(row => typeof row.id === 'string' && Object.hasOwn(eventLabels, row.event_kind)) as Notification[]
}

export async function markRead(client: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await client.rpc('mark_notification_read', { notification_id: id })
  if (error || data !== true) throw new Error('Unable to update notification')
}

export function notificationDestination(event: Notification['event_kind']): string {
  if (event === 'message_received') return '/app/messages'
  if (event === 'lead_shared' || event === 'lead_access_removed') return '/app/leads'
  if (event === 'role_reviewed') return '/app/profile'
  return '/app/connections'
}
