import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { acceptInvitation, inspectInvitation } from './data'
import type { InviteDetails } from './data'
import { clearPendingInvite, tokenFromHash } from './invite-route'
import './contacts.css'
type Props = { client: SupabaseClient; userId: string; roles: string[] }
export function InviteAcceptance({ client, userId, roles }: Props) {
  return <InviteContent key={userId} client={client} userId={userId} roles={roles} />
}
function InviteContent({ client, userId, roles }: Props) {
  const token = tokenFromHash(window.location.hash)
  const [details, setDetails] = useState<InviteDetails | null>(null), [loading, setLoading] = useState(!!token), [busy, setBusy] = useState(false), [error, setError] = useState(''), [success, setSuccess] = useState('')
  useEffect(() => { let active = true; if (!token) return
    inspectInvitation(client, token).then(value => { if (active) { setDetails(value); setLoading(false) } }, failure => { if (active) { setError(failure instanceof Error ? failure.message : 'Unable to check invitation.'); setLoading(false) } })
    return () => { active = false }
  }, [client, userId, token])
  async function accept() { if (!token || busy) return; setBusy(true); setError('')
    try { const result = await acceptInvitation(client, token); setSuccess(result.status === 'accepted' ? 'You are connected. You can now continue in Connections or Messages.' : 'A connection request is pending. Open Connections to see who needs to respond.'); clearPendingInvite(window.sessionStorage); window.history.replaceState(null, '', '/app/invite') }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to accept invitation.') } finally { setBusy(false) }
  }
  return <section className="contacts-panel"><div className="contacts-surface"><p className="contacts-eyebrow">Grow your network</p><h2>Connection invitation</h2>
    {loading ? <p role="status">Checking invitation…</p> : success ? <><p role="status">{success}</p><a className="contacts-primary" href="/app/connections">Open connections</a></> : !details ? <><p>This invitation is unavailable for this account. It may have expired, been revoked or used, or require the email address it was sent to.</p><p>If you just created an account, confirm your email and reopen the original invitation link.</p><a className="contacts-secondary" href="/app/profile">Open your profile</a></> : <>
      <h2>{details.inviter_name} invited you to connect</h2><p>{details.kind === 'email_verified' ? 'Accepting creates an approved connection between your accounts. Your private contacts and leads are not shared by this invitation.' : 'This shared link is not proof of phone ownership. Continue to request a connection; the inviter must approve it.'}</p>
      {details.eligible ? <button className="contacts-primary" type="button" disabled={busy} onClick={accept}>{busy ? 'Please wait…' : details.kind === 'email_verified' ? 'Accept connection' : 'Request connection'}</button> : <><p>{roles.includes('vendor') ? 'Vendor connection invitations are not supported. These connections are between realtors and lenders.' : 'Your account needs an approved professional role that complements the inviter: realtor and lender.'}</p><a className="contacts-secondary" href="/app/profile">Complete your profile</a></>}
      <p className="contacts-help">Expires {new Date(details.expires_at).toLocaleString()}.</p>
    </>}{error && <p className="contacts-error" role="alert">{error}</p>}</div></section>
}
