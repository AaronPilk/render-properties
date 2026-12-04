import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadProvisioningQueue, requestProvisioning } from './data'
import type { ProvisioningItem, ProvisioningState } from './data'
import './provisioning.css'
const stateLabels: Record<ProvisioningState, string> = { requested: 'Requested', processing: 'Processing', active: 'Active', rejected: 'Not created', reconciliation_required: 'Needs reconciliation' }
export function ProvisioningQueue({ client }: { client: SupabaseClient | null }) {
  const [items, setItems] = useState<ProvisioningItem[] | null>(null)
  const [target, setTarget] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    if (client) loadProvisioningQueue(client).then(rows => { if (active) setItems(rows) }).catch(() => { if (active) setMessage('An authorized admin session with multi-factor authentication is required.') })
    return () => { active = false }
  }, [client])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || busy) return
    setBusy(true); setMessage('')
    try {
      await requestProvisioning(client, target.trim())
      setTarget(''); setItems(null)
      try { setItems(await loadProvisioningQueue(client)); setMessage('Request recorded. No GoHighLevel account was created.') }
      catch { setMessage('Request recorded. Refresh to view the queue.') }
    } catch { setItems(null); setMessage('The request could not be confirmed. Refresh the queue before trying again.') }
    finally { setBusy(false) }
  }
  return <section className="provision-panel" aria-labelledby="provision-title"><div><p className="provision-kicker">Admin · GoHighLevel</p><h2 id="provision-title">Sub-account requests</h2><p>Record a request for one selected Render user. Account ownership and eligibility rules are still being defined.</p></div>
    {!client ? <p role="status">Requests are unavailable until the account service is configured.</p> : items === null && !message ? <p role="status">Loading requests…</p> : <>
      {items && <form className="provision-form" onSubmit={submit}><label htmlFor="provision-target">Target Render user ID</label><input id="provision-target" value={target} onChange={event => setTarget(event.target.value)} autoComplete="off" required aria-describedby="provision-help" /><p id="provision-help">This creates a manual queue record only; it does not create or invite a GoHighLevel account.</p><button type="submit" disabled={busy}>{busy ? 'Recording…' : 'Record request'}</button></form>}
      {message && <p role="status" aria-live="polite">{message}</p>}
      {items?.length === 0 && <p>No requests have been recorded.</p>}
      {items && items.length > 0 && <ul className="provision-list">{items.map(item => <li key={item.id}><div><strong>{item.display_name}</strong><p>{item.email || 'Email unavailable'}</p><p>{stateLabels[item.state]}</p>{item.state === 'reconciliation_required' && <p>Check the provider before considering any further action.</p>}</div></li>)}</ul>}
    </>}
  </section>
}
