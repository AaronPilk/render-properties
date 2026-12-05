import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ProfessionalSelect } from '../admin/professional-search/ProfessionalSelect'
import { parseUtcInput } from './data'
import { grantTerritoryPackage, loadTerritoryPrograms, revokeTerritoryPackage, saveRoutingPolicy, territoryRoute, type RouteResult, type RoutingPolicy, type TerritoryPackage } from './programs'

export function TerritoryPrograms({ client, onChanged }: { client: SupabaseClient; onChanged: () => void }) {
  const [policy, setPolicy] = useState<RoutingPolicy | null>(null)
  const [draftPolicy, setDraftPolicy] = useState<RoutingPolicy | null>(null)
  const [packages, setPackages] = useState<TerritoryPackage[]>([])
  const [version, setVersion] = useState(0), [busy, setBusy] = useState(false)
  const [error, setError] = useState(''), [message, setMessage] = useState('')
  const [name, setName] = useState(''), [lender, setLender] = useState(''), [zips, setZips] = useState('')
  const [start, setStart] = useState(''), [end, setEnd] = useState('')
  useEffect(() => {
    let active = true
    loadTerritoryPrograms(client).then(result => { if (active) { setPolicy(result.policy); setDraftPolicy(current => current ?? result.policy); setPackages(result.packages) } }, () => { if (active) setError('Could not load packages and routing. Try again.') })
    return () => { active = false }
  }, [client, version])
  async function change(action: () => Promise<void>, success: string) {
    if (busy) return
    setBusy(true); setError(''); setMessage('')
    try { await action(); setMessage(success); setVersion(v => v + 1); onChanged() }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save this change.') }
    finally { setBusy(false) }
  }
  function submitPackage(event: FormEvent) {
    event.preventDefault()
    const first = parseUtcInput(start), last = parseUtcInput(end)
    if (!first || !last) { setError('Enter valid UTC start and end dates.'); return }
    void change(async () => { await grantTerritoryPackage(client, name, lender, zips, first, last); setName(''); setZips('') }, 'Every ZIP in the package is reserved for this lender and date range.')
  }
  return <div className="territory-programs">
    <h3>Exclusive ZIP packages</h3>
    <p>Reserve multiple ZIPs for one lender in a single agreement. Every ZIP must be an existing exclusive territory. If any ZIP is unavailable, the whole reservation is rejected.</p>
    <p>Recording a package reserves coverage; payment collection is managed separately.</p>
    <form className="territory-form" onSubmit={submitPackage}>
      <label>Package name<input value={name} onChange={e => setName(e.target.value)} maxLength={120} required disabled={busy}/></label>
      <ProfessionalSelect client={client} value={lender} onChange={setLender} fallback={[]} role="lender" label="Package lender" required disabled={busy}/>
      <label>ZIP codes<textarea value={zips} onChange={e => setZips(e.target.value)} placeholder="30301, 30303, 30305" rows={3} maxLength={1400} required disabled={busy}/><small>Up to 200 ZIPs, separated by commas or new lines.</small></label>
      <label>Package starts (UTC)<input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} required disabled={busy}/></label>
      <label>Package ends (UTC)<input type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} required disabled={busy}/></label>
      <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Reserve package'}</button>
    </form>
    {packages.length > 0 && <><h4>Recorded packages</h4><p>Showing the latest 100 packages.</p><ul className="territories-list">{packages.map(item => <li key={item.id}><strong>{item.name} · {item.lender_name}</strong><span>{item.postal_codes.join(', ')}</span><span>{item.active_grants} of {item.total_grants} ZIP grants active now</span><span>{new Date(item.starts_at).toLocaleString(undefined, { timeZone: 'UTC' })} – {new Date(item.ends_at).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</span><button type="button" className="territory-secondary" disabled={busy} onClick={() => void change(() => revokeTerritoryPackage(client,item.id),'Package grants revoked. Existing lead ownership is retained.')}>Revoke package grants</button></li>)}</ul></>}
    <h3>ZIP lead routing</h3>
    <p>Routing uses the property or requested market ZIP recorded on the lead. A lender must have held an exclusive grant when the inquiry arrived and still hold it at routing time. Their current lender role is checked each time.</p>
    <p>Existing lead ownership stays in place. Missing ZIPs, uncovered areas, expired packages and ineligible owners remain for admin review. Consumer contact sharing still needs its separate permission.</p>
    {!policy && !error && <p role="status">Loading routing policy…</p>}
    {policy && draftPolicy && <form className="territory-form" onSubmit={event => { event.preventDefault(); void change(async () => { await saveRoutingPolicy(client,draftPolicy.enabled,draftPolicy.source_scope); setPolicy(draftPolicy) },'Routing policy saved.') }}>
      <p>Saved routing: <strong>{policy.enabled ? 'On' : 'Off'}</strong> · {policy.source_scope === 'render_inquiries' ? 'Render-generated inquiries only' : 'All new unowned leads'}</p>
      {(policy.enabled !== draftPolicy.enabled || policy.source_scope !== draftPolicy.source_scope) && <p role="status">Changes are not saved yet.</p>}
      <label className="territory-checkbox"><input type="checkbox" checked={draftPolicy.enabled} onChange={e => setDraftPolicy({...draftPolicy,enabled:e.target.checked})} disabled={busy}/> Enable routing on reviewed inquiry conversion</label>
      <label>Which leads qualify?<select value={draftPolicy.source_scope} onChange={e => setDraftPolicy({...draftPolicy,source_scope:e.target.value as RoutingPolicy['source_scope']})} disabled={busy}><option value="render_inquiries">Render-generated inquiries only</option><option value="all_unowned">All new unowned leads</option></select></label>
      <p>Reviewed inquiries route when added to the lead list. Other eligible unowned leads can be routed from Lead ownership. This setting does not retroactively move leads.</p>
      <button type="submit" disabled={busy}>Save routing policy</button>
    </form>}
    {error && <p role="alert">{error} <button type="button" onClick={() => { setError(''); setVersion(v => v + 1) }} disabled={busy}>Try again</button></p>}
    {message && <p role="status">{message}</p>}
  </div>
}

