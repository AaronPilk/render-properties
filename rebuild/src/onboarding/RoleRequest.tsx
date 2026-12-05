import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadMyRoleRequests, requestProfessionalRole } from './data'
import type { ProfessionalRole, RoleRequest } from './data'
import './onboarding.css'

const names: Record<ProfessionalRole, string> = { realtor: 'Real estate professional', lender: 'Lending professional', vendor: 'Service professional' }
export function RoleRequest({ client, vendorOnly = false }: { client: SupabaseClient | null; vendorOnly?: boolean }) {
  const [requests, setRequests] = useState<RoleRequest[] | null>(null)
  const [role, setRole] = useState<ProfessionalRole>(vendorOnly ? 'vendor' : 'realtor')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    if (client) loadMyRoleRequests(client).then(rows => { if (active) setRequests(rows) }).catch(() => { if (active) setMessage('Your requests are temporarily unavailable.') })
    return () => { active = false }
  }, [client])
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || busy) return
    setBusy(true); setMessage('')
    try {
      await requestProfessionalRole(client, role)
      setRequests(null)
      try { setRequests(await loadMyRoleRequests(client)); setMessage('Your request has been submitted for review.') }
      catch { setMessage('Your request was submitted. Refresh to see its status.') }
    } catch { setMessage('Your request could not be confirmed. Refresh to check its status before trying again.') }
    finally { setBusy(false) }
  }
  const pending = requests?.some(request => request.status === 'pending')
  return <section className="onboarding-panel" aria-labelledby="role-request-title">
    <div><p className="onboarding-kicker">Your professional account</p><h2 id="role-request-title">{vendorOnly ? 'Service professional access' : 'Request your role'}</h2><p>{vendorOnly ? 'Service professionals can request vendor access here. Loan officers and Realtors complete their registration in Markets.' : 'Choose how you work. An administrator reviews the request before a professional role is added to your account.'}</p></div>
    {!client ? <p role="status">Role requests are unavailable until the account service is configured.</p> : requests === null && !message ? <p role="status">Loading your requests…</p> : <>
      {requests && <form onSubmit={submit} className="role-form"><label htmlFor="professional-role">Professional role</label><select id="professional-role" value={role} onChange={event => setRole(event.target.value as ProfessionalRole)} disabled={busy || pending}>{Object.entries(names).filter(([value]) => !vendorOnly || value === 'vendor').map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><button type="submit" disabled={busy || pending}>{busy ? 'Submitting…' : 'Submit request'}</button>{pending && <p>You already have a request awaiting review.</p>}</form>}
      {message && <p role="status" aria-live="polite">{message}</p>}
      {requests && requests.length > 0 && <div><h3>Request history</h3><ul className="role-history">{requests.map(item => <li key={item.id}><span>{names[item.requested_role]}</span><strong>{item.status === 'pending' ? 'Awaiting review' : item.status === 'approved' ? 'Approved' : 'Not approved'}</strong></li>)}</ul></div>}
    </>}
    <p className="onboarding-note">A role request does not purchase leads or grant access to buyer information.</p>
  </section>
}
