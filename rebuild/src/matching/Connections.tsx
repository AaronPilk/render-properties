import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { endConnection, loadMatching, respondToMatch } from './data'
import type { MatchingData } from './data'
import './matching.css'

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: MatchingData }

export function Connections({ client, userId, roles }: { client: SupabaseClient; userId: string; roles: string[] }) {
  const eligible = roles.includes('realtor') || roles.includes('lender')
  const [state, setState] = useState<State>({ status: 'loading' })
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [disconnecting, setDisconnecting] = useState('')

  useEffect(() => {
    if (!eligible) return
    let current = true
    loadMatching(client, userId).then(
      data => { if (current) setState({ status: 'ready', data }) },
      () => { if (current) setState({ status: 'error' }) },
    )
    return () => { current = false }
  }, [client, userId, eligible, revision])

  const runAction = useCallback(async (work: () => Promise<void>, success: string) => {
    if (busy) return
    setBusy(true); setActionError(''); setNotice('')
    try {
      await work()
      setNotice(success)
      setState({ status: 'loading' })
      setRevision(value => value + 1)
    } catch { setActionError('We couldn’t complete that action. Please try again.') }
    finally { setBusy(false) }
  }, [busy])

  if (!eligible) return <section className="matching-panel"><h2>Connections</h2><p>Realtors and loan officers can request professional connections. You can browse published profiles and vendor services in the directories.</p><div className="matching-actions"><a className="matching-button" href="/app/directory">Find professionals</a><a className="matching-secondary" href="/app/vendors">Browse vendors</a></div></section>
  if (state.status === 'loading') return <section className="matching-panel"><p role="status">Loading connections…</p></section>
  if (state.status === 'error') return <section className="matching-panel"><h2>Connections</h2><p role="alert">We couldn’t load connections. Please try again.</p><button type="button" className="matching-button" onClick={() => { setState({ status: 'loading' }); setRevision(value => value + 1) }}>Try again</button></section>

  return <section className="matching-panel" aria-labelledby="matching-title">
    <h2 id="matching-title">Connections</h2>
    <p>Manage your requests and professional relationships.</p>
    <div className="matching-actions"><a className="matching-button" href="/app/directory">Find professionals</a><a className="matching-secondary" href="/app/vendors">Browse vendors</a><a className="matching-secondary" href="/app/profile">Manage your directory listing</a></div>
    {actionError && <p role="alert" className="matching-error">{actionError}</p>}
    {notice && <p role="status" className="matching-notice">{notice}</p>}
    <h3>Your requests and connections</h3>
    {state.data.connections.length === 0 ? <p>No connection requests yet.</p> : <ul className="matching-list">{state.data.connections.map(connection => <li key={connection.id}>
      <div><strong>{connection.counterpart_name}</strong><p>{connection.status === 'pending' ? connection.direction === 'received' ? 'Request received' : 'Request sent' : connection.status === 'accepted' ? 'Connected' : connection.status === 'declined' ? 'Declined' : connection.status === 'cancelled' ? 'Request cancelled' : connection.status === 'disconnected' ? 'Connection ended' : connection.status === 'inactive' ? 'Professional access unavailable' : 'Status unavailable'}</p>{connection.status !== 'inactive' && <a className="matching-profile-link" href={`/app/professionals/${connection.counterpart_id}`}>View profile</a>}{connection.status === 'accepted' && <a className="matching-profile-link" href={`/app/messages?connection=${connection.id}`}>Open conversation</a>}</div>
      {connection.status === 'pending' && connection.direction === 'received' && <div className="matching-actions">
        <button type="button" className="matching-button" disabled={busy} onClick={() => runAction(() => respondToMatch(client, connection.id, 'accepted'), 'Connection accepted.')}>Accept</button>
        <button type="button" className="matching-secondary" disabled={busy} onClick={() => runAction(() => respondToMatch(client, connection.id, 'declined'), 'Request declined.')}>Decline</button>
      </div>}
      {connection.status === 'pending' && connection.direction === 'sent' && <button type="button" className="matching-secondary" disabled={busy} onClick={() => runAction(() => endConnection(client, connection.id, 'cancel'), 'Request cancelled.')}>Cancel request</button>}
      {connection.status === 'accepted' && (disconnecting === connection.id ? <div className="matching-confirm"><p>Ending this connection removes its lead assignments and access to its messages. Separate admin grants may remain.</p><div className="matching-actions"><button type="button" className="matching-secondary" disabled={busy} onClick={() => runAction(() => endConnection(client, connection.id, 'disconnect'), 'Connection ended.')}>End connection</button><button type="button" className="matching-secondary" disabled={busy} onClick={() => setDisconnecting('')}>Keep connection</button></div></div> : <button type="button" className="matching-secondary" disabled={busy} onClick={() => setDisconnecting(connection.id)}>Remove connection</button>)}
    </li>)}</ul>}
  </section>
}
