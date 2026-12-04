import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { AdminMfa } from '../admin/AdminMfa'
import { listAdminFactors, type MfaFactors } from '../admin/mfa'
import { createReauthenticationClient } from '../auth/client'
import { changePassword, signOutOtherSessions } from './data'
import '../admin/admin.css'
import './account-security.css'

/**
 * The host enables MFA setup only after sign-in verification is enforced on
 * both UI and server. A UI flag cannot protect direct API clients.
 */
export function AccountSecurity({ client, mfaEnforced = false }: {
  client: SupabaseClient
  mfaEnforced?: boolean
}) {
  const [factors, setFactors] = useState<MfaFactors | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [reload, setReload] = useState(0)
  const [setup, setSetup] = useState(false)
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    listAdminFactors(client).then(result => {
      if (active) { setFactors(result); setLoadError(false) }
    }, () => { if (active) setLoadError(true) })
    return () => { active = false }
  }, [client, reload])

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError(''); setMessage('')
    if (password !== confirmation) { setError('The new passwords do not match.'); return }
    setBusy(true)
    try {
      await changePassword(client, createReauthenticationClient(), current, password)
      setCurrent(''); setPassword(''); setConfirmation('')
      setMessage('Password updated.')
    } catch { setError('Password could not be changed. Check your current password and try again.') }
    finally { setBusy(false) }
  }

  async function signOutOthers() {
    if (busy) return
    setError(''); setMessage(''); setBusy(true)
    try {
      await signOutOtherSessions(client)
      setMessage('Other sessions were signed out. Existing access tokens can remain valid briefly.')
    } catch { setError('Unable to sign out other sessions. Please try again.') }
    finally { setBusy(false) }
  }

  const verified = !!factors && (factors.verified.length > 0 || factors.otherVerified)
  return <section className="account-security" aria-labelledby="account-security-title">
    <header><span className="account-security-icon"><ShieldCheck size={19}/></span><div><p>ACCOUNT</p><h2 id="account-security-title">Security</h2></div></header>
    <div className="account-security-block">
      <h3>Authenticator</h3>
      {loadError ? <p role="alert">We couldn’t check your security methods.</p> : !factors ? <p role="status">Checking your security methods…</p> : <p>{verified ? 'An authenticator is registered.' : 'No verified authenticator is registered.'}</p>}
      {mfaEnforced ? <button type="button" onClick={() => setSetup(value => !value)}>{setup ? 'Close setup' : verified ? 'Verify authenticator' : 'Set up authenticator'}</button> : <p>Authenticator setup will be available when sign-in verification is ready.</p>}
      {setup && mfaEnforced && <AdminMfa client={client} member onVerified={() => { setSetup(false); setReload(value => value + 1); setMessage('Authenticator verified.') }} />}
    </div>
    <div className="account-security-block">
      <h3><LockKeyhole size={17}/> Password</h3>
      <form onSubmit={submitPassword}>
        <label>Current password<input type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} required /></label>
        <label>New password<input type="password" autoComplete="new-password" minLength={12} value={password} onChange={e => setPassword(e.target.value)} required /></label>
        <label>Confirm new password<input type="password" autoComplete="new-password" minLength={12} value={confirmation} onChange={e => setConfirmation(e.target.value)} required /></label>
        <button type="submit" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
      </form>
    </div>
    <div className="account-security-block">
      <h3>Other sessions</h3><p>Sign out sessions on your other devices. You’ll stay signed in here.</p>
      <button type="button" disabled={busy} onClick={signOutOthers}>Sign out other devices</button>
    </div>
    {message && <p className="account-security-message" role="status">{message}</p>}
    {error && <p className="account-security-error" role="alert">{error}</p>}
  </section>
}
