import { useEffect, useState } from 'react'
import { ArrowRight, Bell, LayoutDashboard, LogOut, MessageCircle, ShieldCheck, UserRound, Users } from 'lucide-react'
import { supabase } from '../auth/client'
import { useAuth } from '../auth/useAuth'
import { loadWorkspace, type WorkspaceData } from './data'
import { Connections } from '../matching/Connections'
import { RoleRequest } from '../onboarding/RoleRequest'
import { Messages } from '../messages/Messages'
import { ProfessionalProfile } from '../professional-profile/ProfessionalProfile'
import { LeadDetails } from '../member-leads/LeadDetails'
import { Notifications } from '../notifications/Notifications'
import { AccountSecurity } from '../account-security/AccountSecurity'
import { MemberBilling } from '../billing/BillingPanels'
import { MemberTerritories } from '../territories/Territories'
import { pathForSection, sectionForPath, type Section } from './navigation'
import './workspace.css'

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
  const [section, setSection] = useState<Section>(() => sectionForPath(window.location.pathname))
  const [reload, setReload] = useState(0)
  const [selectedLead, setSelectedLead] = useState<string | null>(null)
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

  useEffect(() => {
    const restoreSection = () => {
      const next = sectionForPath(window.location.pathname)
      setSection(next)
      if (next === 'Overview') { setState({ status: 'loading' }); setReload(value => value + 1) }
    }
    window.addEventListener('popstate', restoreSection)
    return () => window.removeEventListener('popstate', restoreSection)
  }, [])

  if (auth.status !== 'signed-in') return null
  const data = state.status === 'ready' ? state.data : null
  const name = data?.profile?.first_name || data?.profile?.display_name || 'there'
  const go = (next: Section) => {
    if (next === section) return
    window.history.pushState(null, '', pathForSection(next))
    setSelectedLead(null)
    setSection(next)
    if (next === 'Overview') { setState({ status: 'loading' }); setReload(value => value + 1) }
    window.scrollTo({ top: 0 })
  }
  return <div className="workspace-shell">
    <a className="skip-link" href="#workspace-main">Skip to workspace</a>
    <aside className="workspace-sidebar">
      <a href="/" aria-label="Render home"><img src="/render-logo.png" alt="Render Properties" /></a>
      <p className="workspace-label">YOUR WORKSPACE</p>
      <nav aria-label="Workspace">{sections.map(({ label, icon: Icon }) => <button key={label} className={section === label ? 'current' : ''} aria-current={section === label ? 'page' : undefined} onClick={() => go(label)}><Icon size={19}/>{label}</button>)}</nav>
      {data?.roles.includes('admin') && <a className="workspace-admin-link" href="/app/admin"><ShieldCheck size={18}/> Admin dashboard</a>}
      <div className="workspace-sidebar-foot"><ShieldCheck size={18}/><span>Connected workspace</span></div>
    </aside>
    <div className="workspace-content">
      <header className="workspace-top"><a className="workspace-mobile-logo" href="/"><img src="/render-logo.png" alt="Render home" /></a><div className="workspace-breadcrumb">Workspace <span>/</span> <strong>{section}</strong></div><div className="workspace-top-actions"><button className="workspace-signout" type="button" aria-label="Notifications" aria-current={section === 'Notifications' ? 'page' : undefined} onClick={() => go('Notifications')}><Bell size={18}/><span>Updates</span></button>{data?.roles.includes('admin') && <a className="workspace-mobile-admin" href="/app/admin">Admin</a>}<button className="workspace-signout" onClick={async () => { const result = await auth.signOut(); if (!result.ok) setSignOutError(result.message) }}><LogOut size={16}/> Sign out</button></div></header>
      <main id="workspace-main" className="workspace-main" tabIndex={-1}>
        {signOutError && <p className="workspace-error" role="alert">{signOutError}</p>}
        {state.status === 'loading' && <div className="workspace-loading" role="status">Loading your workspace…</div>}
        {state.status === 'error' && <div className="workspace-card workspace-empty" role="alert"><h1>We couldn’t load your workspace.</h1><p>Check your connection and try again. If this is a new environment, the database may not be configured yet.</p><button className="workspace-primary" onClick={() => { setState({ status: 'loading' }); setReload(n => n + 1) }}>Try again</button></div>}
        {data && <>
          <div className="workspace-heading"><p className="workspace-eyebrow">RENDER WORKSPACE</p><h1>{section === 'Overview' ? `Good to see you, ${name}.` : section}</h1><p>{section === 'Overview' ? 'Your work and connections, together in one place.' : section === 'Leads' ? 'Opportunities shared with you.' : section === 'Connections' ? 'Your professional network.' : section === 'Messages' ? 'Your conversations in one place.' : section === 'Notifications' ? 'Updates on your work and connections.' : 'Your professional details.'}</p></div>
          {section === 'Overview' && <><div className="workspace-welcome"><span>YOUR WORKSPACE</span><h2>Good work starts with<br/>good connections.</h2><p>Everything you need to keep your relationships and opportunities moving.</p><button onClick={() => go('Leads')}>View your leads <ArrowRight size={16}/></button></div><div className="workspace-cards"><button onClick={() => go('Leads')}><ShieldCheck/><strong>{data.leads.length}</strong><span>Visible leads</span></button><button onClick={() => go('Connections')}><Users/><strong>{data.matches.filter(match => match.status === 'accepted').length}</strong><span>Connections</span></button><button onClick={() => go('Profile')}><UserRound/><strong>Profile</strong><span>View your details</span></button></div><p className="workspace-disclaimer">Counts show up to 50 records visible to your account.</p></>}
          {section === 'Leads' && (selectedLead && supabase ? <LeadDetails client={supabase} leadId={selectedLead} onBack={() => { setSelectedLead(null); setReload(n => n + 1) }} /> : <div className="workspace-card"><h2>Your leads</h2>{data.leads.length ? <div className="workspace-list">{data.leads.map(lead => <article key={lead.id}><div><strong>{displayLabel(lead.lead_type)} inquiry</strong><p>{[lead.city, lead.state].filter(Boolean).join(', ') || 'Location not provided'}{safeDate(lead.created_at) && ` · ${safeDate(lead.created_at)}`}</p></div><span>{displayLabel(lead.status)} <button className="workspace-lead-open" type="button" onClick={() => setSelectedLead(lead.id)}>View details<span className="visually-hidden"> for {displayLabel(lead.lead_type)} inquiry</span></button></span></article>)}</div> : <div className="workspace-empty"><ShieldCheck size={26}/><h2>No leads shared with you yet</h2><p>When an opportunity is shared with you, it will appear here.</p></div>}</div>)}
          {section === 'Connections' && supabase && <Connections client={supabase} userId={userId!} roles={data.roles} />}
          {section === 'Messages' && supabase && <Messages client={supabase} userId={userId!} />}
          {section === 'Profile' && supabase && <><ProfessionalProfile key={userId} client={supabase} userId={userId!} onSaved={() => setReload(n => n + 1)} /><RoleRequest client={supabase} /><AccountSecurity client={supabase} mfaEnforced /><MemberBilling client={supabase} />{data.roles.includes('lender') && <MemberTerritories client={supabase} />}</>}
          {section === 'Notifications' && supabase && <Notifications client={supabase} />}
        </>}
      </main>
      <nav className="workspace-mobile-nav" aria-label="Mobile workspace">{sections.map(({ label, icon: Icon }) => <button key={label} className={section === label ? 'current' : ''} aria-current={section === label ? 'page' : undefined} onClick={() => go(label)}><Icon size={19}/><span>{label}</span></button>)}</nav>
    </div>
  </div>
}
