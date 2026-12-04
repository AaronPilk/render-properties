import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { RecoveryState } from './recovery'

export type AuthState =
  | { status: 'unconfigured'; session: null }
  | { status: 'loading'; session: null }
  | { status: 'signed-out'; session: null }
  | { status: 'signed-in'; session: Session }

type AuthResult = { ok: true } | { ok: false; message: string }

export type AuthContextValue = AuthState & {
  recovery: RecoveryState
  signIn: (email: string, password: string) => Promise<AuthResult>
  signUp: (email: string, password: string) => Promise<AuthResult>
  requestPasswordReset: (email: string) => Promise<AuthResult>
  updatePassword: (password: string) => Promise<AuthResult>
  signOut: () => Promise<AuthResult>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
