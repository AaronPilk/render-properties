import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from './client'
import { AuthContext } from './auth-context'
import type { AuthContextValue, AuthState } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(
    supabase ? { status: 'loading', session: null } : { status: 'unconfigured', session: null },
  )

  useEffect(() => {
    if (!supabase) return

    // INITIAL_SESSION supplies restored state; subsequent events keep tabs in sync.
    // Keep the callback synchronous and do not make Supabase calls from it.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setState(session ? { status: 'signed-in', session } : { status: 'signed-out', session: null })
    })

    return () => subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    ...state,
    async signIn(email, password) {
      if (!supabase) return { ok: false, message: 'Sign-in is not configured.' }
      try {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        return error
          ? { ok: false, message: 'Unable to sign in. Check your details and try again.' }
          : { ok: true }
      } catch {
        return { ok: false, message: 'Unable to connect. Please try again.' }
      }
    },
    async signOut() {
      if (!supabase) return { ok: false, message: 'Sign-in is not configured.' }
      try {
        const { error } = await supabase.auth.signOut({ scope: 'local' })
        return error ? { ok: false, message: 'Unable to sign out. Please try again.' } : { ok: true }
      } catch {
        return { ok: false, message: 'Unable to sign out. Please try again.' }
      }
    },
  }), [state])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
