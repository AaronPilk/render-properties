import { useEffect, useRef, useState } from 'react'
import { ContactRound, Bell, Building2, Inbox, LayoutDashboard, LogOut, MapPin, Menu, MessageCircle, Search, ShieldCheck, UserRound, Users, X } from 'lucide-react'
import { supabase } from '../auth/client'
import { useAuth } from '../auth/useAuth'
import { loadWorkspace, type WorkspaceData } from './data'
import { Connections } from '../matching/Connections'
import { RoleRequest } from '../onboarding/RoleRequest'
import { Messages } from '../messages/Messages'
import { ProfessionalProfile } from '../professional-profile/ProfessionalProfile'
import { LeadDetails } from '../member-leads/LeadDetails'
import { Notifications } from '../notifications/Notifications'
import { PushPreferences } from '../push/PushPreferences'
import { Contacts } from '../contacts/Contacts'
import { InviteAcceptance } from '../contacts/InviteAcceptance'
import { AccountSecurity } from '../account-security/AccountSecurity'
import { MemberBilling } from '../billing/BillingPanels'
import { MemberMarkets } from '../marketplace/Markets'
import { ProfessionalDirectory, ProfessionalDetail } from '../directory/Directory'
import { directoryReturnPath, pathForSection, professionalIdForPath, sectionForPath, type Section } from './navigation'
import './workspace.css'

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: WorkspaceData }
const sections: { label: Section; icon: typeof LayoutDashboard; group: string }[] = [
  { label: 'Overview', icon: LayoutDashboard, group: 'Discover' }, { label: 'Find professionals', icon: Search, group: 'Discover' },
  { label: 'Vendors', icon: Building2, group: 'Discover' }, { label: 'Leads', icon: Inbox, group: 'Your work' },
  { label: 'Markets', icon: MapPin, group: 'Your work' },
  { label: 'Connections', icon: Users, group: 'Your work' }, { label: 'Messages', icon: MessageCircle, group: 'Your work' },
  { label: 'Contacts', icon: ContactRound, group: 'Your work' }, { label: 'Profile', icon: UserRound, group: 'Account' },
]
const sectionGroups = [...new Set(sections.map(item => item.group))]
const mobileSections = sections.filter(item => ['Overview', 'Find professionals', 'Connections', 'Messages'].includes(item.label))
const moreSections = sections.filter(item => !mobileSections.includes(item))
function displayLabel(value: string) { return value.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase()) }
function safeDate(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date) }

