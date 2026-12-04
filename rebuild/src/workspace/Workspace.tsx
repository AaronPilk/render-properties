import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, LayoutDashboard, LogOut, MessageCircle, ShieldCheck, UserRound, Users } from 'lucide-react'
import { supabase } from '../auth/client'
import { useAuth } from '../auth/useAuth'
import { loadWorkspace, saveProfile, type Profile, type WorkspaceData } from './data'
import './workspace.css'

type Section = 'Overview' | 'Leads' | 'Connections' | 'Messages' | 'Profile'
type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: WorkspaceData }
const sections: { label: Section; icon: typeof LayoutDashboard }[] = [
  { label: 'Overview', icon: LayoutDashboard }, { label: 'Leads', icon: ShieldCheck },
  { label: 'Connections', icon: Users }, { label: 'Messages', icon: MessageCircle },
  { label: 'Profile', icon: UserRound },
]
function displayLabel(value: string) { return value.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase()) }
function safeDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date) }

export function Workspace() {
  const auth = useAuth()
  const userId = auth.session?.user.id
  const [section, setSection] = useState<Section>('Overview')
  const [reload, setReload] = useState(0)
  const [state, setState] = useState<State>({ status: 'loading' })
  const [signOutError, setSignOutError] = useState('')

  useEffect(() => {
    if (!supabase || !userId) return
    let active = true
    loadWorkspace(supabase, userId).then(
      data => { if (active) setState({ status: 'ready', data }) },
      () => { if (active) setState({ status: 'error' }) },
    )
    return () => { active = false }
  }, [userId, reload])

  if (auth.status !== 'signed-in') return null
  const data = state.status === 'ready' ? state.data : null
  const name = data?.profile?.first_name || data?.profile?.display_name || 'there'
  const go = (next: Section) => { setSection(next); window.scrollTo({ top: 0 }) }
  return <div className="workspace-shell">
    <a className="skip-link" href="#workspace-main">Skip to workspace</a>
    <aside className="workspace-sidebar">
      <a href="/" aria-label="Render home"><img src="/render-logo.png" alt="Render Properties" /></a>
      <p className="workspace-label">YOUR WORKSPACE</p>
      <nav aria-label="Workspace">{sections.map(({ label, icon: Icon }) => <button key={label} className={section === label ? 'current' : ''} aria-current={section === label ? 'page' : undefined} onClick={() => go(label)}><Icon size={19}/>{label}</button>)}</nav>
      <div className="workspace-sidebar-foot"><ShieldCheck size={18}/><span>Connected workspace</span></div>
    </aside>
    <div className="workspace-content">
      <header className="workspace-top"><a className="workspace-mobile-logo" href="/"><img src="/render-logo.png" alt="Render home" /></a><div className="workspace-breadcrumb">Workspace <span>/</span> <strong>{section}</strong></div><button className="workspace-signout" onClick={async () => { const result = await auth.signOut(); if (!result.ok) setSignOutError(result.message) }}><LogOut size={16}/> Sign out</button></header>
      <main id="workspace-main" className="workspace-main" tabIndex={-1}>
        {signOutError && <p className="workspace-error" role="alert">{signOutError}</p>}
        {state.status === 'loading' && <div className="workspace-loading" role="status">Loading your workspace…</div>}
        {state.status === 'error' && <div className="workspace-card workspace-empty" role="alert"><h1>We couldn’t load your workspace.</h1><p>Check your connection and try again. If this is a new environment, the database may not be configured yet.</p><button className="workspace-primary" onClick={() => { setState({ status: 'loading' }); setReload(n => n + 1) }}>Try again</button></div>}
        {data && <>
          <div className="workspace-heading"><p className="workspace-eyebrow">RENDER WORKSPACE</p><h1>{section === 'Overview' ? `Good to see you, ${name}.` : section}</h1><p>{section === 'Overview' ? 'Your work and connections, together in one place.' : section === 'Leads' ? 'Opportunities shared with you.' : section === 'Connections' ? 'Your professional network.' : section === 'Messages' ? 'Your conversations in one place.' : 'Your professional details.'}</p></div>
          {section === 'Overview' && <><div className="workspace-welcome"><span>YOUR WORKSPACE</span><h2>Good work starts with<br/>good connections.</h2><p>Everything you need to keep your relationships and opportunities moving.</p><button onClick={() => go('Leads')}>View your leads <ArrowRight size={16}/></button></div><div className="workspace-cards"><button onClick={() => go('Leads')}><ShieldCheck/><strong>{data.leads.length}</strong><span>Visible leads</span></button><button onClick={() => go('Connections')}><Users/><strong>{data.matches.length}</strong><span>Visible connections</span></button><button onClick={() => go('Profile')}><UserRound/><strong>Profile</strong><span>View your details</span></button></div><p className="workspace-disclaimer">Counts show up to 50 records visible to your account.</p></>}
          {section === 'Leads' && <div className="workspace-card"><h2>Your leads</h2>{data.leads.length ? <div className="workspace-list">{data.leads.map(lead => <article key={lead.id}><div><strong>{displayLabel(lead.lead_type)} inquiry</strong><p>{[lead.city, lead.state].filter(Boolean).join(', ') || 'Location not provided'}{safeDate(lead.created_at) && ` · ${safeDate(lead.created_at)}`}</p></div><span>{displayLabel(lead.status)}</span></article>)}</div> : <div className="workspace-empty"><ShieldCheck size={26}/><h2>No leads shared with you yet</h2><p>When an opportunity is shared with you, it will appear here.</p></div>}</div>}
          {section === 'Connections' && <div className="workspace-card"><h2>Your connections</h2>{data.matches.length ? <div className="workspace-list">{data.matches.map(match => <article key={match.id}><div><strong>Connection</strong><p>Created {safeDate(match.created_at)}</p></div><span>{displayLabel(match.status)}</span></article>)}</div> : <div className="workspace-empty"><Users size={26}/><h2>Your network starts here</h2><p>Connections will appear here when they’re available to your account.</p></div>}</div>}
          {section === 'Messages' && <div className="workspace-card workspace-empty"><MessageCircle size={26}/><h2>Messages are coming soon</h2><p>Messaging is still being set up for the new workspace.</p></div>}
          {section === 'Profile' && <ProfileEditor key={userId} profile={data.profile} roles={data.roles} userId={userId!} onSaved={() => { setState({ status: 'loading' }); setReload(n => n + 1) }} />}
        </>}
      </main>
      <nav className="workspace-mobile-nav" aria-label="Mobile workspace">{sections.map(({ label, icon: Icon }) => <button key={label} className={section === label ? 'current' : ''} aria-current={section === label ? 'page' : undefined} onClick={() => go(label)}><Icon size={19}/><span>{label}</span></button>)}</nav>
    </div>
  </div>
}

