import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadAccessOptions } from '../admin/lead-access/data'
import type { Professional } from '../admin/lead-access/data'
import { ProfessionalSelect } from '../admin/professional-search/ProfessionalSelect'
import { createTerritory, grantTerritory, loadMemberTerritories, loadTerritories, loadTerritoryGrants, revokeTerritory } from './data'
import type { MemberTerritory, Territory, TerritoryGrant } from './data'
import './territories.css'
import { TerritoryPrograms } from './TerritoryPrograms'

type Load<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; value: T }
function time(value: string) { const d = new Date(value); return Number.isNaN(d.getTime()) ? 'Unavailable' : new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(d) + ' UTC' }
const description = 'Your territory grants define ZIP coverage and dates. Routing follows the administrator’s active policy; recording a grant does not collect a payment.'

export function MemberTerritories({ client }: { client: SupabaseClient }) {
  const [state, setState] = useState<Load<MemberTerritory[]>>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    loadMemberTerritories(client).then(value => { if (active) setState({ kind: 'ready', value }) }, () => { if (active) setState({ kind: 'error' }) })
    return () => { active = false }
  }, [client, revision])
  return <section className="territories" aria-labelledby="member-territories-title"><p className="territories-eyebrow">ACCOUNT</p><h2 id="member-territories-title">Territories</h2><p>{description}</p>
    <p>Showing up to 100 territories.</p>
    {state.kind === 'loading' && <p role="status">Loading territories…</p>}
    {state.kind === 'error' && <><p role="alert">Couldn’t load your territories.</p><button type="button" onClick={() => { setState({ kind: 'loading' }); setRevision(n => n + 1) }}>Try again</button></>}
    {state.kind === 'ready' && state.value.length === 0 && <p>No territories are currently recorded for your account.</p>}
    {state.kind === 'ready' && state.value.length > 0 && <ul className="territories-list">{state.value.map((item, i) => <li key={`${item.postal_code}-${item.starts_at}-${i}`}><strong>{item.name} · {item.postal_code}</strong><span>{item.exclusive ? 'Exclusive' : 'Nonexclusive'} · {time(item.starts_at)} – {time(item.ends_at)}</span></li>)}</ul>}
  </section>
}

export function AdminTerritories({ client }: { client: SupabaseClient }) {
  const [territories, setTerritories] = useState<Load<Territory[]>>({ kind: 'loading' })
  const [lenders, setLenders] = useState<Load<Professional[]>>({ kind: 'loading' })
  const [version, setVersion] = useState(0)
  const [search, setSearch] = useState('')
  const [searchDraft, setSearchDraft] = useState('')
  const [postal, setPostal] = useState('')
  const [name, setName] = useState('')
  const [exclusive, setExclusive] = useState(false)
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null)
  useEffect(() => {
    let active = true
    loadTerritories(client, search).then(value => { if (active) setTerritories({ kind: 'ready', value }) }, () => { if (active) setTerritories({ kind: 'error' }) })
    loadAccessOptions(client).then(value => { if (active) setLenders({ kind: 'ready', value: value.professionals.filter(p => p.roles.includes('lender')) }) }, () => { if (active) setLenders({ kind: 'error' }) })
    return () => { active = false }
  }, [client, version, search])
  function searchTerritories(event: FormEvent) {
    event.preventDefault()
    if (searchDraft && !/^\d{1,5}$/.test(searchDraft)) return
    setSelected(''); setTerritories({ kind: 'loading' }); setSearch(searchDraft); setVersion(n => n + 1)
  }
  async function create(event: FormEvent) {
    event.preventDefault(); if (busy) return
    setBusy(true); setFeedback(null)
    try { await createTerritory(client, postal, name, exclusive); setPostal(''); setName(''); setExclusive(false); setFeedback({ type:'success', message:'Territory created.' }); setVersion(n => n + 1) }
    catch { setFeedback({ type:'error', message:'Couldn’t create the territory. Check the ZIP code and name and try again.' }) }
    finally { setBusy(false) }
  }
  return <section className="territories" aria-labelledby="admin-territories-title"><p className="territories-eyebrow">ADMINISTRATION</p><h2 id="admin-territories-title">Territories</h2><p>{description}</p><p>Exclusive territories prevent overlapping grants to different lenders. Overlapping grants to the same lender are also rejected. Adjacent time periods are allowed. All grant dates and times below are UTC.</p>
    {territories.kind === 'error' || lenders.kind === 'error' ? <><p role="alert">Couldn’t load territory options.</p><button type="button" onClick={() => { setTerritories({kind:'loading'}); setLenders({kind:'loading'}); setVersion(n => n + 1) }}>Try again</button></> : null}
    <TerritoryPrograms client={client} onChanged={() => setVersion(n => n + 1)} /><h3>Create a territory</h3><form className="territory-form" onSubmit={create}>
      <label>ZIP code<input inputMode="numeric" pattern="[0-9]{5}" maxLength={5} value={postal} onChange={e => setPostal(e.target.value)} required disabled={busy} /></label>
      <label>Territory name<input maxLength={120} value={name} onChange={e => setName(e.target.value)} required disabled={busy} /></label>
      <label className="territory-checkbox"><input type="checkbox" checked={exclusive} onChange={e => setExclusive(e.target.checked)} disabled={busy} /> Exclusive</label>
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Create territory'}</button>
    </form>
    <h3>Manage grants</h3>
    <p>Showing up to 100 territories. Search by ZIP code or its first digits to narrow the results.</p>
    <form className="territory-form" onSubmit={searchTerritories}><label>Search by ZIP code<input inputMode="numeric" pattern="[0-9]{1,5}" maxLength={5} value={searchDraft} onChange={event => setSearchDraft(event.target.value)} disabled={busy} /></label><button type="submit" disabled={busy}>Search territories</button></form>
    {territories.kind === 'loading' && <p role="status">Loading territories…</p>}
    {territories.kind === 'ready' && territories.value.length === 0 && <p>{search ? 'No territories match this ZIP search.' : 'No territories created yet.'}</p>}
    {territories.kind === 'ready' && territories.value.length > 0 && <label className="territory-select">Select a territory<select value={selected} disabled={busy} onChange={e => setSelected(e.target.value)}><option value="">Choose a territory</option>{territories.value.map(t => <option value={t.id} key={t.id}>{t.name} · {t.postal_code} · {t.exclusive ? 'Exclusive' : 'Nonexclusive'}</option>)}</select></label>}
    {selected && <TerritoryGrants key={selected} client={client} territory={selected} lenders={lenders} />}
    {feedback && <p role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.message}</p>}
  </section>
}

