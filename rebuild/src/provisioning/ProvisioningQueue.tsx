import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadProvisioningQueue, markProvisioningUncertain, requestProvisioning, resolveProvisioningUncertain } from './data'
import type { ProvisioningItem, ProvisioningState } from './data'
import './provisioning.css'
const stateLabels: Record<ProvisioningState, string> = { requested: 'Requested', processing: 'Processing', active: 'Active', rejected: 'Not created', reconciliation_required: 'Needs reconciliation' }
export function ProvisioningQueue({ client }: { client: SupabaseClient | null }) {
  const [items, setItems] = useState<ProvisioningItem[] | null>(null)
  const [target, setTarget] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    let active = true
    if (client) loadProvisioningQueue(client).then(rows => { if (active) setItems(rows) }).catch(() => { if (active) { setBlocked(true); setMessage('Couldn’t load requests. An authorized admin session with multi-factor authentication is required.') } })
    return () => { active = false }
  }, [client])
  async function refresh(success = '') {
    if (!client) return
    try { setItems(await loadProvisioningQueue(client)); setBlocked(false); setMessage(success) }
    catch { setBlocked(true); setMessage('Couldn’t reload the queue. Refresh it before taking another action.') }
  }
  async function run(action: () => Promise<void>, success: string) {
    if (!client || busy || blocked) return
    setBusy(true); setMessage('')
    try { await action(); await refresh(success) }
    catch { setBlocked(true); setMessage('The action could not be confirmed. Reload the queue and check the provider before taking another action.') }
    finally { setBusy(false) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client) return
    await run(async () => { await requestProvisioning(client, target.trim()); setTarget('') }, 'Request recorded. This action does not directly create a GoHighLevel account.')
  }
  return <section className="provision-panel" aria-labelledby="provision-title"><div><p className="provision-kicker">Admin · GoHighLevel</p><h2 id="provision-title">Sub-account requests</h2><p>Record a request for one selected Render user. Account ownership and eligibility rules are still being defined.</p></div>
    {!client ? <p role="status">Requests are unavailable until the account service is configured.</p> : items === null && !message ? <p role="status">Loading requests…</p> : <>
      {items && <form className="provision-form" onSubmit={submit}><label htmlFor="provision-target">Target Render user ID</label><input id="provision-target" value={target} onChange={event => setTarget(event.target.value)} autoComplete="off" required aria-describedby="provision-help" /><p id="provision-help">This records a request; it does not directly create or invite a GoHighLevel account. A separately enabled background process may later attempt creation.</p><button type="submit" disabled={busy || blocked}>{busy ? 'Working…' : 'Record request'}</button></form>}
      {message && <p role="status" aria-live="polite">{message}</p>}
      {blocked && <button className="provision-secondary" type="button" disabled={busy} onClick={() => { setBusy(true); void refresh().finally(() => setBusy(false)) }}>Reload queue</button>}
      {items?.length === 0 && <p>No requests have been recorded.</p>}
      {items && items.length > 0 && <ul className="provision-list">{items.map(item => <li key={item.id}><div><strong>{item.display_name}</strong><p>{item.email || 'Email unavailable'}</p><p>{stateLabels[item.state]}</p>{item.provider_location_id && <p>Location ID: {item.provider_location_id}</p>}
        {(item.state === 'processing' || item.state === 'reconciliation_required') && <ReconcileControls key={`${item.id}-${item.state}`} item={item} disabled={busy || blocked} onMark={() => run(() => markProvisioningUncertain(client, item.id), 'Attempt marked uncertain. Wait at least 10 minutes before recording a confirmed outcome.')} onResolve={(resolution, locationId) => run(() => resolveProvisioningUncertain(client, item.id, resolution, locationId), 'Provider review recorded.')} />}
      </div></li>)}</ul>}
    </>}
  </section>
}

function ReconcileControls({ item, disabled, onMark, onResolve }: { item: ProvisioningItem; disabled: boolean; onMark: () => void; onResolve: (resolution: 'confirmed_created' | 'confirmed_absent', locationId: string | null) => void }) {
  const [open, setOpen] = useState(false)
  const [resolution, setResolution] = useState('')
  const [location, setLocation] = useState('')
  const [verified, setVerified] = useState(false)
  const validLocation = /^[a-zA-Z0-9_-]{1,100}$/.test(location.trim())
  if (item.state === 'processing') return <div className="provision-reconcile"><p>Only mark an interrupted attempt uncertain after it has been processing for at least 10 minutes. This does not prove a location was not created.</p><button type="button" disabled={disabled} onClick={onMark}>Mark attempt uncertain</button></div>
  return <div className="provision-reconcile"><p>Wait at least 10 minutes after the outcome became uncertain. Independently check GoHighLevel, make sure the worker cannot still make a request, and allow for provider-side delays. The waiting period alone does not prove absence.</p>
    {!open ? <button type="button" disabled={disabled} onClick={() => setOpen(true)}>Review provider outcome</button> : <form className="provision-form" onSubmit={event => { event.preventDefault(); if (!verified || disabled) return; if (resolution === 'confirmed_created' && validLocation) onResolve('confirmed_created', location.trim()); else if (resolution === 'confirmed_absent') onResolve('confirmed_absent', null) }}>
      <label htmlFor={`resolution-${item.id}`}>What did you confirm?</label>
      <select id={`resolution-${item.id}`} value={resolution} disabled={disabled} onChange={event => { setResolution(event.target.value); setVerified(false) }} required><option value="">Select an outcome</option><option value="confirmed_created">A location was created</option><option value="confirmed_absent">No location was created</option></select>
      {resolution === 'confirmed_created' && <><label htmlFor={`location-${item.id}`}>Verified GoHighLevel location ID</label><input id={`location-${item.id}`} value={location} onChange={event => { setLocation(event.target.value); setVerified(false) }} maxLength={100} required disabled={disabled} autoComplete="off" /></>}
      {resolution === 'confirmed_absent' && <p>This records the request as not created. It does not retry or requeue the request. If the result is still ambiguous, leave it unresolved.</p>}
      {resolution && <label className="provision-check"><input type="checkbox" checked={verified} disabled={disabled} onChange={event => setVerified(event.target.checked)} /> I independently verified this outcome in GoHighLevel and considered pending requests and provider delays.</label>}
      <div className="provision-actions"><button type="submit" disabled={disabled || !verified || !resolution || (resolution === 'confirmed_created' && !validLocation)}>Record confirmed outcome</button><button type="button" className="provision-secondary" disabled={disabled} onClick={() => { setOpen(false); setVerified(false) }}>Cancel</button></div>
    </form>}
  </div>
}
