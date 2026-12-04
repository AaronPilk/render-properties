import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { endConnection, loadMatching, requestMatch, respondToMatch, setDiscoverable } from './data'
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

  if (!eligible) return <section className="matching-panel"><h2>Connections</h2><p>A realtor or lender role is needed to use connections. Your role has not been assigned yet.</p></section>
  if (state.status === 'loading') return <section className="matching-panel"><p role="status">Loading connections…</p></section>
  if (state.status === 'error') return <section className="matching-panel"><h2>Connections</h2><p role="alert">We couldn’t load connections. Please try again.</p><button type="button" className="matching-button" onClick={() => { setState({ status: 'loading' }); setRevision(value => value + 1) }}>Try again</button></section>

  const activeCounterparts = new Set(state.data.connections.filter(item => item.status === 'pending' || item.status === 'accepted').map(item => item.counterpart_id))
  const candidates = state.data.candidates.filter(item => !activeCounterparts.has(item.user_id))
  return <section className="matching-panel" aria-labelledby="matching-title">
    <h2 id="matching-title">Connections</h2>
    <p>Meet realtors and lenders who have chosen to appear in the directory.</p>
    <div className="matching-setting"><div><strong>Appear in the directory</strong><p>Other eligible professionals can see your display name and role.</p></div>
      <label><input type="checkbox" checked={state.data.discoverable} disabled={busy} onChange={event => runAction(() => setDiscoverable(client, userId, event.target.checked), 'Directory visibility updated.')} /> <span>{state.data.discoverable ? 'On' : 'Off'}</span></label>
    </div>
    {actionError && <p role="alert" className="matching-error">{actionError}</p>}
    {notice && <p role="status" className="matching-notice">{notice}</p>}
    <h3>Your requests and connections</h3>
    {state.data.connections.length === 0 ? <p>No connection requests yet.</p> : <ul className="matching-list">{state.data.connections.map(connection => <li key={connection.id}>
      <div><strong>{connection.counterpart_name}</strong><p>{connection.status === 'pending' ? connection.direction === 'received' ? 'Request received' : 'Request sent' : connection.status === 'accepted' ? 'Connected' : connection.status === 'declined' ? 'Declined' : connection.status === 'cancelled' ? 'Request cancelled' : connection.status === 'disconnected' ? 'Connection ended' : connection.status === 'inactive' ? 'Professional access unavailable' : 'Status unavailable'}</p></div>
      {connection.status === 'pending' && connection.direction === 'received' && <div className="matching-actions">
        <button type="button" className="matching-button" disabled={busy} onClick={() => runAction(() => respondToMatch(client, connection.id, 'accepted'), 'Connection accepted.')}>Accept</button>
        <button type="button" className="matching-secondary" disabled={busy} onClick={() => runAction(() => respondToMatch(client, connection.id, 'declined'), 'Request declined.')}>Decline</button>
      </div>}
      {connection.status === 'pending' && connection.direction === 'sent' && <button type="button" className="matching-secondary" disabled={busy} onClick={() => runAction(() => endConnection(client, connection.id, 'cancel'), 'Request cancelled.')}>Cancel request</button>}
      {connection.status === 'accepted' && (disconnecting === connection.id ? <div className="matching-confirm"><p>Ending this connection removes its lead assignments and access to its messages. Separate admin grants may remain.</p><div className="matching-actions"><button type="button" className="matching-secondary" disabled={busy} onClick={() => runAction(() => endConnection(client, connection.id, 'disconnect'), 'Connection ended.')}>End connection</button><button type="button" className="matching-secondary" disabled={busy} onClick={() => setDisconnecting('')}>Keep connection</button></div></div> : <button type="button" className="matching-secondary" disabled={busy} onClick={() => setDisconnecting(connection.id)}>Remove connection</button>)}
    </li>)}</ul>}
    <h3>Discover professionals</h3>
    {candidates.length === 0 ? <p>No available professionals found right now.</p> : <ul className="matching-list">{candidates.map(candidate => <li key={`${candidate.user_id}-${candidate.role}`}><div><strong>{candidate.display_name}</strong><p>{candidate.role === 'lender' ? 'Lender' : 'Realtor'}</p></div>
      <button type="button" className="matching-button" disabled={busy} onClick={() => runAction(() => requestMatch(client, candidate.user_id), 'Connection request sent.')}>Request connection</button></li>)}</ul>}
  </section>
}