function TerritoryGrants({ client, territory, lenders }: { client: SupabaseClient; territory: string; lenders: Load<Professional[]> }) {
  const [state, setState] = useState<Load<TerritoryGrant[]>>({kind:'loading'})
  const [revision, setRevision] = useState(0)
  const [lender, setLender] = useState(''), [start, setStart] = useState(''), [end, setEnd] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type:'error'|'success'; message:string } | null>(null)
  useEffect(() => {
    let active = true
    loadTerritoryGrants(client, territory).then(value => { if (active) setState({kind:'ready', value}) }, () => { if (active) setState({kind:'error'}) })
    return () => { active = false }
  }, [client, territory, revision])
  async function grant(event: FormEvent) {
    event.preventDefault(); if (busy) return
    setBusy(true); setFeedback(null)
    try { await grantTerritory(client, territory, lender, start, end); setLender(''); setStart(''); setEnd(''); setFeedback({type:'success',message:'Territory grant recorded.'}); setRevision(n => n + 1) }
    catch { setFeedback({type:'error',message:'Couldn’t record the grant. Check the UTC dates, lender, and existing overlapping grants.'}) }
    finally { setBusy(false) }
  }
  async function revoke(id: string) {
    if (busy) return
    setBusy(true); setFeedback(null)
    try { await revokeTerritory(client, id); setFeedback({type:'success',message:'Territory grant revoked.'}); setRevision(n => n + 1) }
    catch { setFeedback({type:'error',message:'Couldn’t revoke this grant. Please try again.'}) }
    finally { setBusy(false) }
  }
  return <div className="territory-detail"><h4>Recorded grants</h4><p>Showing up to 100 recent grants.</p>
    {state.kind === 'loading' && <p role="status">Loading grants…</p>}
    {state.kind === 'error' && <><p role="alert">Couldn’t load grants.</p><button type="button" onClick={() => { setState({kind:'loading'}); setRevision(n => n + 1) }}>Try again</button></>}
    {state.kind === 'ready' && state.value.length === 0 && <p>No grants recorded for this territory.</p>}
    {state.kind === 'ready' && state.value.length > 0 && <ul className="territories-list">{state.value.map(item => <li key={item.id}><strong>{item.display_name}</strong><span>{time(item.starts_at)} – {time(item.ends_at)}</span><span>{item.revoked_at ? `Revoked ${time(item.revoked_at)}` : 'Not revoked'}</span>{!item.revoked_at && <button className="territory-secondary" type="button" disabled={busy} onClick={() => revoke(item.id)}>Revoke grant</button>}</li>)}</ul>}
    <h4>Record a grant</h4>
    <p>Search lenders by name or email. The initial list shows up to 100 professionals.</p>
    {lenders.kind === 'loading' && <p role="status">Loading lenders…</p>}
    {lenders.kind === 'error' && <p>Couldn’t load lenders. Use the retry above.</p>}
    {lenders.kind === 'ready' && <form className="territory-form" onSubmit={grant}>
      <ProfessionalSelect client={client} value={lender} onChange={setLender} role="lender" fallback={lenders.value} label="Lender" disabled={busy} required />
      <label>Start date and time (UTC)<input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} disabled={busy} required /></label>
      <label>End date and time (UTC)<input type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} disabled={busy} required /></label>
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Record grant'}</button>
    </form>}
    {feedback && <p role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.message}</p>}
  </div>
}
