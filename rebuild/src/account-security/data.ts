import type { SupabaseClient } from '@supabase/supabase-js'

// Auth's server-side current-password setting protects direct API clients too.
// The separate client verifies the current password without altering this session.
export async function changePassword(client: SupabaseClient, verifier: SupabaseClient | null, currentPassword: string, newPassword: string): Promise<void> {
  if (!currentPassword || newPassword.length < 12) throw new Error('Check your passwords.')
  if (!verifier) throw new Error('Password verification is unavailable.')
  const user = await client.auth.getUser()
  if (user.error || !user.data.user?.email) throw new Error('Unable to verify your account.')
  const verified = await verifier.auth.signInWithPassword({ email: user.data.user.email, password: currentPassword })
  if (verified.error || verified.data.user?.id !== user.data.user.id) throw new Error('Unable to verify your current password.')
  // Delete the temporary session immediately; never log or persist it.
  await verifier.auth.signOut({ scope: 'local' })
  const { error } = await client.auth.updateUser({ current_password: currentPassword, password: newPassword })
  if (error) throw new Error('Password could not be changed. Check your current password and try again.')
}

export async function signOutOtherSessions(client: SupabaseClient): Promise<void> {
  const { error } = await client.auth.signOut({ scope: 'others' })
  if (error) throw new Error('Unable to sign out other sessions.')
}