export function Workspace() {
  const auth = useAuth()
  const userId = auth.session?.user.id
  const [section, setSection] = useState<Section>(() => sectionForPath(window.location.pathname, window.location.search))
  const [profileId, setProfileId] = useState<string | null>(() => professionalIdForPath(window.location.pathname))
  const [moreOpen, setMoreOpen] = useState(false)
  const moreDialog = useRef<HTMLDialogElement>(null)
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
      const next = sectionForPath(window.location.pathname, window.location.search)
      setSection(next)
      setProfileId(professionalIdForPath(window.location.pathname))
      if (next === 'Overview') { setState({ status: 'loading' }); setReload(value => value + 1) }
    }
    window.addEventListener('popstate', restoreSection)
    return () => window.removeEventListener('popstate', restoreSection)
  }, [])

  useEffect(() => {
    const dialog = moreDialog.current
    if (moreOpen && dialog && !dialog.open) dialog.showModal()
    else if (!moreOpen && dialog?.open) dialog.close()
  }, [moreOpen])

  if (auth.status !== 'signed-in') return null
  const data = state.status === 'ready' ? state.data : null
  const name = data?.profile?.first_name || data?.profile?.display_name || 'there'
  const accountName = data?.profile?.display_name || [data?.profile?.first_name, data?.profile?.last_name].filter(Boolean).join(' ') || 'Your account'
  const go = (next: Section) => {
    setMoreOpen(false)
    if (next === section && !profileId) return
    window.history.pushState(null, '', pathForSection(next))
    setSelectedLead(null)
    setProfileId(null)
    setSection(next)
    if (next === 'Overview') { setState({ status: 'loading' }); setReload(value => value + 1) }
    window.scrollTo({ top: 0 })
    requestAnimationFrame(() => document.getElementById('workspace-main')?.focus({ preventScroll: true }))
  }
  return <div className="workspace-shell">
    <a className="skip-link" href="#workspace-main">Skip to workspace</a>
    <aside className="workspace-sidebar">
      <a className="workspace-brand" href="/" aria-label="Render home"><img className="workspace-brand-logo" src="/media/render-logo-dark.webp" width="367" height="94" alt=""/></a>
      <nav aria-label="Workspace">{sectionGroups.map(group => <div className="workspace-nav-group" key={group}><p className="workspace-label">{group}</p>{sections.filter(item => item.group === group).map(({ label, icon: Icon }) => <button key={label} className={section === label ? 'current' : ''} aria-current={section === label ? 'page' : undefined} onClick={() => go(label)}><Icon size={19}/>{label}</button>)}</div>)}</nav>
      {data?.roles.includes('admin') && <a className="workspace-admin-link" href="/app/admin"><ShieldCheck size={18}/> Admin dashboard</a>}
      <div className="workspace-sidebar-foot"><span className="workspace-avatar" aria-hidden="true">{accountName.slice(0, 1).toUpperCase()}</span><span>{accountName}</span></div>
    </aside>
    <div className="workspace-content">
      <header className="workspace-top"><a className="workspace-mobile-logo" href="/" aria-label="Render home"><img src="/media/render-logo-mark-light.webp" alt="" /></a><div className="workspace-breadcrumb">Workspace <span>/</span> <strong>{section}</strong></div><div className="workspace-top-actions"><button className="workspace-signout" type="button" aria-label="Notifications" aria-current={section === 'Notifications' ? 'page' : undefined} onClick={() => go('Notifications')}><Bell size={18}/><span>Updates</span></button>{data?.roles.includes('admin') && <a className="workspace-mobile-admin" href="/app/admin">Admin</a>}<button className="workspace-signout" onClick={async () => { const result = await auth.signOut(); if (!result.ok) setSignOutError(result.message) }}><LogOut size={16}/> Sign out</button></div></header>
      <main id="workspace-main" className="workspace-main" tabIndex={-1}>
        {signOutError && <p className="workspace-error" role="alert">{signOutError}</p>}
        {state.status === 'loading' && <div className="workspace-loading" role="status">Loading your workspace…</div>}
        {state.status === 'error' && <div className="workspace-card workspace-empty" role="alert"><h1>We couldn’t load your workspace.</h1><p>Check your connection and try again. If this is a new environment, the database may not be configured yet.</p><button className="workspace-primary" onClick={() => { setState({ status: 'loading' }); setReload(n => n + 1) }}>Try again</button></div>}
        {data && <>
          <div className="workspace-heading"><p className="workspace-eyebrow">RENDER WORKSPACE</p><h1>{profileId ? 'Professional profile' : section === 'Overview' ? `Good to see you, ${name}.` : section}</h1><p>{profileId ? 'Get to know the people in your network.' : section === 'Overview' ? 'Your work and connections, together in one place.' : section === 'Find professionals' ? 'Find realtors and loan officers, explore their profiles, and grow your network.' : section === 'Vendors' ? 'Discover businesses and services for your next transaction.' : section === 'Markets' ? 'Your professional setup and the markets where you work.' : section === 'Leads' ? 'Opportunities shared with you.' : section === 'Connections' ? 'Your professional network.' : section === 'Messages' ? 'Your conversations in one place.' : section === 'Notifications' ? 'Updates on your work and connections.' : section === 'Contacts' ? 'Bring your contacts together and choose who to invite.' : section === 'Invitation' ? 'Connect with someone you know.' : 'Your professional details.'}</p></div>
          {section === 'Overview' && <><div className="workspace-welcome"><span>BUILD YOUR NETWORK</span><h2>Find your next<br/>professional connection.</h2><p>Connect with realtors, loan officers, and vendors near you or in your next market.</p><div className="workspace-welcome-actions"><button onClick={() => go('Find professionals')}>Find professionals</button><button onClick={() => go('Vendors')}>Browse vendors</button></div></div><div className="workspace-cards"><button onClick={() => go('Leads')}><Inbox/><strong>{data.leads.length}</strong><span>Visible leads</span></button><button onClick={() => go('Connections')}><Users/><strong>{data.matches.filter(match => match.status === 'accepted').length}</strong><span>Connections</span></button><button onClick={() => go('Profile')}><UserRound/><strong>Your profile</strong><span>Manage your details and directory listing</span></button></div><p className="workspace-disclaimer">Counts show up to 50 records visible to your account.</p></>}
          {profileId && supabase && <ProfessionalDetail key={profileId} client={supabase} userId={userId!} roles={data.roles} profileId={profileId} backHref={directoryReturnPath(window.location.search)} />}
          {!profileId && (section === 'Find professionals' || section === 'Vendors') && supabase && <ProfessionalDirectory key={section} client={supabase} userId={userId!} roles={data.roles} mode={section === 'Vendors' ? 'vendors' : 'professionals'} />}
          {section === 'Leads' && (selectedLead && supabase ? <LeadDetails client={supabase} leadId={selectedLead} onBack={() => { setSelectedLead(null); setReload(n => n + 1) }} /> : <div className="workspace-card"><h2>Your leads</h2>{data.leads.length ? <div className="workspace-list">{data.leads.map(lead => <article key={lead.id}><div><strong>{displayLabel(lead.lead_type)} inquiry</strong><p>{[lead.city, lead.state].filter(Boolean).join(', ') || 'Location not provided'}{safeDate(lead.created_at) && ` · ${safeDate(lead.created_at)}`}</p></div><span>{displayLabel(lead.status)} <button className="workspace-lead-open" type="button" onClick={() => setSelectedLead(lead.id)}>View details<span className="visually-hidden"> for {displayLabel(lead.lead_type)} inquiry</span></button></span></article>)}</div> : <div className="workspace-empty"><Inbox size={26}/><h2>No leads shared with you yet</h2><p>When an opportunity is shared with you, it will appear here.</p></div>}</div>)}
          {section === 'Connections' && supabase && <Connections client={supabase} userId={userId!} roles={data.roles} />}
          {section === 'Messages' && supabase && <Messages client={supabase} userId={userId!} />}
          {section === 'Markets' && supabase && <MemberMarkets client={supabase} onRoleSaved={() => setReload(n => n + 1)} />}
          {section === 'Profile' && supabase && <><ProfessionalProfile key={userId} client={supabase} userId={userId!} roles={data.roles} onSaved={() => setReload(n => n + 1)} /><section className="workspace-card"><h2>Professional setup and markets</h2><p>Add your loan officer or Realtor credentials and choose the markets you are authorized to serve.</p><button type="button" className="workspace-primary" onClick={() => go('Markets')}>Manage professional setup</button></section><RoleRequest client={supabase} vendorOnly /><AccountSecurity client={supabase} mfaEnforced /><details className="workspace-card"><summary>Historical billing records</summary><MemberBilling client={supabase} /></details></>}
          {section === 'Notifications' && supabase && <><PushPreferences client={supabase} /><Notifications client={supabase} /></>}
          {section === 'Contacts' && supabase && <Contacts client={supabase} userId={userId!} roles={data.roles} />}
          {section === 'Invitation' && supabase && <InviteAcceptance client={supabase} userId={userId!} roles={data.roles} />}
        </>}
      </main>
      <nav className="workspace-mobile-nav" aria-label="Mobile workspace">{mobileSections.map(({ label, icon: Icon }) => <button key={label} className={section === label ? 'current' : ''} aria-current={section === label ? 'page' : undefined} onClick={() => go(label)}><Icon size={19}/><span>{label === 'Find professionals' ? 'Search' : label}</span></button>)}<button type="button" className={moreSections.some(item => item.label === section) ? 'current' : ''} aria-haspopup="dialog" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)}><Menu size={19}/><span>More</span></button></nav>
      <dialog ref={moreDialog} className="workspace-more-dialog" aria-labelledby="workspace-more-title" onClose={() => setMoreOpen(false)} onClick={event => { if (event.target === event.currentTarget) setMoreOpen(false) }}><div className="workspace-more-sheet"><header><h2 id="workspace-more-title">Your workspace</h2><button type="button" aria-label="Close workspace menu" onClick={() => setMoreOpen(false)}><X size={20}/></button></header><nav aria-label="More workspace destinations">{moreSections.map(({ label, icon: Icon }) => <button key={label} type="button" onClick={() => go(label)}><Icon size={20}/>{label}</button>)}<button type="button" onClick={() => go('Notifications')}><Bell size={20}/>Updates</button>{data?.roles.includes('admin') && <a href="/app/admin"><ShieldCheck size={20}/>Admin dashboard</a>}</nav></div></dialog>
    </div>
  </div>
}
