import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadPendingRoleRequests, reviewProfessionalRoleRequest } from './data'
import type { PendingRoleRequest, ProfessionalRole } from './data'
import './onboarding.css'
const names: Record<ProfessionalRole, string> = { realtor: 'Real estate professional', lender: 'Lending professional', vendor: 'Service professional' }

/** Database authorization is authoritative; the caller must supply an authenticated client. */
export function RoleReview({ client }: { client: SupabaseClient | null }) {
  const [items, setItems] = useState<PendingRoleRequest[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    if (client) loadPendingRoleRequests(client).then(rows => { if (active) setItems(rows) }).catch(() => { if (active) setMessage('Role review requires an authorized admin session with multi-factor authentication.') })
    return () => { active = false }
  }, [client])
  async function review(id: string, decision: 'approved' | 'denied') {
    if (!client || busy) return
    setBusy(id); setMessage('')
    try {
      await reviewProfessionalRoleRequest(client, id, decision)
      setItems(null)
      try { setItems(await loadPendingRoleRequests(client)); setMessage(decision === 'approved' ? 'Role approved.' : 'Request not approved.') }
      catch { setMessage('The decision was recorded. Refresh to see the review queue.') }
    } catch { setMessage('The decision could not be confirmed. Refresh the queue before trying again.') }
    finally { setBusy(null) }
  }
  return <section className="onboarding-panel" aria-labelledby="role-review-title"><div><p className="onboarding-kicker">Admin review</p><h2 id="role-review-title">Professional requests</h2><p>Approving adds the selected professional role. It does not verify a license or activate a paid plan.</p></div>
    {!client ? <p role="status">Role review is unavailable until the account service is configured.</p> : items === null && !message ? <p role="status">Loading requests…</p> : <>
      {message && <p role="status" aria-live="polite">{message}</p>}
      {items?.length === 0 && <p>No requests are awaiting review.</p>}
      {items && <ul className="role-review-list">{items.map(item => <li key={item.id}><div><strong>{item.display_name}</strong><p className="role-review-email">{item.email || 'Email unavailable'}</p><p>{names[item.requested_role]}</p></div><div className="role-actions"><button type="button" disabled={busy !== null} onClick={() => review(item.id, 'approved')}>Approve</button><button type="button" disabled={busy !== null} onClick={() => review(item.id, 'denied')}>Deny</button></div></li>)}</ul>}
    </>}
  </section>
}
