import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addLeadNote, assignLeadRealtor, loadAssignableRealtors, loadLeadNotes, loadLeadWorkflow, updateLeadStatus } from './workflow-data'
import type { AssignableRealtor, LeadNote, LeadStatus, LeadWorkflowState } from './workflow-data'
import './workflow.css'

type Load<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; value: T }
const statusLabels: Record<LeadStatus, string> = { new: 'New', in_progress: 'In progress', closed: 'Closed' }
function asStatus(status: string): LeadStatus | '' { return status === 'new' || status === 'in_progress' || status === 'closed' ? status : '' }
function date(value: string) { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(parsed) }

export function LeadWorkflow({ client, leadId, onChanged }: { client: SupabaseClient; leadId: string; onChanged?: () => void }) {
  return <LeadWorkflowContent key={leadId} client={client} leadId={leadId} onChanged={onChanged} />
}

function LeadWorkflowContent({ client, leadId, onChanged }: { client: SupabaseClient; leadId: string; onChanged?: () => void }) {
  const [state, setState] = useState<Load<LeadWorkflowState | null>>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    loadLeadWorkflow(client, leadId).then(value => { if (active) setState({ kind: 'ready', value }) }, () => { if (active) setState({ kind: 'error' }) })
    return () => { active = false }
  }, [client, leadId, revision])
  const refresh = () => { setRevision(value => value + 1); onChanged?.() }
  return <section className="lead-workflow" aria-labelledby="lead-workflow-title">
    <h3 id="lead-workflow-title">Lead workflow</h3>
    {state.kind === 'loading' && <p role="status">Loading workflow…</p>}
    {state.kind === 'error' && <><p role="alert">We couldn’t load the workflow.</p><button type="button" className="lead-workflow-secondary" onClick={() => { setState({ kind: 'loading' }); setRevision(value => value + 1) }}>Try again</button></>}
    {state.kind === 'ready' && state.value === null && <p>Workflow actions are unavailable for this lead.</p>}
    {state.kind === 'ready' && state.value && <>
      {state.value.is_owner && <OwnerControls client={client} leadId={leadId} workflow={state.value} onChanged={refresh} />}
      <Notes client={client} leadId={leadId} />
    </>}
  </section>
}

