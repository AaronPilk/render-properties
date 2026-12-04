import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadAdminBilling, loadMemberBilling } from './data'
import type { AdminBillingRecord, BillingRecord } from './data'
import './billing.css'

type Load<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; records: T[] }
function label(value: string) { return value.replaceAll('_', ' ').replace(/^./, first => first.toUpperCase()) || 'Unavailable' }
function endDate(value: string | null) {
  if (value === null) return 'Not recorded'
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? 'Unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parsed)
}

function BillingFacts({ record }: { record: BillingRecord }) {
  return <dl className="billing-facts">
    <div><dt>Provider</dt><dd>{label(record.provider)}</dd></div>
    <div><dt>Stripe mode</dt><dd>{record.livemode ? 'Live' : 'Test'}</dd></div>
    <div><dt>Recorded status</dt><dd>{label(record.status)}</dd></div>
    <div><dt>Recorded period end</dt><dd>{endDate(record.period_end)}</dd></div>
    <div><dt>Recorded {record.livemode ? 'live' : 'test'} entitlement</dt><dd>{record.entitled ? 'Yes' : 'No'}</dd></div>
  </dl>
}

export function MemberBilling({ client }: { client: SupabaseClient }) {
  const [state, setState] = useState<Load<BillingRecord>>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    loadMemberBilling(client).then(records => { if (active) setState({ kind: 'ready', records }) }, () => { if (active) setState({ kind: 'error' }) })
    return () => { active = false }
  }, [client, revision])
  return <section className="billing-panel" aria-labelledby="member-billing-title">
    <p className="billing-eyebrow">ACCOUNT</p><h2 id="member-billing-title">Billing</h2>
    <p>Review the billing information recorded for your account.</p>
    <p className="billing-notice">Purchases and billing management are not available here yet. Recorded information must be verified with the billing provider.</p>
    <p>A “Yes” entitlement means a recently reconciled Stripe subscription in the stated mode is active or trialing. Test records apply only to Stripe test subscriptions. Neither establishes paid ZIP code rights or product access.</p>
    {state.kind === 'loading' && <p role="status">Loading billing information…</p>}
    {state.kind === 'error' && <><p role="alert">We couldn’t load billing information. Please try again.</p><button type="button" onClick={() => { setState({ kind: 'loading' }); setRevision(value => value + 1) }}>Try again</button></>}
    {state.kind === 'ready' && state.records.length === 0 && <p>No billing information is recorded for your account.</p>}
    {state.kind === 'ready' && state.records.map((entry, index) => <article key={`${entry.provider}-${index}`} className="billing-card"><h3>Billing record {state.records.length > 1 ? index + 1 : ''}</h3><BillingFacts record={entry} /></article>)}
  </section>
}

export function AdminBilling({ client }: { client: SupabaseClient }) {
  const [state, setState] = useState<Load<AdminBillingRecord>>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    loadAdminBilling(client).then(records => { if (active) setState({ kind: 'ready', records }) }, () => { if (active) setState({ kind: 'error' }) })
    return () => { active = false }
  }, [client, revision])
  return <section className="billing-panel" aria-labelledby="admin-billing-title">
    <p className="billing-eyebrow">ADMINISTRATION</p><h2 id="admin-billing-title">Billing records</h2>
    <p>Review recorded provider status and entitlement. Verify each record with its provider before relying on it.</p>
    <p className="billing-notice">Billing management and checkout are not enabled in this workspace.</p>
    <p>A “Yes” entitlement means a recently reconciled Stripe subscription in the stated mode is active or trialing. Test records apply only to Stripe test subscriptions. Neither establishes paid ZIP code rights or product access.</p>
    <p className="billing-account">Showing up to 100 accounts.</p>
    {state.kind === 'loading' && <p role="status">Loading billing records…</p>}
    {state.kind === 'error' && <><p role="alert">We couldn’t load billing records. Check your access and try again.</p><button type="button" onClick={() => { setState({ kind: 'loading' }); setRevision(value => value + 1) }}>Try again</button></>}
    {state.kind === 'ready' && state.records.length === 0 && <p>No billing records are available.</p>}
    {state.kind === 'ready' && state.records.length > 0 && <div className="billing-records">{state.records.map((entry, index) => <article key={`${entry.user_id}-${entry.provider}-${index}`} className="billing-card"><h3>{entry.display_name || 'Render member'}</h3><p className="billing-account">Account {entry.user_id.slice(-6)}</p><BillingFacts record={entry} /></article>)}</div>}
  </section>
}
