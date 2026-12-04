import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { changeLeadAccess, loadAccessOptions, loadLeadAccess } from './data'
import type { AdminLead, AuditEntry, LeadGrant, Professional } from './data'
import './lead-access.css'

type Options = { status: 'loading' } | { status: 'error' } | { status: 'ready'; leads: AdminLead[]; professionals: Professional[] }
type Detail = { status: 'loading' } | { status: 'error' } | { status: 'ready'; grants: LeadGrant[]; audit: AuditEntry[] }
function human(value: string) { return value.replaceAll('_', ' ').replace(/^./, first => first.toUpperCase()) }
function date(value: string) { const d = new Date(value); return Number.isNaN(d.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d) }

export function LeadAccess({ client }: { client: SupabaseClient }) {
  const [options, setOptions] = useState<Options>({ status: 'loading' })
  const [leadId, setLeadId] = useState('')
  const [professionalId, setProfessionalId] = useState('')
  const [detail, setDetail] = useState<Detail>({ status: 'loading' })
  const [version, setVersion] = useState(0)
  const [optionVersion, setOptionVersion] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    loadAccessOptions(client).then(value => { if (active) setOptions({ status: 'ready', ...value }) }, () => { if (active) setOptions({ status: 'error' }) })
    return () => { active = false }
  }, [client, optionVersion])
  useEffect(() => {
    if (!leadId) return
    let active = true
    loadLeadAccess(client, leadId).then(value => { if (active) setDetail({ status: 'ready', ...value }) }, () => { if (active) setDetail({ status: 'error' }) })
    return () => { active = false }
  }, [client, leadId, version])
  async function change(professional: string, action: 'grant' | 'revoke') {
    if (!leadId || !professional || busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await changeLeadAccess(client, leadId, professional, action)
      setNotice(action === 'grant' ? 'Access granted and recorded.' : 'Access revoked and recorded.')
      setProfessionalId(''); setDetail({ status: 'loading' }); setVersion(value => value + 1)
    } catch { setError('We couldn’t change access. Check the selection and try again.') }
    finally { setBusy(false) }
  }
  const available = options.status === 'ready' && detail.status === 'ready'
    ? options.professionals.filter(p => !detail.grants.some(g => g.user_id === p.user_id)) : []
  return <section className="lead-access-panel" aria-labelledby="lead-access-title">
    <p className="lead-access-eyebrow">ADMINISTRATIVE ACCESS</p><h2 id="lead-access-title">Lead access</h2>
    <p>Grant or revoke access for an existing realtor or lender. Changes are recorded in the activity log.</p>
    {options.status === 'loading' && <p role="status">Loading leads and professionals…</p>}
    {options.status === 'error' && <><p role="alert">We couldn’t load access options.</p><button type="button" onClick={() => { setOptions({ status: 'loading' }); setOptionVersion(value => value + 1) }}>Try again</button></>}
    {options.status === 'ready' && <>
      {options.leads.length === 0 ? <p>No leads are available yet.</p> : <label>Choose a lead
        <select value={leadId} disabled={busy} onChange={event => { setLeadId(event.target.value); setProfessionalId(''); setDetail({ status: 'loading' }); setError(''); setNotice('') }}>
          <option value="">Select a lead</option>{options.leads.map(lead => <option key={lead.id} value={lead.id}>{human(lead.lead_type)} · {[lead.city, lead.state].filter(Boolean).join(', ') || 'Location unavailable'} · {lead.id.slice(-6)}</option>)}
        </select>
      </label>}
      <p className="lead-access-note">Lists show up to 100 recent leads and 100 professionals. Search and pagination are still being built.</p>
      {leadId && detail.status === 'loading' && <p role="status">Loading current access…</p>}
      {leadId && detail.status === 'error' && <><p role="alert">We couldn’t load this lead’s access.</p><button type="button" onClick={() => { setDetail({ status: 'loading' }); setVersion(value => value + 1) }}>Try again</button></>}
      {leadId && detail.status === 'ready' && <>
        <h3>Current access</h3>
        {detail.grants.length === 0 ? <p>No professionals have access to this lead.</p> : <ul>{detail.grants.map(grant => <li key={grant.user_id}><span><strong>{grant.display_name}</strong><small>{grant.email ?? `Account ${grant.user_id.slice(-6)}`} · Granted {date(grant.granted_at)}</small></span><button type="button" className="lead-access-secondary" disabled={busy} onClick={() => change(grant.user_id, 'revoke')}>Revoke access</button></li>)}</ul>}
        <h3>Grant access</h3>
        {available.length === 0 ? <p>No eligible professionals are available in the current list.</p> : <div className="lead-access-grant"><label>Professional<select disabled={busy} value={professionalId} onChange={event => setProfessionalId(event.target.value)}><option value="">Select a professional</option>{available.map(p => <option key={p.user_id} value={p.user_id}>{p.display_name} · {p.email ?? `Account ${p.user_id.slice(-6)}`} · {p.roles.map(human).join(', ')}</option>)}</select></label><button type="button" disabled={busy || !professionalId} onClick={() => change(professionalId, 'grant')}>{busy ? 'Saving…' : 'Grant access'}</button></div>}
        <h3>Access activity</h3>
        {detail.audit.length === 0 ? <p>No access changes recorded yet.</p> : <ul>{detail.audit.map((item, index) => <li key={`${item.actor_id}-${item.professional_id}-${item.occurred_at}-${index}`}><span><strong>{item.professional_name} · {item.professional_id.slice(-6)}</strong><small>{item.action === 'granted' ? 'Access granted' : 'Access revoked'} by {item.actor_name} · {item.actor_id.slice(-6)} · {date(item.occurred_at)}</small></span></li>)}</ul>}
        <p className="lead-access-note">Current access and activity each show up to 100 records.</p>
      </>}
    </>}
    {error && <p role="alert" className="lead-access-error">{error}</p>}{notice && <p role="status" className="lead-access-success">{notice}</p>}
  </section>
}
