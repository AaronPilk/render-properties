import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadMarkets, loadRegistrations, money, newRegistration, normalizeRegistration, PROFESSIONAL_ATTESTATION, saveRegistration } from './data'
import type { Market, ProfessionalRole, Registration, RegistrationDraft } from './data'
import './marketplace.css'

function RegistrationForm({ client, markets, saved, role, onSaved }: { client: SupabaseClient; markets: Market[]; saved?: Registration; role: ProfessionalRole; onSaved: () => void }) {
  const [draft, setDraft] = useState<RegistrationDraft>(() => saved ? { ...saved, expectedVersion: saved.version, attested: false } : newRegistration(role))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  function update<K extends keyof RegistrationDraft>(key: K, value: RegistrationDraft[K]) {
    setDraft(current => ({ ...current, [key]: value, attested: key === 'attested' ? Boolean(value) : false }))
    setError(''); setConfirmed(false)
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || uncertain) return
    try { normalizeRegistration(draft) } catch (failure) { setError(failure instanceof Error ? failure.message : 'Check your professional details.'); return }
    setBusy(true); setError('')
    try { await saveRegistration(client, draft); setConfirmed(true); setDraft(current => ({ ...current, attested: false })); onSaved() }
    catch { setError('We could not confirm this save. Reload your saved details before trying again.'); setUncertain(true) }
    finally { setBusy(false) }
  }
  const unavailable = draft.marketIds.filter(id => !markets.some(market => market.id === id))
  return <form className="marketplace-form" onSubmit={submit}>
    <fieldset disabled={busy || uncertain}><legend>Your {role === 'lender' ? 'mortgage' : 'real estate'} credentials</legend>
      <div className="marketplace-grid">
        {role === 'realtor' ? <label>Real estate license number<input required maxLength={80} value={draft.licenseNumber} onChange={e => update('licenseNumber', e.target.value)} /></label> : <>
          <label>NMLS ID<input required inputMode="numeric" pattern="[0-9]+" maxLength={12} value={draft.nmlsId} onChange={e => update('nmlsId', e.target.value)} /></label>
          <label>Mortgage registration type<select value={draft.mortgageLicensingKind ?? 'state_licensed'} onChange={e => update('mortgageLicensingKind', e.target.value as RegistrationDraft['mortgageLicensingKind'])}><option value="state_licensed">State-licensed mortgage professional</option><option value="federally_registered">Federally registered bank employee</option></select></label>
        </>}
        {(role === 'realtor' || draft.mortgageLicensingKind === 'state_licensed') && <label>License state<input required maxLength={2} pattern="[A-Za-z]{2}" placeholder="FL" autoComplete="address-level1" value={draft.licenseState} onChange={e => update('licenseState', e.target.value.toUpperCase())} /></label>}
        {role === 'lender' && draft.mortgageLicensingKind === 'federally_registered' && <label>Federally chartered bank employer<input required maxLength={160} autoComplete="organization" value={draft.federallyCharteredEmployer} onChange={e => update('federallyCharteredEmployer', e.target.value)} /></label>}
      </div>
      {role === 'lender' && draft.mortgageLicensingKind === 'federally_registered' && <p className="marketplace-hint">Provide your NMLS ID even if your bank employment exempts you from state licensing.</p>}
    </fieldset>
    <fieldset disabled={busy || uncertain}><legend>Markets you are authorized to serve</legend>
      <p>Select each market you serve. Markets can include more than one state; confirm your authorization for the areas where you work.</p>
      <div className="marketplace-choices">{markets.map(market => <label key={market.id}><input type="checkbox" checked={draft.marketIds.includes(market.id)} onChange={e => update('marketIds', e.target.checked ? [...draft.marketIds, market.id] : draft.marketIds.filter(id => id !== market.id))} /><span>{market.name}<small>{market.timeZone.replaceAll('_', ' ')}</small></span></label>)}</div>
      {!markets.length && <p>Markets are being prepared. You can save your credentials now and select your markets when they become available.</p>}
      {unavailable.length > 0 && <div className="marketplace-note"><p>{unavailable.length} previously selected market{unavailable.length === 1 ? ' is' : 's are'} currently unavailable for new leads. Your saved selection is retained.</p><button type="button" className="marketplace-secondary" onClick={() => update('marketIds', draft.marketIds.filter(id => !unavailable.includes(id)))}>Remove unavailable markets</button></div>}
      <label className="marketplace-attestation"><input required type="checkbox" checked={draft.attested} onChange={e => update('attested', e.target.checked)} /><span>{PROFESSIONAL_ATTESTATION}</span></label>
      <p className="marketplace-hint">Your credentials are self-reported. Saving them does not mean Render has independently verified your license. These details are also required to receive a free Realtor handoff.</p>
    </fieldset>
    {error && <p role="alert" className="marketplace-error">{error}</p>}
    {confirmed && <p role="status" className="marketplace-notice">Your professional details were saved.</p>}
    <div className="marketplace-actions"><button type="submit" disabled={busy || uncertain}>{busy ? 'Saving…' : 'Save professional details'}</button>{uncertain && <button className="marketplace-secondary" type="button" onClick={onSaved}>Reload saved details</button>}</div>
    {saved && <p className="marketplace-hint">Last attested {new Date(saved.attestedAt).toLocaleDateString()}.</p>}
  </form>
}

