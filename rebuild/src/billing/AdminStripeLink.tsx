import { useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { linkStripeSubscription, validStripeLink } from './link-data'
import type { StripeLinkInput } from './link-data'
import { ProfessionalSelect } from '../admin/professional-search/ProfessionalSelect'
import './billing.css'

export function AdminStripeLink({ client }: { client: SupabaseClient }) {
  const [userId, setUserId] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [subscriptionId, setSubscriptionId] = useState('')
  const [mode, setMode] = useState('')
  const [review, setReview] = useState<StripeLinkInput | null>(null)
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  function prepare(event: FormEvent) {
    event.preventDefault(); setError(''); setNotice('')
    const input = { userId: userId.trim(), customerId: customerId.trim(), subscriptionId: subscriptionId.trim(), livemode: mode === 'live' }
    if (!mode || !validStripeLink(input)) { setError('Enter a valid Render user ID, Stripe customer ID, subscription ID, and mode.'); return }
    setVerified(false); setReview(input)
  }
  async function confirm() {
    if (!review || !verified || busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      await linkStripeSubscription(client, review)
      setUserId(''); setCustomerId(''); setSubscriptionId(''); setMode(''); setReview(null); setVerified(false)
      setNotice('The billing record was linked. It still requires provider reconciliation.')
    } catch { setError('Couldn’t link this record. Check the IDs, mode, and your admin access, then try again.') }
    finally { setBusy(false) }
  }
  return <section className="billing-panel" aria-labelledby="stripe-link-title">
    <p className="billing-eyebrow">ADMINISTRATION</p><h2 id="stripe-link-title">Link a Stripe subscription</h2>
    <p>Independently verify that the Stripe customer and subscription belong to this Render account, and that the selected mode matches Stripe.</p>
    <p className="billing-notice">Linking records does not charge anyone, establish payment, grant paid ZIP code rights, or provide product access. Provider reconciliation is still required.</p>
    {!review ? <form className="billing-link-form" onSubmit={prepare}>
      <ProfessionalSelect client={client} value={userId} onChange={setUserId} label="Professional" disabled={busy} />
      <label>Render user ID<input value={userId} onChange={event => setUserId(event.target.value)} placeholder="User UUID" autoComplete="off" required /></label>
      <label>Stripe customer ID<input value={customerId} onChange={event => setCustomerId(event.target.value)} placeholder="cus_…" autoComplete="off" maxLength={244} required /></label>
      <label>Stripe subscription ID<input value={subscriptionId} onChange={event => setSubscriptionId(event.target.value)} placeholder="sub_…" autoComplete="off" maxLength={244} required /></label>
      <label>Stripe mode<select value={mode} onChange={event => setMode(event.target.value)} required><option value="">Select test or live</option><option value="test">Test</option><option value="live">Live</option></select></label>
      <button type="submit">Review details</button>
    </form> : <div className="billing-review">
      <h3>Review the link</h3>
      <dl className="billing-facts"><div><dt>Render user ID</dt><dd>{review.userId}</dd></div><div><dt>Stripe mode</dt><dd>{review.livemode ? 'Live' : 'Test'}</dd></div><div><dt>Customer ID</dt><dd>{review.customerId}</dd></div><div><dt>Subscription ID</dt><dd>{review.subscriptionId}</dd></div></dl>
      <label className="billing-confirm"><input type="checkbox" checked={verified} onChange={event => setVerified(event.target.checked)} disabled={busy} /> I independently verified these IDs and the Stripe mode.</label>
      <div className="billing-review-actions"><button type="button" disabled={!verified || busy} onClick={confirm}>{busy ? 'Linking…' : 'Link subscription'}</button><button type="button" className="billing-secondary" disabled={busy} onClick={() => { setReview(null); setVerified(false); setError('') }}>Edit details</button></div>
    </div>}
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
  </section>
}
