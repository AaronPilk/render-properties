import { useEffect, useState, type ReactNode } from 'react'
import { AdminMfa } from '../admin/AdminMfa'
import { supabase } from './client'
import { checkAssurance, type AssuranceDecision } from './assurance'
import { useAuth } from './useAuth'
import '../admin/admin.css'
import './mfa-gate.css'

type Check = { token: string; decision: AssuranceDecision }
export function MemberMfaGate({ children }: { children: ReactNode }) {
  const auth = useAuth()
  const token = auth.session?.access_token
  const [check, setCheck] = useState<Check | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [signOutError, setSignOutError] = useState('')
  useEffect(() => {
    if (!supabase || !token) return
    let active = true
    checkAssurance(supabase, token).then(decision => { if (active) setCheck({ token, decision }) })
    return () => { active = false }
  }, [token, attempt])
  if (!token || !check || check.token !== token) return <main className="mfa-gate" role="status">Checking your account security…</main>
  if (check.decision === 'allow') return <>{children}</>
  return <main className="mfa-gate">
    <div className="mfa-gate-content">
      {check.decision === 'challenge' && supabase ? <AdminMfa member client={supabase} onVerified={() => { setCheck(null); setAttempt(value => value + 1) }} /> : <section className="admin-card mfa-gate-error" role="alert"><h1>We couldn’t verify your session</h1><p>Check your connection and try again.</p><button type="button" onClick={() => { setCheck(null); setAttempt(value => value + 1) }}>Try again</button></section>}
      <button className="mfa-gate-signout" type="button" onClick={async () => { const result = await auth.signOut(); if (!result.ok) setSignOutError(result.message) }}>Sign out</button>
      {signOutError && <p role="alert">{signOutError}</p>}
    </div>
  </main>
}