export function MemberMarkets({ client, onRoleSaved }: { client: SupabaseClient; onRoleSaved?: () => void }) {
  const [role, setRole] = useState<ProfessionalRole>('lender')
  const [state, setState] = useState<{ markets: Market[]; registrations: Registration[] } | null>(null)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  const [notice, setNotice] = useState('')
  const registrationTitle = useRef<HTMLHeadingElement>(null)
  const restoreFocus = useRef(false)
  useEffect(() => {
    let active = true
    Promise.all([loadMarkets(client), loadRegistrations(client)]).then(([markets, registrations]) => { if (active) {
      setState({ markets, registrations })
      if (restoreFocus.current) requestAnimationFrame(() => { if (active) registrationTitle.current?.focus({ preventScroll: true }) })
    } }, () => { if (active) setError(true) })
    return () => { active = false }
  }, [client, reload])
  const refresh = () => { restoreFocus.current = true; setError(false); setState(null); setReload(n => n + 1) }
  if (error) return <section className="marketplace-panel" role="alert"><h2>Markets are temporarily unavailable</h2><p>Your existing profile and leads are still available. Try loading markets again.</p><button type="button" onClick={refresh}>Try again</button></section>
  if (!state) return <div className="marketplace-panel" role="status">Loading markets and your professional details…</div>
  const saved = state.registrations.find(item => item.role === role)
  return <div className="marketplace-stack">
    <section className="marketplace-panel"><p className="marketplace-kicker">WORK WHERE YOU ARE AUTHORIZED</p><h2>Your markets</h2><p>Choose the markets where you work. Loan officers and Realtors share one lead rotation in each market. No exclusive ZIP codes or territories.</p>
      <div className="marketplace-offers">{state.markets.map(market => <article key={market.id}><h3>{market.name}</h3><dl><div><dt>Loan officer lead</dt><dd>{money(market.loPriceCents)}</dd></div><div><dt>Realtor lead</dt><dd>{money(market.realtorPriceCents)}</dd></div><div><dt>Minimum purchase</dt><dd>{money(market.minimumPurchaseCents)}</dd></div></dl><p>Planned calling and texting hours: {market.opensAt}–{market.closesAt} · {market.timeZone.replaceAll('_', ' ')}. Forms will be accepted around the clock when intake opens.</p></article>)}</div>
      {!state.markets.length && <p>No markets are open for selection yet. Markets across the country can be added as demand develops.</p>}
      <div className="marketplace-note"><strong>Lead purchasing is not open yet.</strong><p>You can complete your professional details now. Purchases will always require your approval; there are no automatic top-ups.</p></div>
    </section>
    <section className="marketplace-panel" aria-labelledby="marketplace-registration-title"><h2 ref={registrationTitle} tabIndex={-1} id="marketplace-registration-title">Professional setup</h2><p>Register for free with your professional details and a declaration of where you can work.</p>
      <label className="marketplace-role">I am registering as<select value={role} onChange={e => { setRole(e.target.value as ProfessionalRole); setNotice('') }}><option value="lender">Loan officer</option><option value="realtor">Realtor</option></select></label>
      {notice && <p role="status" className="marketplace-notice">{notice}</p>}
      <RegistrationForm key={`${role}-${reload}`} client={client} markets={state.markets} saved={saved} role={role} onSaved={() => { setNotice('Your latest saved professional details are shown below.'); refresh(); onRoleSaved?.() }} />
    </section>
  </div>
}
