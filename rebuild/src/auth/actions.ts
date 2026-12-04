import type { SupabaseClient } from '@supabase/supabase-js'

type Result = { ok: true } | { ok: false; message: string }
const noConnection: Result = { ok: false, message: 'Unable to connect. Please try again.' }

// The only credential supplied to this browser client is the public key.
export function createAuthActions(client: SupabaseClient | null, origin: string, recoveryReady: boolean) {
  return {
    async signIn(email: string, password: string): Promise<Result> {
      if (!client) return { ok: false, message: 'Sign-in is not configured.' }
      try {
        const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password })
        return error || !data.session
          ? { ok: false, message: 'Unable to sign in. Check your details and try again.' }
          : { ok: true }
      } catch { return noConnection }
    },
    async signUp(email: string, password: string): Promise<Result> {
      if (!client) return { ok: false, message: 'Registration is not configured.' }
      try {
        const { error } = await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: `${origin}/app/auth/confirm` } })
        return error ? { ok: false, message: 'Unable to complete registration. Please try again.' } : { ok: true }
      } catch { return noConnection }
    },
    async requestPasswordReset(email: string): Promise<Result> {
      if (!client) return { ok: false, message: 'Password recovery is not configured.' }
      try {
        const { error } = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${origin}/app/auth/reset-password` })
        return error ? { ok: false, message: 'Unable to request a reset. Please try again.' } : { ok: true }
      } catch { return noConnection }
    },
    async updatePassword(password: string): Promise<Result> {
      if (!client || !recoveryReady) return { ok: false, message: 'Request a new password reset link to continue.' }
      try {
        const { data, error } = await client.auth.updateUser({ password })
        return error || !data.user ? { ok: false, message: 'Unable to update your password. Please request a new link or try again.' } : { ok: true }
      } catch { return noConnection }
    },
    async signOut(): Promise<Result> {
      if (!client) return { ok: false, message: 'Sign-in is not configured.' }
      try {
        const { error } = await client.auth.signOut({ scope: 'local' })
        return error ? { ok: false, message: 'Unable to sign out. Please try again.' } : { ok: true }
      } catch { return noConnection }
    },
  }
}
