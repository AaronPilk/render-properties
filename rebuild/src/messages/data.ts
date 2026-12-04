import type { SupabaseClient } from '@supabase/supabase-js'

export type MessageConnection = { id: string; counterpart_name: string }
export type MemberMessage = { id: string; match_id: string; sender_id: string; content: string; created_at: string }

/** Server authorization, not these filters, determines allowed records. */
export async function loadMessageConnections(client: SupabaseClient): Promise<MessageConnection[]> {
  const result = await client.rpc('my_match_connections')
  if (result.error || !Array.isArray(result.data)) throw new Error('Unable to load conversations')
  return result.data.filter((row: { status?: unknown }) => row.status === 'accepted')
    .map((row: { id: string; counterpart_name: string }) => ({ id: row.id, counterpart_name: row.counterpart_name }))
}
export async function loadMessages(client: SupabaseClient, matchId: string): Promise<MemberMessage[]> {
  const result = await client.from('member_messages').select('id,match_id,sender_id,content,created_at')
    .eq('match_id', matchId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(100)
  if (result.error || !Array.isArray(result.data)) throw new Error('Unable to load messages')
  return (result.data as MemberMessage[]).reverse()
}
export async function sendMessage(client: SupabaseClient, matchId: string, text: string): Promise<void> {
  const content = text.trim()
  if (!matchId || !content || content.length > 4000) throw new Error('Invalid message')
  // Only the match and content are supplied. The database sets sender_id from
  // auth.uid(), checks acceptance and participation, and denies later edits.
  const result = await client.from('member_messages').insert({ match_id: matchId, content }).select('id').single()
  if (result.error || !result.data) throw new Error('Unable to confirm message delivery')
}
