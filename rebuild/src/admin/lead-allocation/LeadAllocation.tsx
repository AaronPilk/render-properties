import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadAccessOptions } from '../lead-access/data'
import type { AdminLead, Professional } from '../lead-access/data'
import { ProfessionalSelect } from '../professional-search/ProfessionalSelect'
import { allocateLead, loadAllocation } from './data'
import type { Allocation, AllocationAudit } from './data'
import './lead-allocation.css'
import { TerritoryRoute } from '../../territories/TerritoryPrograms'

type Options = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; leads: AdminLead[]; lenders: Professional[] }
type Detail = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; allocation: Allocation | null; audit: AllocationAudit[] }
function date(value: string) { const d = new Date(value); return Number.isNaN(d.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d) }
function human(value: string) { return value.replaceAll('_', ' ').replace(/^./, first => first.toUpperCase()) }

export function LeadAllocation({ client }: { client: SupabaseClient }) {
  const [options, setOptions] = useState<Options>({ kind: 'loading' })
  const [optionRevision, setOptionRevision] = useState(0)
  const [leadId, setLeadId] = useState('')
  const [lenderId, setLenderId] = useState('')
  const [detail, setDetail] = useState<Detail>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null)
  useEffect(() => {
    let active = true
    loadAccessOptions(client).then(value => { if (active) setOptions({ kind: 'ready', leads: value.leads, lenders: value.professionals.filter(person => person.roles.includes('lender')) }) }, () => { if (active) setOptions({ kind: 'error' }) })
    return () => { active = false }
  }, [client, optionRevision])
  useEffect(() => {
    if (!leadId) return
    let active = true
    loadAllocation(client, leadId).then(value => { if (active) setDetail({ kind: 'ready', ...value }) }, () => { if (active) setDetail({ kind: 'error' }) })
    return () => { active = false }
  }, [client, leadId, revision])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!leadId || !lenderId || busy) return
    setBusy(true); setFeedback(null)
    try {
      await allocateLead(client, leadId, lenderId)
      setLenderId(''); setFeedback({ type: 'success', message: 'Lead allocation saved and recorded.' }); setDetail({ kind: 'loading' }); setRevision(value => value + 1)
    } catch { setFeedback({ type: 'error', message: 'Couldn’t allocate the lead. Check your selection and try again.' }) }
    finally { setBusy(false) }
  }
  return <section className="lead-allocation" aria-labelledby="lead-allocation-title">
    <p className="lead-allocation-eyebrow">ADMINISTRATION</p><h2 id="lead-allocation-title">Lead ownership</h2>
    <p>Allocate an inquiry to a lender. The lender can then assign an eligible connected realtor.</p>
    <p>Changing the lender removes the current realtor assignment. Contact sharing requires separate permission for each professional.</p>
    {options.kind === 'loading' && <p role="status">Loading leads and lenders…</p>}
    {options.kind === 'error' && <><p role="alert">Couldn’t load leads and lenders.</p><button type="button" onClick={() => { setOptions({ kind: 'loading' }); setOptionRevision(value => value + 1) }}>Try again</button></>}
    {options.kind === 'ready' && <>
      {options.leads.length === 0 ? <p>No leads are available yet.</p> : <label>Choose a lead
        <select value={leadId} disabled={busy} onChange={event => { setLeadId(event.target.value); setLenderId(''); setDetail({ kind: 'loading' }); setFeedback(null) }}><option value="">Select a lead</option>{options.leads.map(lead => <option key={lead.id} value={lead.id}>{human(lead.lead_type)} · {[lead.city, lead.state].filter(Boolean).join(', ') || 'Location unavailable'} · {lead.id.slice(-6)}</option>)}</select>
      </label>}
      <p className="lead-allocation-hint">Showing up to 100 recent leads. Search lenders by name or email.</p>
      {leadId && detail.kind === 'loading' && <p role="status">Loading ownership…</p>}
      {leadId && detail.kind === 'error' && <><p role="alert">Couldn’t load ownership for this lead.</p><button type="button" onClick={() => { setDetail({ kind: 'loading' }); setRevision(value => value + 1) }}>Try again</button></>}
      {leadId && detail.kind === 'ready' && <>
        <TerritoryRoute key={`${leadId}-${revision}`} client={client} leadId={leadId} onRouted={() => { setDetail({kind: 'loading'}); setRevision(value => value + 1) }} /><div className="lead-allocation-current"><h3>Current ownership</h3><p>{detail.allocation ? `Lender: ${detail.allocation.lender_name}` : 'No lender allocated.'}</p>{detail.allocation && <p>{detail.allocation.realtor_id ? `Realtor: ${detail.allocation.realtor_name || 'Assigned realtor'}` : 'No realtor assigned.'}</p>}</div>
        <form onSubmit={submit}>
          <ProfessionalSelect client={client} value={lenderId} onChange={setLenderId} fallback={options.lenders} role="lender" label="Lender" disabled={busy} required />
          {detail.allocation && lenderId && lenderId !== detail.allocation.lender_id && <p className="lead-allocation-warning">This will change the lender and remove the existing realtor assignment.</p>}
          <button type="submit" disabled={busy || !lenderId || lenderId === detail.allocation?.lender_id}>{busy ? 'Saving…' : detail.allocation ? 'Change lender' : 'Allocate lead'}</button>
        </form>
        <h3>Ownership activity</h3>
        {detail.audit.length === 0 ? <p>No ownership activity recorded yet.</p> : <ol>{detail.audit.map((entry, index) => <li key={`${entry.actor_id}-${entry.occurred_at}-${index}`}><strong>{human(entry.action)}</strong><small>{date(entry.occurred_at)} · Account {entry.actor_id.slice(-6)}</small>{(entry.previous_value || entry.new_value) && <small>Previous: {entry.previous_value ? entry.action === 'status' ? human(entry.previous_value) : entry.previous_value.slice(-6) : 'none'} · New: {entry.new_value ? entry.action === 'status' ? human(entry.new_value) : entry.new_value.slice(-6) : 'none'}</small>}</li>)}</ol>}
        {detail.audit.length === 100 && <p className="lead-allocation-hint">Showing the 100 most recent activity records.</p>}
      </>}
    </>}
    {feedback && <p role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.message}</p>}
  </section>
}
