import type { SupabaseClient } from '@supabase/supabase-js'

export type AssuranceDecision = 'allow' | 'challenge' | 'error'

/** A null or unexpected response is never considered permission. */
export function decideAssurance(currentLevel: unknown, nextLevel: unknown): AssuranceDecision {
  if (currentLevel === 'aal2' && nextLevel === 'aal2') return 'allow'
  if (currentLevel === 'aal1' && nextLevel === 'aal1') return 'allow'
  if (currentLevel === 'aal1' && nextLevel === 'aal2') return 'challenge'
  return 'error'
}

/** A token forces the SDK to fetch the user's current verified factors. */
export async function checkAssurance(client: SupabaseClient, token: string): Promise<AssuranceDecision> {
  if (!token) return 'error'
  try {
    const { data, error } = await client.auth.mfa.getAuthenticatorAssuranceLevel(token)
    return error || !data ? 'error' : decideAssurance(data.currentLevel, data.nextLevel)
  } catch { return 'error' }
}
