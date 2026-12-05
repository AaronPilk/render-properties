import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { chooseDeviceContacts, contactsPickerAvailable, deduplicateDrafts, MAX_CSV_BYTES, parseContactCsv } from './import'
import type { ContactDraft } from './import'
import { importContacts, inviteLink, listContacts, listInvitations, prepareInvitation, removeContacts, revokeInvitation } from './data'
import type { Contact, ContactResults, Invitation, PreparedInvite } from './data'
import './contacts.css'

const emptyContact: ContactDraft = { name: '', email: '', phone: '' }
type ReadyInvite = { contact: Contact; invite: PreparedInvite; link: string }
type Props = { client: SupabaseClient; userId: string; roles: string[] }
export function Contacts({ client, userId, roles }: Props) {
  return <ContactsContent key={userId} client={client} userId={userId} roles={roles} />
}
function ContactsContent({ client, userId, roles }: Props) {
  const [query, setQuery] = useState(''), [search, setSearch] = useState(''), [page, setPage] = useState(1), [revision, setRevision] = useState(0)
  const [results, setResults] = useState<ContactResults | null>(null), [invitations, setInvitations] = useState<Invitation[]>([])
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [manual, setManual] = useState<ContactDraft>(emptyContact), [drafts, setDrafts] = useState<ContactDraft[]>([]), [reviewPage, setReviewPage] = useState(1)
  const [importSource, setImportSource] = useState<'manual' | 'picker' | 'csv'>('manual'), [chosen, setChosen] = useState<Set<number>>(new Set())
  const [selected, setSelected] = useState<Map<string, Contact>>(new Map()), [confirmRemoval, setConfirmRemoval] = useState(false)
  const [ready, setReady] = useState<ReadyInvite[]>([])
  const canInvite = roles.includes('lender') || roles.includes('realtor')
  useEffect(() => {
    let active = true
    Promise.all([listContacts(client, search, page), listInvitations(client)]).then(([contacts, invites]) => {
      if (active) { setResults(contacts); setInvitations(invites); setLoading(false) }
    }, () => { if (active) { setError('We couldn’t load your contacts. Try again.'); setLoading(false) } })
    return () => { active = false }
  }, [client, userId, search, page, revision])
  function stage(values: ContactDraft[], source: 'manual' | 'picker' | 'csv') {
    const normalized = deduplicateDrafts(values)
    if (!normalized.contacts.length) throw new Error('Choose at least one contact with an email address or phone number.')
    setDrafts(normalized.contacts); setChosen(new Set(normalized.contacts.map((_, i) => i))); setImportSource(source); setReviewPage(1)
    setNotice(normalized.skipped ? `${normalized.skipped} duplicate contacts removed from this review.` : 'Review these contacts before adding them to your private list.'); setError('')
  }
  async function chooseContacts() {
    setError('')
    try { stage(await chooseDeviceContacts(), 'picker') } catch (failure) { if (!(failure instanceof DOMException && failure.name === 'AbortError')) setError(failure instanceof Error ? failure.message : 'Unable to open contacts.') }
  }
  async function run(work: () => Promise<void>) {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try { await work(); setLoading(true); setRevision(value => value + 1) } catch (failure) { setError(failure instanceof Error ? failure.message : 'Please try again.'); setLoading(true); setRevision(value => value + 1) } finally { setBusy(false) }
  }
  async function importReviewed() {
    await run(async () => {
      const selectedDrafts = drafts.filter((_, i) => chosen.has(i))
      const outcome = await importContacts(client, selectedDrafts, importSource, completed => setNotice(`Saving ${completed} of ${selectedDrafts.length} contacts…`))
      setDrafts([]); setChosen(new Set()); setManual(emptyContact); setPage(1)
      setNotice(`${outcome.added} contacts added. ${outcome.skipped} existing or duplicate contacts skipped. No invitations were sent.`)
    })
  }
  function manualReview(event: FormEvent) { event.preventDefault(); try { stage([manual], 'manual') } catch (failure) { setError(failure instanceof Error ? failure.message : 'Check contact details.') } }
  async function prepareSelected() {
    await run(async () => {
      setReady([])
      for (const contact of selected.values()) {
        const invite = await prepareInvitation(client, contact.id)
        setReady(previous => [...previous, { contact, invite, link: inviteLink(window.location.origin, invite.token) }])
      }
      setNotice('Invitation links are ready. Choose how to share each one; nothing has been sent.')
    })
  }
  const reviewSlice = drafts.slice((reviewPage - 1) * 25, reviewPage * 25)
  return <section className="contacts-panel" aria-labelledby="contacts-title">
    <header className="contacts-heading"><div><p className="contacts-eyebrow">Your private network</p><h2 id="contacts-title">Your contact list</h2><p>Bring the people you know into your own contact list, then choose whom to invite.</p></div><span className="contacts-count">{results?.total ?? 0} saved</span></header>
    <section className="contacts-surface" aria-labelledby="contacts-import-title"><h2 id="contacts-import-title">Add your contacts</h2><p>Only the contacts you select are shared with Render. Review their name, email and phone before importing. Your list is private to your account.</p>
      <div className="contacts-actions"><button className="contacts-primary" type="button" disabled={busy || !contactsPickerAvailable()} onClick={chooseContacts}>Allow access to contacts</button><label className="contacts-file">Import CSV<input type="file" accept=".csv,text/csv" disabled={busy} onChange={async event => {
        const file = event.target.files?.[0]; event.target.value = ''; if (!file) return
        try { if (file.size > MAX_CSV_BYTES) throw new Error('Choose a CSV smaller than 1 MB.'); stage(parseContactCsv(await file.text()), 'csv') } catch (failure) { setError(failure instanceof Error ? failure.message : 'Unable to read CSV.') }
      }} /></label></div>
      {!contactsPickerAvailable() && <p className="contacts-help">This browser does not offer phone contact access. Use a CSV or add a contact below. Supported browsers show a picker each time; Render cannot read your entire address book in the background.</p>}
      <p className="contacts-help">CSV columns: <code>name,email,phone</code>. Up to 1,000 contacts per review, 5,000 saved contacts. If a phone contact has several emails or numbers, its first email and first number are shown for review.</p>
      <details><summary>Add a contact manually</summary><form className="contacts-manual" onSubmit={manualReview}>
        <label>Name<input maxLength={160} required autoComplete="off" value={manual.name} onChange={event => setManual({ ...manual, name: event.target.value })} /></label>
        <label>Email<input type="email" maxLength={254} autoComplete="off" value={manual.email} onChange={event => setManual({ ...manual, email: event.target.value })} /></label>
        <label>Phone<input type="tel" maxLength={32} autoComplete="off" value={manual.phone} onChange={event => setManual({ ...manual, phone: event.target.value })} /></label>
        <button className="contacts-secondary" type="submit" disabled={busy}>Review contact</button>
      </form></details>
    </section>
    {drafts.length > 0 && <section className="contacts-surface" aria-labelledby="contacts-review-title"><h2 id="contacts-review-title">Review import</h2><p>{chosen.size} of {drafts.length} selected. Nothing is saved until you choose Import selected.</p>
      <div className="contacts-actions"><button className="contacts-secondary" type="button" onClick={() => setChosen(new Set(drafts.map((_, i) => i)))} disabled={busy}>Select all</button><button className="contacts-secondary" type="button" onClick={() => setChosen(new Set())} disabled={busy}>Clear selection</button></div>
      <ul className="contacts-list">{reviewSlice.map((contact, offset) => { const index = (reviewPage - 1) * 25 + offset; return <li key={index}><label className="contacts-select"><input type="checkbox" checked={chosen.has(index)} disabled={busy} onChange={event => setChosen(previous => { const next = new Set(previous); if (event.target.checked) next.add(index); else next.delete(index); return next })} /><span><strong>{contact.name}</strong><span>{contact.email || 'No email'} · {contact.phone || 'No phone'}</span></span></label></li> })}</ul>
      {drafts.length > 25 && <nav className="contacts-actions" aria-label="Import review pages"><button type="button" className="contacts-secondary" disabled={reviewPage === 1 || busy} onClick={() => setReviewPage(value => value - 1)}>Previous</button><span>Page {reviewPage} of {Math.ceil(drafts.length / 25)}</span><button type="button" className="contacts-secondary" disabled={reviewPage * 25 >= drafts.length || busy} onClick={() => setReviewPage(value => value + 1)}>Next</button></nav>}
      <div className="contacts-actions"><button className="contacts-primary" type="button" disabled={busy || chosen.size === 0} onClick={importReviewed}>Import selected ({chosen.size})</button><button className="contacts-secondary" type="button" disabled={busy} onClick={() => { setDrafts([]); setChosen(new Set()) }}>Cancel import</button></div>
    </section>}
    {error && <p className="contacts-error" role="alert">{error}</p>}{notice && <p className="contacts-notice" role="status">{notice}</p>}
    <section className="contacts-surface" aria-labelledby="contacts-list-title"><h2 id="contacts-list-title">Your contacts</h2><form className="contacts-search" onSubmit={event => { event.preventDefault(); setLoading(true); setSearch(query); setPage(1); setSelected(new Map()); setRevision(value => value + 1) }}><label>Search saved contacts<input type="search" maxLength={160} value={query} onChange={event => setQuery(event.target.value)} /></label><button className="contacts-secondary" type="submit">Search</button></form>
      <div className="contacts-actions"><button className="contacts-primary" type="button" disabled={busy || selected.size === 0 || !canInvite} onClick={prepareSelected}>Prepare invitations ({selected.size})</button><button className="contacts-secondary" type="button" disabled={busy || selected.size === 0} onClick={() => setConfirmRemoval(true)}>Remove selected</button>{selected.size > 0 && <button className="contacts-secondary" type="button" onClick={() => setSelected(new Map())}>Clear selection</button>}</div>
      {!canInvite && <p className="contacts-help">You can keep a private contact list. Connection invitations currently connect realtors and lenders; vendor connections are not supported.</p>}
      {confirmRemoval && <div className="contacts-confirm"><p>Remove {selected.size} selected contacts and their invitation links? Existing connections remain.</p><div className="contacts-actions"><button className="contacts-primary" type="button" disabled={busy} onClick={() => run(async () => { await removeContacts(client, [...selected.keys()]); setSelected(new Map()); setReady([]); setConfirmRemoval(false); setNotice('Selected contacts and their invitation links removed.') })}>Remove contacts</button><button type="button" className="contacts-secondary" onClick={() => setConfirmRemoval(false)}>Keep contacts</button></div></div>}
      {loading ? <p role="status">Loading contacts…</p> : !results?.items.length ? <p>No contacts match this search. Add contacts above to begin.</p> : <ul className="contacts-list">{results.items.map(contact => <li key={contact.id}><label className="contacts-select"><input type="checkbox" checked={selected.has(contact.id)} disabled={busy || (!selected.has(contact.id) && selected.size >= 100)} onChange={event => setSelected(previous => { const next = new Map(previous); if (event.target.checked) next.set(contact.id, contact); else next.delete(contact.id); return next })} /><span><strong>{contact.name}</strong><span>{contact.email || 'No email'} · {contact.phone || 'No phone'}</span></span></label></li>)}</ul>}
      {results && <nav className="contacts-actions" aria-label="Contact pages"><button className="contacts-secondary" type="button" disabled={page === 1 || loading} onClick={() => { setLoading(true); setPage(value => value - 1) }}>Previous</button><span>Page {page} of {Math.max(1, Math.ceil(results.total / 25))}</span><button className="contacts-secondary" type="button" disabled={page * 25 >= results.total || loading} onClick={() => { setLoading(true); setPage(value => value + 1) }}>Next</button></nav>}
    </section>
    {ready.length > 0 && <section className="contacts-surface"><h2>Share your invitations</h2><p>These links expire in 7 days. Open your preferred app, review the recipient and message, and press Send yourself. Preparing a new link revokes the previous unused link for that contact.</p>{ready.map(item => {
      const message = `I'd like to connect with you on Render Properties. Open this invitation: ${item.link}`
      return <article className="contacts-invite-card" key={item.invite.id}><h3>{item.contact.name}</h3><p>{item.invite.kind === 'email_verified' ? `Acceptance requires a confirmed Render account using ${item.contact.email}.` : 'This link lets its recipient request a connection. You will still need to approve the request.'}</p><div className="contacts-actions">
        {typeof navigator.share === 'function' && <button className="contacts-primary" type="button" onClick={async () => { try { await navigator.share({ title: 'Connect on Render Properties', text: "I'd like to connect with you on Render Properties.", url: item.link }) } catch (failure) { if (!(failure instanceof DOMException && failure.name === 'AbortError')) setError('Unable to open sharing. Copy the invitation link instead.') } }}>Share link</button>}
        <button className="contacts-secondary" type="button" onClick={async () => { try { await navigator.clipboard.writeText(item.link); setNotice('Invitation link copied. Nothing has been sent.') } catch { setError('Clipboard unavailable. Select and copy the link below.') } }}>Copy link</button>
        {item.contact.email && <a className="contacts-secondary" href={`mailto:${encodeURIComponent(item.contact.email)}?subject=${encodeURIComponent('Connect on Render Properties')}&body=${encodeURIComponent(message)}`}>Open email</a>}
        {item.contact.phone && <a className="contacts-secondary" href={`sms:${item.contact.phone.replace(/[^+0-9]/g, '')}?body=${encodeURIComponent(message)}`}>Open text message</a>}
      </div><label>Invitation link<input readOnly value={item.link} onFocus={event => event.currentTarget.select()} /></label></article>
    })}</section>}
    <section className="contacts-surface"><h2>Recent invitation links</h2><p>Link status does not confirm message delivery. Used phone links may still need your approval in Connections.</p>{invitations.length === 0 ? <p>No invitations prepared yet.</p> : <ul className="contacts-list">{invitations.map(invite => <li key={invite.id}><div><strong>{invite.name}</strong><span>{invite.status} · expires {new Date(invite.expires_at).toLocaleDateString()}</span></div>{invite.status === 'active' && <button className="contacts-secondary" type="button" disabled={busy} onClick={() => run(async () => { await revokeInvitation(client, invite.id); setReady(previous => previous.filter(item => item.invite.id !== invite.id)); setNotice('Invitation link revoked.') })}>Revoke link</button>}</li>)}</ul>}</section>
  </section>
}