function OwnerControls({ client, leadId, workflow, onChanged }: { client: SupabaseClient; leadId: string; workflow: LeadWorkflowState; onChanged: () => void }) {
  const [candidates, setCandidates] = useState<Load<AssignableRealtor[]>>({ kind: 'loading' })
  const [retry, setRetry] = useState(0)
  const [selection, setSelection] = useState('')
  const [busy, setBusy] = useState<'assignment' | 'status' | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  useEffect(() => {
    let active = true
    loadAssignableRealtors(client, leadId).then(value => { if (active) setCandidates({ kind: 'ready', value }) }, () => { if (active) setCandidates({ kind: 'error' }) })
    return () => { active = false }
  }, [client, leadId, retry, workflow.realtor_id])
  async function assign(event: FormEvent) {
    event.preventDefault()
    if (!selection || busy) return
    setBusy('assignment'); setFeedback(null)
    try {
      await assignLeadRealtor(client, leadId, selection)
      setSelection(''); setFeedback({ type: 'success', text: 'Realtor assignment updated.' }); onChanged()
    } catch { setFeedback({ type: 'error', text: 'Couldn’t update the assignment. Check the connection and try again.' }) }
    finally { setBusy(null) }
  }
  async function changeStatus(status: LeadStatus | '') {
    if (!status || busy) return
    setBusy('status'); setFeedback(null)
    try { await updateLeadStatus(client, leadId, status); setFeedback({ type: 'success', text: 'Lead status updated.' }); onChanged() }
    catch { setFeedback({ type: 'error', text: 'Couldn’t update the status. Please try again.' }) }
    finally { setBusy(null) }
  }
  async function removeAssignment() {
    if (busy || !workflow.realtor_id) return
    setBusy('assignment'); setFeedback(null)
    try { await assignLeadRealtor(client, leadId, null); setSelection(''); setFeedback({ type: 'success', text: 'Realtor assignment removed.' }); onChanged() }
    catch { setFeedback({ type: 'error', text: 'Couldn’t remove the assignment. Please try again.' }) }
    finally { setBusy(null) }
  }
  const assigned = candidates.kind === 'ready' ? candidates.value.find(person => person.user_id === workflow.realtor_id)?.display_name : undefined
  return <div className="lead-workflow-controls">
    <div className="lead-workflow-card">
      <h4>Realtor assignment</h4>
      <p>{workflow.realtor_id ? `Assigned to ${assigned || 'a realtor'}.` : 'No realtor assigned yet.'}</p>
      <p>Choose an accepted realtor connection. Contact details are not shared by this assignment.</p>
      {candidates.kind === 'loading' && <p role="status">Loading connections…</p>}
      {candidates.kind === 'error' && <><p role="alert">Couldn’t load realtor connections.</p><button type="button" className="lead-workflow-secondary" onClick={() => { setCandidates({ kind: 'loading' }); setRetry(value => value + 1) }}>Try again</button></>}
      {candidates.kind === 'ready' && candidates.value.length === 0 && <p>No eligible realtor connections are available.</p>}
      {candidates.kind === 'ready' && candidates.value.length > 0 && <form onSubmit={assign}>
        <label htmlFor="lead-realtor">Realtor</label>
        <select id="lead-realtor" value={selection} onChange={event => setSelection(event.target.value)} required disabled={busy !== null}>
          <option value="">Choose a realtor</option>
          {candidates.value.map(person => <option key={person.user_id} value={person.user_id}>{person.display_name || 'Render member'}</option>)}
        </select>
        <button type="submit" disabled={busy !== null || !selection || selection === workflow.realtor_id}>{busy === 'assignment' ? 'Saving…' : workflow.realtor_id ? 'Change assignment' : 'Assign realtor'}</button>
      </form>}
      {workflow.realtor_id && <button type="button" className="lead-workflow-secondary lead-workflow-remove" disabled={busy !== null} onClick={removeAssignment}>Remove assignment</button>}
    </div>
    <div className="lead-workflow-card">
      <h4>Progress</h4>
      <p>Update the stage as you work this inquiry.</p>
      <StatusForm key={workflow.status} current={workflow.status} busy={busy} onSubmit={changeStatus} />
    </div>
    {feedback && <p className="lead-workflow-feedback" role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
  </div>
}

function StatusForm({ current, busy, onSubmit }: { current: string; busy: 'assignment' | 'status' | null; onSubmit: (status: LeadStatus | '') => void }) {
  const [status, setStatus] = useState<LeadStatus | ''>(() => asStatus(current))
  function submit(event: FormEvent) { event.preventDefault(); onSubmit(status) }
  return <form onSubmit={submit}>
    <label htmlFor="lead-status">Lead status</label>
    <select id="lead-status" value={status} onChange={event => setStatus(asStatus(event.target.value))} required disabled={busy !== null}>
      <option value="" disabled>Choose a status</option>
      {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
    <button type="submit" disabled={busy !== null || !status || status === current}>{busy === 'status' ? 'Saving…' : 'Update status'}</button>
  </form>
}

function Notes({ client, leadId }: { client: SupabaseClient; leadId: string }) {
  const [notes, setNotes] = useState<Load<LeadNote[]>>({ kind: 'loading' })
  const [revision, setRevision] = useState(0)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  useEffect(() => {
    let active = true
    loadLeadNotes(client, leadId).then(value => { if (active) setNotes({ kind: 'ready', value }) }, () => { if (active) setNotes({ kind: 'error' }) })
    return () => { active = false }
  }, [client, leadId, revision])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!body.trim() || busy) return
    setBusy(true); setFeedback(null)
    try { await addLeadNote(client, leadId, body.trim()); setBody(''); setFeedback({ type: 'success', text: 'Note saved.' }); setRevision(value => value + 1) }
    catch { setFeedback({ type: 'error', text: 'Couldn’t save your note. Please try again.' }) }
    finally { setBusy(false) }
  }
  return <div className="lead-workflow-notes">
    <h4>Private notes</h4>
    <p>Only you can see your notes. They are not shared with other members, and are available while you have access to this lead.</p>
    <form onSubmit={submit}>
      <label htmlFor="lead-note">Add a note</label>
      <textarea id="lead-note" value={body} onChange={event => setBody(event.target.value)} maxLength={2000} rows={3} placeholder="Add a reminder or detail" disabled={busy} />
      <div className="lead-workflow-note-actions"><span>{body.length} / 2,000</span><button type="submit" disabled={busy || !body.trim()}>{busy ? 'Saving…' : 'Save note'}</button></div>
    </form>
    {feedback && <p role={feedback.type === 'error' ? 'alert' : 'status'}>{feedback.text}</p>}
    {notes.kind === 'loading' && <p role="status">Loading notes…</p>}
    {notes.kind === 'error' && <><p role="alert">Couldn’t load your notes.</p><button type="button" className="lead-workflow-secondary" onClick={() => { setNotes({ kind: 'loading' }); setRevision(value => value + 1) }}>Try again</button></>}
    {notes.kind === 'ready' && notes.value.length === 0 && <p>No notes yet.</p>}
    {notes.kind === 'ready' && notes.value.length > 0 && <ol className="lead-workflow-note-list">{notes.value.map(note => <li key={note.id}><time dateTime={note.created_at}>{date(note.created_at)}</time><p>{note.body}</p></li>)}</ol>}
    {notes.kind === 'ready' && notes.value.length === 100 && <p>Showing the 100 most recent notes.</p>}
  </div>
}
