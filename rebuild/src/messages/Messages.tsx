import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { MessageCircle, RefreshCw, Send } from 'lucide-react'
import { loadMessageConnections, loadMessages, sendMessage, type MemberMessage, type MessageConnection } from './data'
import './messages.css'

type InboxState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; connections: MessageConnection[] }
type ThreadState = { status: 'idle' } | { status: 'loading' } | { status: 'error' } | { status: 'ready'; messages: MemberMessage[] }
function when(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date) }

export function Messages({ client, userId }: { client: SupabaseClient; userId: string }) {
  const [inbox, setInbox] = useState<InboxState>({ status: 'loading' })
  const [thread, setThread] = useState<ThreadState>({ status: 'loading' })
  // The server returns only this member's accepted connections; the query
  // parameter is selected only after it appears in that authorized list.
  const [selected, setSelected] = useState<string | null>(() => new URLSearchParams(window.location.search).get('connection'))
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [inboxVersion, setInboxVersion] = useState(0)
  const [threadVersion, setThreadVersion] = useState(0)

  useEffect(() => {
    let current = true
    loadMessageConnections(client).then(
      connections => { if (current) { setInbox({ status: 'ready', connections }); setSelected(previous => connections.some(c => c.id === previous) ? previous : null) } },
      () => { if (current) setInbox({ status: 'error' }) },
    )
    return () => { current = false }
  }, [client, inboxVersion])
  useEffect(() => {
    if (!selected || inbox.status !== 'ready' || !inbox.connections.some(connection => connection.id === selected)) return
    let current = true
    loadMessages(client, selected).then(
      messages => { if (current) setThread({ status: 'ready', messages }) },
      () => { if (current) setThread({ status: 'error' }) },
    )
    return () => { current = false }
  }, [client, selected, threadVersion, inbox])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || sending || !draft.trim()) return
    setSending(true); setError('')
    try { await sendMessage(client, selected, draft); setDraft(''); setThread({ status: 'loading' }); setThreadVersion(value => value + 1) }
    catch { setError('We couldn’t confirm whether the message was sent. Refresh the conversation before trying again.') }
    finally { setSending(false) }
  }
  function refresh() {
    setError(''); setInbox({ status: 'loading' }); if (selected) setThread({ status: 'loading' }); setInboxVersion(value => value + 1); setThreadVersion(value => value + 1)
  }
  const connection = inbox.status === 'ready' ? inbox.connections.find(item => item.id === selected) : undefined

  return <section className="messages-view" aria-label="Messages">
    <div className="messages-top"><div><h2>Conversations</h2><p>Message professionals you’re connected with.</p></div><button className="messages-refresh" type="button" disabled={sending} onClick={refresh}><RefreshCw size={16}/> Refresh</button></div>
    {inbox.status === 'loading' && <p role="status">Loading conversations…</p>}
    {inbox.status === 'error' && <div className="messages-empty" role="alert"><h3>We couldn’t load conversations</h3><p>Check your connection and try again.</p><button className="messages-button" onClick={refresh}>Try again</button></div>}
    {inbox.status === 'ready' && (inbox.connections.length === 0 ? <div className="messages-empty"><MessageCircle size={24}/><h3>No conversations yet</h3><p>Once a connection is accepted, you can message each other here.</p></div> : <div className="messages-layout">
      <nav className="messages-conversations" aria-label="Accepted connections">{inbox.connections.map(item => <button type="button" key={item.id} disabled={sending} aria-pressed={selected === item.id} onClick={() => { if (selected !== item.id) { setThread({ status: 'loading' }); setSelected(item.id); setDraft(''); setError('') } }}><span className="messages-person"><MessageCircle size={17}/></span><span>{item.counterpart_name || 'Connection'}</span></button>)}</nav>
      <div className="messages-thread">
        {!connection ? <div className="messages-empty"><MessageCircle size={24}/><h3>Choose a conversation</h3><p>Select a connection to see your messages.</p></div> : <>
          <div className="messages-thread-title"><h3>{connection.counterpart_name || 'Connection'}</h3><p>Showing up to the latest 100 messages. Refresh to check for replies.</p></div>
          {thread.status === 'loading' && <p className="messages-thread-status" role="status">Loading messages…</p>}
          {thread.status === 'error' && <div className="messages-thread-status" role="alert"><p>We couldn’t load this conversation.</p><button className="messages-button" type="button" onClick={() => { setThread({ status: 'loading' }); setThreadVersion(value => value + 1) }}>Try again</button></div>}
          {thread.status === 'ready' && <><ol className="messages-list" aria-label="Conversation messages">{thread.messages.length ? thread.messages.map(message => <li key={message.id} className={message.sender_id === userId ? 'own' : ''}><div><span>{message.sender_id === userId ? 'You' : connection.counterpart_name || 'Connection'}</span><p>{message.content}</p><time dateTime={message.created_at}>{when(message.created_at)}</time></div></li>) : <li className="messages-thread-status">No messages yet. Say hello to your connection.</li>}</ol>
            <form className="messages-compose" onSubmit={submit}><label htmlFor="message-text">Your message</label><textarea id="message-text" maxLength={4000} rows={3} value={draft} onChange={event => setDraft(event.target.value)} placeholder="Write a message…" required /><div><span>{draft.length} / 4000</span><button className="messages-button" disabled={sending || !draft.trim()} type="submit"><Send size={16}/>{sending ? 'Sending…' : 'Send message'}</button></div></form>
          </>}
          {error && <p className="messages-error" role="alert">{error}</p>}
        </>}
      </div>
    </div>)}
  </section>
}