const explanations: Record<RouteResult['status'], string> = {
  ready: 'An eligible exclusive ZIP owner is available.', disabled: 'ZIP routing is off. Enable it in Territories when the package rules are confirmed.', routed: 'Lead assigned to the exclusive ZIP owner.',
  already_owned: 'This lead already has an owner. ZIP routing keeps that ownership.', outside_scope: 'This lead is outside the configured source rules.', missing_zip: 'Add or verify the lead’s five-digit property or market ZIP before routing.',
  no_active_owner: 'No exclusive owner covers both the inquiry arrival and the current time. Review this lead manually.', owner_ineligible: 'The territory holder is no longer an eligible lender. Review this lead manually.', review_required: 'This lead is no longer new and needs manual review.',
}
export function TerritoryRoute({ client, leadId, onRouted }: { client: SupabaseClient; leadId: string; onRouted: () => void }) {
  const [result, setResult] = useState<RouteResult | null>(null), [error, setError] = useState(''), [busy,setBusy] = useState(false), [version,setVersion] = useState(0)
  useEffect(() => { let active=true; territoryRoute(client,leadId).then(value => {if(active)setResult(value)},() => {if(active)setError('Could not check ZIP ownership.')}); return () => {active=false} },[client,leadId,version])
  async function route() { if(busy)return; setBusy(true);setError('');try {const value=await territoryRoute(client,leadId,true);setResult(value);if(value.status==='routed')onRouted()}catch{setError('Routing could not be confirmed. Refresh ownership before trying again.')}finally{setBusy(false)} }
  return <div className="lead-allocation-current"><h3>Exclusive ZIP owner</h3>{result ? <><p>{explanations[result.status]}</p>{result.lender_name && <p>{result.lender_name} · {result.postal_code}</p>}{result.status==='ready'&&<button type="button" disabled={busy} onClick={route}>{busy?'Routing…':'Assign to ZIP owner'}</button>}</> : !error && <p role="status">Checking territory…</p>}{error&&<p role="alert">{error} <button type="button" onClick={()=>{setError('');setVersion(v=>v+1)}}>Retry check</button></p>}</div>
}
