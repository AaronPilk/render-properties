import { useState, type FormEvent } from 'react'
import { useAuth } from './useAuth'
import './sign-in.css'

export function SignIn() {
  const auth = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const result = await auth.signIn(email, password)
    setBusy(false)
    if (!result.ok) setError(result.message)
    else setPassword('')
  }

  return <main className="sign-in-page">
    <a className="sign-in-home" href="/">← Back to Render</a>
    <section className="sign-in-card" aria-labelledby="sign-in-title">
      <img src="/render-logo.png" className="sign-in-brand" alt="Render Properties" />
      <p className="sign-in-eyebrow">RENDER WORKSPACE</p>
      <h1 id="sign-in-title">Welcome back.</h1>
      {auth.status === 'unconfigured' ? <div className="sign-in-notice"><strong>Sign-in is being set up.</strong><p>Account access isn’t available in this preview yet. Explore the workspace while we build it.</p><a href="/app/">Explore workspace →</a></div> : auth.status === 'loading' ? <p role="status">Checking your session…</p> : auth.status === 'signed-in' ? <div className="sign-in-notice"><strong>Signed in.</strong><p>Your account is connected. The workspace is still a design preview with sample content.</p><a href="/app/">Open workspace →</a><button type="button" onClick={async () => { const result = await auth.signOut(); if (!result.ok) setError(result.message) }}>Sign out</button>{error && <p role="alert">{error}</p>}</div> : <>
        <p className="sign-in-subtitle">Sign in to your Render account.</p>
        <form onSubmit={submit}>
          <label>Email address<input type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
          {error && <p className="sign-in-error" role="alert">{error}</p>}
          <button className="sign-in-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="sign-in-note">This environment is under development. Please use a designated test account.</p>
      </>}
    </section>
  </main>
}
