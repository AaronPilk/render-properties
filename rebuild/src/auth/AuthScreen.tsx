import { useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from './useAuth'
import { initialAuthMode } from './route'
import './auth.css'

type Mode = 'sign-in' | 'sign-up' | 'forgot' | 'reset'

type Props = {
  onContinue: () => void
  onBack?: () => void
}

export function AuthScreen({ onContinue, onBack }: Props) {
  const auth = useAuth()
  // Public "Create account" links add ?start=account so visitors land on the
  // sign-up form. This only picks which form shows first.
  const [mode, setMode] = useState<Mode>(() => {
    const initial = initialAuthMode(window.location.pathname)
    return initial === 'sign-in' && new URLSearchParams(window.location.search).get('start') === 'account' ? 'sign-up' : initial
  })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function changeMode(next: Mode) {
    setMode(next)
    setPassword('')
    setConfirmation('')
    setMessage('')
    setError('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setError('')
    setMessage('')
    if ((mode === 'sign-up' || mode === 'reset') && password !== confirmation) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const result = mode === 'sign-in' ? await auth.signIn(email, password)
        : mode === 'sign-up' ? await auth.signUp(email, password)
          : mode === 'forgot' ? await auth.requestPasswordReset(email)
            : await auth.updatePassword(password)
      if (!result.ok) {
        setError(result.message)
      } else if (mode === 'sign-in') {
        setPassword('')
      } else if (mode === 'sign-up') {
        setMessage('If registration can be completed, check your email for a confirmation link.')
      } else if (mode === 'forgot') {
        setMessage('If an account exists for that email, a reset link may be sent. Check your inbox and spam folder.')
      } else if (mode === 'reset') {
        setPassword('')
        setConfirmation('')
        setMessage('Password updated. Continue to your account.')
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const title = mode === 'sign-up' ? 'Create your account'
    : mode === 'forgot' ? 'Reset your password'
      : mode === 'reset' ? 'Choose a new password' : 'Welcome back'

  return <main className="auth-screen">
    <div className="auth-shell">
    <header className="auth-topbar">
      <p className="auth-brand"><img className="auth-brand-mark" src="/media/render-mark.webp" width="36" height="36" alt="" /><span>Render <span className="auth-brand-secondary">Properties</span></span></p>
      {onBack && <button className="auth-back" type="button" onClick={onBack}>Back to Render</button>}
    </header>
    <section className="auth-card" aria-labelledby="auth-title">
      <p className="auth-eyebrow">RENDER WORKSPACE</p>
      <h1 id="auth-title" aria-live="polite">{title}</h1>
      {mode === 'sign-up' && auth.status !== 'signed-in' && <p className="auth-lede">After you confirm your email, you can build your profile and request your loan officer, agent or service professional role.</p>}
      {mode === 'sign-in' && auth.status !== 'signed-in' && <p className="auth-lede">Sign in to your profile, connections and messages.</p>}
      {auth.status === 'loading' ? <p role="status">Checking your session…</p>
        : auth.status === 'unconfigured' ? <p role="status">Account access is not configured in this environment yet.</p>
          : auth.status === 'signed-in' && (mode === 'sign-in' || mode === 'sign-up') ? <>
            <p>You’re signed in as {auth.session.user.email ?? 'your account'}.</p>
            <button className="auth-primary" type="button" onClick={onContinue}>Continue</button>
            <button className="auth-link" type="button" onClick={async () => {
              setError('')
              const result = await auth.signOut()
              if (!result.ok) setError(result.message)
            }}>Sign out</button>
          </> : <>
            {mode === 'reset' && auth.recovery !== 'ready'
              ? auth.recovery === 'waiting'
                ? <p role="status">Checking your reset link…</p>
                : <><p>We couldn’t verify this reset link. It may have expired or already been used.</p><button type="button" className="auth-link" disabled={busy} onClick={() => changeMode('forgot')}>Request a new reset link</button></>
              : mode === 'reset' && message ? null
              : <form onSubmit={submit}>
                {mode !== 'reset' && <label>Email address
                  <input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} aria-describedby={error ? 'auth-error' : undefined} required />
                </label>}
                {mode !== 'forgot' && <label>{mode === 'reset' ? 'New password' : 'Password'}
                  <input type="password" autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)} aria-describedby={error ? 'auth-error' : undefined} required />
                </label>}
                {(mode === 'sign-up' || mode === 'reset') && <label>Confirm password
                  <input type="password" autoComplete="new-password" value={confirmation} onChange={event => setConfirmation(event.target.value)} aria-describedby={error ? 'auth-error' : undefined} required />
                </label>}
                {mode === 'reset' && auth.status === 'signed-in' && <p>Change the password for the signed-in account{auth.session.user.email ? `: ${auth.session.user.email}` : ''}.</p>}
                <button className="auth-primary" type="submit" disabled={busy}>
                  {busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : mode === 'sign-up' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Update password'}
                </button>
              </form>}
            {mode === 'sign-in' ? <div className="auth-actions">
              <button type="button" className="auth-link" disabled={busy} onClick={() => changeMode('forgot')}>Forgot password?</button>
              <button type="button" className="auth-link" disabled={busy} onClick={() => changeMode('sign-up')}>Create account</button>
            </div> : <button type="button" className="auth-link" disabled={busy} onClick={() => changeMode('sign-in')}>{mode === 'sign-up' ? 'Already have an account? Sign in' : 'Back to sign in'}</button>}
          </>}
      {error && <p id="auth-error" className="auth-error" role="alert">{error}</p>}
      {message && <p className="auth-message" role="status">{message}</p>}
      {message && mode === 'reset' && <button className="auth-primary" type="button" onClick={onContinue}>Continue</button>}
    </section>
    </div>
  </main>
}
