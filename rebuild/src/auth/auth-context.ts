import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'

export type AuthState =
  | { status: 'unconfigured'; session: null }
  | { status: 'loading'; session: null }
  | { status: 'signed-out'; session: null }
  | { status: 'signed-in'; session: Session }

type AuthResult = { ok: true } | { ok: false; message: string }

export type AuthContextValue = AuthState & {
  signIn: (email: string, password: string) => Promise<AuthResult>
  signOut: () => Promise<AuthResult>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