function ProfileEditor({ profile, roles, userId, onSaved }: { profile: Profile | null; roles: string[]; userId: string; onSaved: () => void }) {
  const [fields, setFields] = useState({ display_name: profile?.display_name ?? '', first_name: profile?.first_name ?? '', last_name: profile?.last_name ?? '', bio: profile?.bio ?? '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || saving) return
    setSaving(true)
    setError('')
    try { await saveProfile(supabase, userId, Boolean(profile), fields); onSaved() }
    catch { setError('We couldn’t save your profile. Please try again.') }
    finally { setSaving(false) }
  }
  return <div className="workspace-card"><h2>Your profile</h2><p className="workspace-disclaimer">Account roles: {roles.length ? roles.map(displayLabel).join(', ') : 'Not assigned'}</p>
    <form className="profile-form" onSubmit={submit}>
      <label>Display name<input maxLength={120} value={fields.display_name} onChange={event => setFields({ ...fields, display_name: event.target.value })}/></label>
      <label>First name<input maxLength={100} value={fields.first_name} onChange={event => setFields({ ...fields, first_name: event.target.value })}/></label>
      <label>Last name<input maxLength={100} value={fields.last_name} onChange={event => setFields({ ...fields, last_name: event.target.value })}/></label>
      <label>About<textarea maxLength={2000} rows={5} value={fields.bio} onChange={event => setFields({ ...fields, bio: event.target.value })}/></label>
      {error && <p role="alert" className="workspace-error">{error}</p>}
      <button className="workspace-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
    </form></div>
}
