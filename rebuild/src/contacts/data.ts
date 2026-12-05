import type { SupabaseClient } from '@supabase/supabase-js'
import { deduplicateDrafts } from './import.ts'
import type { ContactDraft } from './import'
export type Contact = ContactDraft & { id: string; source: string; created_at: string }
export type ContactResults = { items: Contact[]; total: number; page: number; pageSize: number }
export type Invitation = { id: string; contact_id: string; name: string; email: string | null; phone: string | null; expires_at: string; created_at: string; status: 'active' | 'used' | 'revoked' | 'expired' }
export type PreparedInvite = { id: string; token: string; expires_at: string; kind: 'share_link' | 'email_verified' }
export type InviteDetails = { inviter_name: string; expires_at: string; kind: 'share_link' | 'email_verified'; eligible: boolean }
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const failure = (error: { code?: string; message?: string } | null, fallback: string) => new Error(error?.code === '22023' && ['Contact limit reached (5000)', 'Daily invitation limit reached (100)'].includes(error.message ?? '') ? error.message : fallback)
export async function listContacts(client: SupabaseClient, query = '', page = 1): Promise<ContactResults> {
  const { data, error } = await client.rpc('list_member_contacts', { p_query: query.trim(), p_page: page, p_page_size: 25 })
  if (error || !isRecord(data) || !Array.isArray(data.items) || !Number.isInteger(data.total) || data.page !== page || data.pageSize !== 25) throw new Error('Unable to load your contacts.')
  const items = data.items.map(value => {
    if (!isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || typeof value.created_at !== 'string' || typeof value.source !== 'string' || (value.email !== null && typeof value.email !== 'string') || (value.phone !== null && typeof value.phone !== 'string')) throw new Error('Unable to load your contacts.')
    return { ...value, email: value.email ?? '', phone: value.phone ?? '' } as Contact
  })
  return { items, total: data.total as number, page, pageSize: 25 }
}
export async function importContacts(client: SupabaseClient, values: ContactDraft[], source: 'manual' | 'picker' | 'csv', progress?: (completed: number) => void): Promise<{ added: number; skipped: number }> {
  const normalized = deduplicateDrafts(values)
  let added = 0, skipped = normalized.skipped
  for (let start = 0; start < normalized.contacts.length; start += 100) {
    const { data, error } = await client.rpc('import_member_contacts', { p_contacts: normalized.contacts.slice(start, start + 100), p_source: source })
    if (error || !isRecord(data) || typeof data.added !== 'number' || typeof data.skipped !== 'number') throw failure(error, start ? `Import stopped after ${added} saved contacts. Reimporting safely skips duplicates.` : 'Unable to import contacts. Check the details and try again.')
    added += data.added; skipped += data.skipped; progress?.(Math.min(start + 100, normalized.contacts.length))
  }
  return { added, skipped }
}
export async function removeContacts(client: SupabaseClient, ids: string[]): Promise<void> {
  const { error } = await client.rpc('delete_member_contacts', { p_ids: ids })
  if (error) throw new Error('Unable to remove selected contacts.')
}
export async function prepareInvitation(client: SupabaseClient, contactId: string): Promise<PreparedInvite> {
  const { data, error } = await client.rpc('create_contact_invitation', { p_contact_id: contactId })
  if (error) throw failure(error, 'Unable to create this invitation. A realtor or lender role is required.')
  if (!isRecord(data) || typeof data.id !== 'string' || typeof data.token !== 'string' || !/^[a-f0-9]{64}$/.test(data.token) || typeof data.expires_at !== 'string' || !['share_link', 'email_verified'].includes(String(data.kind))) throw new Error('Unable to create invitation.')
  return data as PreparedInvite
}
export async function listInvitations(client: SupabaseClient): Promise<Invitation[]> {
  const { data, error } = await client.rpc('list_contact_invitations')
  if (error || !Array.isArray(data) || data.some(value => !isRecord(value) || typeof value.id !== 'string' || typeof value.name !== 'string' || typeof value.expires_at !== 'string' || !['active', 'used', 'revoked', 'expired'].includes(String(value.status)))) throw new Error('Unable to load invitations.')
  return data as Invitation[]
}
export async function revokeInvitation(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.rpc('revoke_contact_invitation', { p_id: id })
  if (error) throw new Error('Unable to revoke invitation.')
}
export async function inspectInvitation(client: SupabaseClient, token: string): Promise<InviteDetails | null> {
  const { data, error } = await client.rpc('inspect_contact_invitation', { p_token: token })
  if (error) throw new Error('Unable to check this invitation. Sign in and try again.')
  if (data === null) return null
  if (!isRecord(data) || typeof data.inviter_name !== 'string' || typeof data.expires_at !== 'string' || typeof data.eligible !== 'boolean' || !['share_link', 'email_verified'].includes(String(data.kind))) throw new Error('Unable to check this invitation.')
  return data as InviteDetails
}
export async function acceptInvitation(client: SupabaseClient, token: string): Promise<{ match_id: string; status: 'accepted' | 'pending' }> {
  const { data, error } = await client.rpc('accept_contact_invitation', { p_token: token })
  if (error || !isRecord(data) || typeof data.match_id !== 'string' || !['accepted', 'pending'].includes(String(data.status))) throw new Error('Invitation unavailable. It may have expired, been used or require a different confirmed email or professional role.')
  return data as { match_id: string; status: 'accepted' | 'pending' }
}
export function inviteLink(origin: string, token: string): string { if (!/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid invite link.'); return `${origin}/app/invite#token=${token}` }
