import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadAccessOptions, type AdminLead, type Professional } from '../lead-access/data'
import { loadPermissions, setPermission, type ContactPermission } from './data'
import { ProfessionalSelect } from '../professional-search/ProfessionalSelect'

export function ContactPermissions({ client }: { client: SupabaseClient }) {
  const [options, setOptions] = useState<{ leads: AdminLead[]; professionals: Professional[] } | null>(null)
  const [lead, setLead] = useState('')
  const [person, setPerson] = useState('')
  const [evidence, setEvidence] = useState('')
  const [allowed, setAllowed] = useState(false)
  const [items, setItems] = useState<ContactPermission[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const [listLead, setListLead] = useState('')
  useEffect(() => { let active = true; loadAccessOptions(client).then(data => { if (active) setOptions(data) }, () => { if (active) setError('Could not load lead and professional choices.') }); return () => { active = false } }, [client])
  useEffect(() => { if (!lead) return; let active = true; loadPermissions(client,lead).then(data => { if (active) { setItems(data); setListLead(lead) } }, () => { if (active) setError('Could not load contact permissions.') }); return () => { active = false } }, [client,lead,revision])
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError(''); setNotice('')
    try { await setPermission(client,lead,person,allowed,evidence); setNotice('Permission review recorded. Lead access is checked separately.'); setRevision(n=>n+1); setEvidence(''); setAllowed(false) }
    catch { setError('Could not record permission. The lead must have an inquiry contact and the selected user must be eligible.') }
    finally { setBusy(false) }
  }
  return <section className="lead-allocation" aria-labelledby="contact-permissions-title">
    <p className="lead-allocation-eyebrow">CONTACT ACCESS</p><h2 id="contact-permissions-title">Review contact sharing</h2>
    <p>Record independently verified permission to share a person’s contact details with one specific professional. Allocating a lead does not itself establish that permission.</p>
    {!options && !error && <p role="status">Loading…</p>}
    {options && <form onSubmit={submit}>
      <label>Lead<select value={lead} required disabled={busy} onChange={e=>{setLead(e.target.value);setError('');setNotice('')}}><option value="">Select a lead</option>{options.leads.map(item=><option value={item.id} key={item.id}>{item.lead_type} · {item.city || 'No city'} · {item.id.slice(-6)}</option>)}</select></label>
      <ProfessionalSelect client={client} value={person} onChange={setPerson} fallback={options.professionals} disabled={busy} required />
      <label>Evidence or reason for this decision<textarea value={evidence} onChange={e=>setEvidence(e.target.value)} minLength={10} maxLength={1000} required disabled={busy} placeholder="Reference the permission record or explain the revocation." /></label>
      <label>Decision<select value={allowed ? 'allow' : 'revoke'} onChange={e=>setAllowed(e.target.value==='allow')} disabled={busy}><option value="revoke">Do not share / revoke</option><option value="allow">Verified permission to share with this professional</option></select></label>
      <button type="submit" disabled={busy || !lead || !person}>{busy ? 'Recording…' : 'Record decision'}</button>
    </form>}
    {lead && listLead===lead && <><h3>Recorded permissions</h3>{items.length ? <ul>{items.map(item=><li key={item.professional_id}><strong>{item.display_name}</strong> — {item.allowed ? 'Permission recorded' : 'Sharing disabled'}<p>{item.evidence}</p></li>)}</ul> : <p>No contact-sharing permissions recorded for this lead.</p>}</>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
  </section>
}
