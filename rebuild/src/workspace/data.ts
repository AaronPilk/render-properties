import type { SupabaseClient } from '@supabase/supabase-js'

export type Profile = { user_id: string; display_name: string | null; first_name: string | null; last_name: string | null; bio: string | null }
export type Lead = { id: string; lead_type: string; status: string; city: string | null; state: string | null; created_at: string }
export type Match = { id: string; requester_id: string; recipient_id: string; status: string; created_at: string }
export type WorkspaceData = { profile: Profile | null; roles: string[]; leads: Lead[]; matches: Match[] }

/** The signed-in session is sent by the SDK. The database, not this query,
 * must enforce which records each user is allowed to see. */
export async function loadWorkspace(client: SupabaseClient, userId: string): Promise<WorkspaceData> {
  const [profile, roles, leads, matches] = await Promise.all([
    client.from('profiles').select('user_id,display_name,first_name,last_name,bio').eq('user_id', userId).maybeSingle(),
    client.from('user_roles').select('role').eq('user_id', userId),
    client.from('leads').select('id,lead_type,status,city,state,created_at').order('created_at', { ascending: false }).limit(50),
    client.from('matches').select('id,requester_id,recipient_id,status,created_at').order('created_at', { ascending: false }).limit(50),
  ])
  if (profile.error || roles.error || leads.error || matches.error) throw new Error('Unable to load your workspace.')
  return {
    profile: profile.data as Profile | null,
    roles: (roles.data ?? []).map((row: { role: string }) => row.role),
    leads: (leads.data ?? []) as Lead[],
    matches: (matches.data ?? []) as Match[],
  }
}

export async function saveProfile(client: SupabaseClient, userId: string, exists: boolean, fields: { display_name: string; first_name: string; last_name: string; bio: string }): Promise<void> {
  const values = {
    display_name: fields.display_name.trim() || null,
    first_name: fields.first_name.trim() || null,
    last_name: fields.last_name.trim() || null,
    bio: fields.bio.trim() || null,
  }
  const result = exists
    ? await client.from('profiles').update(values).eq('user_id', userId).select('user_id').maybeSingle()
    : await client.from('profiles').insert({ user_id: userId, ...values }).select('user_id').maybeSingle()
  if (result.error || !result.data) throw new Error('Unable to save your profile.')
}
