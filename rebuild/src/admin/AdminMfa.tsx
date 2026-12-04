import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ShieldCheck } from 'lucide-react'
import { beginTotpEnrollment, listAdminFactors, verifyTotp, type MfaEnrollment, type MfaFactors } from './mfa'

type State = { status: 'loading' } | { status: 'choose'; factors: MfaFactors } | { status: 'setup'; enrollment: MfaEnrollment } | { status: 'error' }

export function AdminMfa({ client, onVerified, member = false }: { client: SupabaseClient; onVerified: () => void; member?: boolean }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [selected, setSelected] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    listAdminFactors(client).then(factors => {
      if (active) {
        setSelected(factors.verified[0]?.id ?? factors.pending[0]?.id ?? '')
        setState({ status: 'choose', factors })
      }
    }, () => { if (active) setState({ status: 'error' }) })
    return () => { active = false }
  }, [client, reload])

  async function start() {
    if (busy) return
    setBusy(true); setError('')
    try { const enrollment = await beginTotpEnrollment(client); setCode(''); setState({ status: 'setup', enrollment }) }
    catch { setError('We couldn’t start setup. Please try again.') }
    finally { setBusy(false) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    const factorId = state.status === 'setup' ? state.enrollment.factorId : selected
    try { await verifyTotp(client, factorId, code); setCode(''); onVerified() }
    catch { setError('We couldn’t verify that code. Check it and try again.') }
    finally { setBusy(false) }
  }
  const retry = () => { setError(''); setCode(''); setState({ status: 'loading' }); setReload(value => value + 1) }
  const factors = state.status === 'choose' ? (state.factors.verified.length ? state.factors.verified : state.factors.pending) : []
  const verifyingExisting = state.status === 'choose' && factors.length > 0
  const otherOnly = state.status === 'choose' && state.factors.otherVerified && !state.factors.verified.length

  return <section className="admin-card admin-mfa" aria-labelledby="admin-mfa-title">
    <ShieldCheck size={26}/><h2 id="admin-mfa-title">{member ? 'Set up your authenticator' : 'Secure your admin session'}</h2>
    {state.status === 'loading' && <p role="status">Checking your authenticator setup…</p>}
    {state.status === 'error' && <><p role="alert">We couldn’t check your authenticator setup.</p><button className="admin-mfa-button" onClick={retry}>Try again</button></>}
    {otherOnly && <p>Your account has another verified security method that this screen can’t verify yet. Use that method through a supported sign-in flow or contact your administrator.</p>}
    {state.status === 'choose' && !otherOnly && <>
      {state.factors.verified.length > 0 ? <p>Enter a code from your authenticator app to continue.</p> : state.factors.pending.length > 0 ? <p>Use the authenticator setup you already started, or create a new setup if you no longer have it.</p> : <p>Add an authenticator app to protect your {member ? 'account' : 'admin account'}.</p>}
      {verifyingExisting && factors.length > 1 && <label>Authenticator<select value={selected} onChange={event => setSelected(event.target.value)}>{factors.map(factor => <option value={factor.id} key={factor.id}>{factor.label}</option>)}</select></label>}
      {verifyingExisting && <MfaCodeForm code={code} setCode={setCode} busy={busy} submit={submit} />}
      {state.factors.verified.length === 0 && <><button className="admin-mfa-button" type="button" disabled={busy} onClick={start}>{busy ? 'Starting…' : state.factors.pending.length ? 'Create a new setup' : 'Set up authenticator'}</button>{state.factors.pending.length > 0 && <p className="admin-mfa-hint">Starting a new setup doesn’t remove earlier unfinished setups.</p>}</>}
    </>}
    {state.status === 'setup' && <>
      <p>Scan this code with an authenticator app, then enter the six-digit code it displays.</p>
      <p className="admin-mfa-hint">Verifying a new authenticator signs out your other sessions.</p>
      <img className="admin-mfa-qr" src={state.enrollment.qrCode} alt="Authenticator setup QR code" />
      <details className="admin-mfa-secret"><summary>Can’t scan? Show the setup key</summary><p>Enter this key in your authenticator app. Keep it private.</p><code>{state.enrollment.secret}</code></details>
      <MfaCodeForm code={code} setCode={setCode} busy={busy} submit={submit}/>
      <button className="admin-mfa-link" type="button" disabled={busy} onClick={retry}>Back to authenticator options</button>
    </>}
    {error && <p className="admin-error" role="alert">{error}</p>}
  </section>
}

function MfaCodeForm({ code, setCode, busy, submit }: { code: string; setCode: (value: string) => void; busy: boolean; submit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <form className="admin-mfa-form" onSubmit={submit}>
    <label>Six-digit code<input required type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}/></label>
    <button className="admin-mfa-button" type="submit" disabled={busy}>{busy ? 'Verifying…' : 'Verify and continue'}</button>
  </form>
}
