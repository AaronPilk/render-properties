import type { SupabaseClient } from '@supabase/supabase-js'

export type Candidate = { user_id: string; display_name: string; role: string }
export type Connection = { id: string; counterpart_id: string; counterpart_name: string; direction: 'sent' | 'received'; status: string; created_at: string }
export type MatchingData = { discoverable: boolean; candidates: Candidate[]; connections: Connection[] }

// The server derives the acting user from auth.uid() and enforces every action.
export async function loadMatching(client: SupabaseClient, userId: string): Promise<MatchingData> {
  const [preferences, candidates, connections] = await Promise.all([
    client.from('matching_preferences').select('discoverable').eq('user_id', userId).maybeSingle(),
    client.rpc('match_candidates'),
    client.rpc('my_match_connections'),
  ])
  if (preferences.error || candidates.error || connections.error) throw new Error('Unable to load connections.')
  return { discoverable: preferences.data?.discoverable === true, candidates: (candidates.data ?? []) as Candidate[], connections: (connections.data ?? []) as Connection[] }
}
export async function setDiscoverable(client: SupabaseClient, userId: string, discoverable: boolean): Promise<void> {
  // Only the owner may change discoverable; clients have no UPDATE privilege
  // on user_id. A normal upsert would try to update that protected column.
  const update = () => client.from('matching_preferences').update({ discoverable }).eq('user_id', userId).select('user_id').maybeSingle()
  const updated = await update()
  if (updated.error) throw new Error('Unable to update directory visibility.')
  if (updated.data) return

  const inserted = await client.from('matching_preferences').insert({ user_id: userId, discoverable }).select('user_id').maybeSingle()
  if (!inserted.error && inserted.data) return
  // Another session can create the row between our update and insert. Retry
  // the scoped update once; all other errors fail closed.
  if (inserted.error?.code === '23505') {
    const retry = await update()
    if (!retry.error && retry.data) return
  }
  throw new Error('Unable to update directory visibility.')
}
export async function requestMatch(client: SupabaseClient, target: string): Promise<void> {
  const { data, error } = await client.rpc('request_match', { target })
  if (error || !data) throw new Error('Unable to request a connection.')
}
export async function respondToMatch(client: SupabaseClient, matchId: string, decision: 'accepted' | 'declined'): Promise<void> {
  const { error } = await client.rpc('respond_to_match', { match_id: matchId, decision })
  if (error) throw new Error('Unable to update this connection.')
}
export async function endConnection(client: SupabaseClient, matchId: string, action: 'cancel' | 'disconnect'): Promise<void> {
  if (!matchId || !['cancel', 'disconnect'].includes(action)) throw new Error('Invalid connection action.')
  const { error } = await client.rpc('end_connection', { match_id: matchId, action })
  if (error) throw new Error('Unable to update this connection.')
}
