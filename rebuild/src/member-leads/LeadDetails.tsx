import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadLeadContact, loadLeadDetails } from './data'
import type { LeadContact, LeadDetails as LeadRecord } from './data'
import { LeadWorkflow } from './LeadWorkflow'
import './lead-details.css'

type State = { leadId: string; status: 'loading' } | { leadId: string; status: 'unavailable' } | { leadId: string; status: 'error' } | { leadId: string; status: 'ready'; lead: LeadRecord }
type ContactState = { status: 'loading' | 'unavailable' | 'error' } | { status: 'ready'; contact: LeadContact }
function label(value: string) { return value.replaceAll('_', ' ').replace(/^./, first => first.toUpperCase()) }
function formatDate(value: string) { const d = new Date(value); return Number.isNaN(d.getTime()) ? 'Unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d) }
export function LeadDetails({ client, leadId, onBack }: { client: SupabaseClient; leadId: string; onBack: () => void }) {
  const [state, setState] = useState<State>({ leadId, status:'loading' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    loadLeadDetails(client, leadId).then(
      lead => { if (active) setState(lead ? { leadId, status:'ready', lead } : { leadId, status:'unavailable' }) },
      () => { if (active) setState({ leadId, status:'error' }) },
    )
    return () => { active = false }
  }, [client, leadId, revision])
  // Never render stale data when the selected ID changes before the effect runs.
  const current: State = state.leadId === leadId ? state : { leadId, status:'loading' }
  return <section className="lead-details" aria-labelledby="lead-details-title">
    <button className="lead-details-back" type="button" onClick={onBack}>← Back to leads</button>
    <h2 id="lead-details-title">Lead details</h2>
    {current.status === 'loading' && <p role="status">Loading lead details…</p>}
    {current.status === 'unavailable' && <p role="status">This lead is unavailable or is no longer shared with your account.</p>}
    {current.status === 'error' && <><p role="alert">We couldn’t load this lead. Please try again.</p><button className="lead-details-button" type="button" onClick={() => { setState({ leadId, status:'loading' }); setRevision(value => value + 1) }}>Try again</button></>}
    {current.status === 'ready' && <>
      <p className="lead-details-summary">{label(current.lead.lead_type)} inquiry</p>
      <dl><div><dt>Status</dt><dd>{label(current.lead.status)}</dd></div><div><dt>City</dt><dd>{current.lead.city || 'Not provided'}</dd></div><div><dt>State</dt><dd>{current.lead.state || 'Not provided'}</dd></div><div><dt>ZIP code</dt><dd>{current.lead.postal_code || 'Not provided'}</dd></div><div><dt>Created</dt><dd>{formatDate(current.lead.created_at)}</dd></div><div><dt>Last updated</dt><dd>{formatDate(current.lead.updated_at)}</dd></div></dl>
      <ContactSection key={leadId} client={client} leadId={leadId} />
      <LeadWorkflow key={leadId} client={client} leadId={leadId} onChanged={() => setRevision(value => value + 1)} />
    </>}
  </section>
}

function ContactSection({ client, leadId }: { client: SupabaseClient; leadId: string }) {
  const [state, setState] = useState<ContactState>({ status:'loading' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    loadLeadContact(client, leadId).then(
      contact => { if (active) setState(contact ? { status:'ready', contact } : { status:'unavailable' }) },
      () => { if (active) setState({ status:'error' }) },
    )
    return () => { active = false }
  }, [client, leadId, revision])
  return <>
    <h3>Contact</h3>
    {state.status === 'loading' && <p role="status">Loading contact details…</p>}
    {state.status === 'unavailable' && <p>Contact details are unavailable for this lead.</p>}
    {state.status === 'error' && <><p role="alert">We couldn’t load contact details.</p><button className="lead-details-button" type="button" onClick={() => { setState({ status:'loading' }); setRevision(value => value + 1) }}>Try again</button></>}
    {state.status === 'ready' && <>
      <dl><div><dt>Name</dt><dd>{state.contact.contact_name}</dd></div><div><dt>Email</dt><dd>{state.contact.contact_email}</dd></div><div><dt>Phone</dt><dd>{state.contact.contact_phone || 'Not provided'}</dd></div></dl>
      <p>{state.contact.consent_version === 'inquiry-contact-v1' ? 'The inquiry form recorded consent for Render to contact this person about their inquiry. It does not record consent for automated or promotional outreach.' : 'The recorded consent version requires review before outreach.'} Recorded {formatDate(state.contact.consented_at)}.</p>
    </>}
  </>
}
