import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { supabase } from './client'
import { AuthContext } from './auth-context'
import type { AuthContextValue, AuthState } from './auth-context'
import { createAuthActions } from './actions'
import { recoveryAfterEvent } from './recovery'
import type { RecoveryState } from './recovery'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(
    supabase ? { status: 'loading', session: null } : { status: 'unconfigured', session: null },
  )
  const [recovery, setRecovery] = useState<RecoveryState>('waiting')

  useEffect(() => {
    if (!supabase) return
    let recoveryTimer: ReturnType<typeof setTimeout> | undefined

    // The SDK delivers the recovered session and then PASSWORD_RECOVERY. A prior
    // signed-in session must never be mistaken for a valid password reset link.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setState(session ? { status: 'signed-in', session } : { status: 'signed-out', session: null })
      setRecovery(previous => recoveryAfterEvent(previous, event, !!session))
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
        clearTimeout(recoveryTimer)
        recoveryTimer = setTimeout(() => setRecovery(previous => previous === 'waiting' ? 'unavailable' : previous), 3000)
      }
    })

    return () => { clearTimeout(recoveryTimer); subscription.unsubscribe() }
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    ...state,
    recovery,
    ...createAuthActions(supabase, window.location.origin, recovery === 'ready' && state.status === 'signed-in'),
  }), [state, recovery])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
