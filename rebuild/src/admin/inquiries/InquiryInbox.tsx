import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { convertInquiry, loadInquiries } from './data'
import type { Inquiry } from './data'
import './inquiries.css'
const labels: Record<Inquiry['kind'], string> = { buyer: 'Buyer', seller: 'Seller', refinance: 'Refinance' }
const date = (value: string) => { const d = new Date(value); return Number.isNaN(d.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(d) }

/** The database enforces the admin role and AAL2 for all reads and conversion. */
export function InquiryInbox({ client, onConverted }: { client: SupabaseClient | null; onConverted?: () => void }) {
  const [items, setItems] = useState<Inquiry[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    let active = true
    if (client) loadInquiries(client).then(rows => { if (active) setItems(rows) }).catch(() => { if (active) setMessage('Inquiry review requires an authorized admin session with multi-factor authentication.') })
    return () => { active = false }
  }, [client, version])
  async function convert(id: string) {
    if (!client || busy) return
    setBusy(id); setMessage('')
    try {
      await convertInquiry(client, id)
      setItems(null); onConverted?.()
      try { setItems(await loadInquiries(client)); setMessage('Inquiry added to the lead list. Check Lead ownership for its routing result.') }
      catch { setMessage('Conversion was recorded. Refresh the inbox to see its status.') }
    } catch { setItems(null); setMessage('Conversion could not be confirmed. Refresh before trying again.') }
    finally { setBusy(null) }
  }
  return <section className="inbox-panel" aria-labelledby="inbox-title"><div><p className="inbox-kicker">Admin · Inquiries</p><h2 id="inbox-title">Review incoming inquiries</h2><p>Review an inquiry before adding it to leads. When ZIP routing is enabled, an eligible exclusive lender receives ownership; otherwise it remains for manual allocation.</p></div>
    {!client ? <p role="status">Inquiry review is unavailable until the account service is configured.</p> : <>
      {message && <p role="status" aria-live="polite">{message} <button type="button" className="inbox-refresh" onClick={() => { setItems(null); setMessage(''); setVersion(value => value + 1) }}>Refresh inbox</button></p>}
      {items === null && !message && <p role="status">Loading inquiries…</p>}
      {items?.length === 0 && <p>No inquiries have been received.</p>}
      {items && items.length > 0 && <><p className="inbox-note">Showing up to the latest 100 inquiries.</p><ul className="inbox-list">{items.map(item => <li key={item.id}><details><summary><span><strong>{item.contact_name}</strong> · {labels[item.kind]}</span><span>{item.lead_id ? 'Added to leads' : 'Needs review'}</span></summary><div className="inbox-detail"><p><strong>Email:</strong> {item.contact_email}</p>{item.contact_phone && <p><strong>Phone:</strong> {item.contact_phone}</p>}<p><strong>Location:</strong> {[item.city,item.state,item.postal_code].filter(Boolean).join(', ') || 'Not provided'}</p><p><strong>Received:</strong> {date(item.created_at)}</p><p><strong>Contact consent:</strong> {item.consent_version === 'inquiry-contact-v1' ? 'Contact about this inquiry' : 'Version requires review'} · {date(item.consented_at)}</p>{item.lead_id ? <p>Added to leads. Review allocation in Lead ownership.</p> : <button type="button" disabled={busy !== null} onClick={() => convert(item.id)}>{busy === item.id ? 'Adding…' : 'Add to lead list'}</button>}</div></details></li>)}</ul></>}
    </>}
  </section>
}
