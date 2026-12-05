import { useEffect, useState } from 'react'
import { ArrowLeft, Building2, CircleHelp, LogOut, RefreshCw, ShieldCheck, Users } from 'lucide-react'
import { supabase } from '../auth/client'
import { useAuth } from '../auth/useAuth'
import { loadAdminDashboard, type AdminResult } from './data'
import { AdminMfa } from './AdminMfa'
import { RoleReview } from '../onboarding/RoleReview'
import { LeadAccess } from './lead-access/LeadAccess'
import { ProvisioningQueue } from '../provisioning/ProvisioningQueue'
import { InquiryInbox } from './inquiries/InquiryInbox'
import { LeadAllocation } from './lead-allocation/LeadAllocation'
import { ContactPermissions } from './contact-permissions/ContactPermissions'
import { AdminBilling } from '../billing/BillingPanels'
import { AdminStripeLink } from '../billing/AdminStripeLink'
import { MarketSettings } from '../marketplace/MarketSettings'
import './admin.css'

type State = { status: 'loading' } | { status: 'error' } | AdminResult
const adminGroups = [
  { id: 'admin-overview', label: 'Overview' },
  { id: 'admin-people', label: 'People and access' },
  { id: 'admin-leads', label: 'Leads' },
  { id: 'admin-markets', label: 'Markets' },
  { id: 'admin-billing', label: 'Billing history' },
]
function label(value: string) { return value.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase()) }
function date(value: string) { const parsed = new Date(value); return Number.isNaN(parsed.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(parsed) }

export function AdminWorkspace() {
  const auth = useAuth()
  const userId = auth.session?.user.id
  const [attempt, setAttempt] = useState(0)
  const [leadOptionsVersion, setLeadOptionsVersion] = useState(0)
  const [state, setState] = useState<State>({ status: 'loading' })
  const [signOutError, setSignOutError] = useState('')
  useEffect(() => {
    if (!supabase || !userId) return
    let active = true
    loadAdminDashboard(supabase, userId).then(
      result => { if (active) setState(result) },
      () => { if (active) setState({ status: 'error' }) },
    )
    return () => { active = false }
  }, [userId, attempt])
  if (auth.status !== 'signed-in') return null
  const refresh = () => { setState({ status: 'loading' }); setAttempt(value => value + 1) }

  return <div className="admin-shell">
    <a className="skip-link" href="#admin-main">Skip to admin dashboard</a>
    <header className="admin-header">
      <a className="admin-brand" href="/app/" aria-label="Render workspace"><img className="admin-brand-logo" src="/media/render-logo-dark.webp" width="367" height="94" alt="" /></a>
      <span className="admin-header-label"><ShieldCheck size={16} /> Admin</span>
      <a className="admin-back" href="/app/"><ArrowLeft size={16}/> <span>Workspace</span></a>
      <button className="admin-signout" onClick={async () => { const result = await auth.signOut(); if (!result.ok) setSignOutError(result.message) }}><LogOut size={16}/> Sign out</button>
    </header>
    <main className="admin-main" id="admin-main" tabIndex={-1}>
      <div className="admin-heading"><div><p>RENDER ADMIN</p><h1>Admin dashboard</h1><span>Manage markets, professional accounts, leads and billing history.</span></div>
        {state.status === 'ready' && <button className="admin-refresh" onClick={refresh}><RefreshCw size={16}/> Refresh</button>}
      </div>
      {signOutError && <p className="admin-error" role="alert">{signOutError}</p>}
      {state.status === 'loading' && <div className="admin-card admin-state" role="status">Checking access and loading your dashboard…</div>}
      {state.status === 'forbidden' && <div className="admin-card admin-state" role="alert"><ShieldCheck size={26}/><h2>Admin access required</h2><p>This account does not have access to the admin dashboard.</p><a href="/app/">Return to workspace</a></div>}
      {state.status === 'mfa-required' && supabase && <AdminMfa client={supabase} onVerified={refresh} />}
      {state.status === 'error' && <div className="admin-card admin-state" role="alert"><CircleHelp size={26}/><h2>Dashboard unavailable</h2><p>We couldn’t verify access or load the dashboard. Please try again.</p><button onClick={refresh}>Try again</button></div>}
      {state.status === 'ready' && <>
        <nav className="admin-jump" aria-label="Admin sections">{adminGroups.map(group => <a key={group.id} href={`#${group.id}`}>{group.label}</a>)}</nav>
        <section className="admin-group" id="admin-overview" aria-labelledby="admin-overview-title"><h2 className="admin-group-title" id="admin-overview-title">Overview</h2>
        <div className="admin-stats" aria-label="System totals">
          <article className="admin-card"><span><Users size={18}/> Profiles</span><strong>{state.data.profiles.toLocaleString()}</strong><small>Profiles in the new system</small></article>
          <article className="admin-card"><span><Building2 size={18}/> Leads</span><strong>{state.data.leads.toLocaleString()}</strong><small>All inquiry types</small></article>
          <article className="admin-card"><span><Users size={18}/> Connections</span><strong>{state.data.matches.toLocaleString()}</strong><small>All match records</small></article>
        </div>
        <section className="admin-card admin-leads"><div className="admin-section-heading"><div><p>RECENT ACTIVITY</p><h2>Recent leads</h2></div><span>Latest 10</span></div>
          {state.data.recentLeads.length ? <ul>{state.data.recentLeads.map(lead => <li key={lead.id}><div><strong>{label(lead.type)} inquiry</strong><small>{[lead.city, lead.state].filter(Boolean).join(', ') || 'Location not provided'} · {date(lead.createdAt)}</small></div><span>{label(lead.status)}</span></li>)}</ul> : <div className="admin-empty"><Building2 size={23}/><h3>No leads yet</h3><p>New inquiries will appear here once lead intake is connected.</p></div>}
        </section>
        </section>
        <section className="admin-group" id="admin-people" aria-labelledby="admin-people-title"><h2 className="admin-group-title" id="admin-people-title">People and access</h2>
        <RoleReview client={supabase} />
        <ProvisioningQueue client={supabase} />
        </section>
        <section className="admin-group" id="admin-leads" aria-labelledby="admin-leads-title"><h2 className="admin-group-title" id="admin-leads-title">Leads</h2>
        <InquiryInbox client={supabase} onConverted={() => { setLeadOptionsVersion(value => value + 1); setAttempt(value => value + 1) }} />
        {supabase && <LeadAccess key={leadOptionsVersion} client={supabase} />}
        {supabase && <LeadAllocation key={`allocation-${leadOptionsVersion}`} client={supabase} />}
        {supabase && <ContactPermissions key={`contacts-${leadOptionsVersion}`} client={supabase} />}
        </section>
        <section className="admin-group" id="admin-markets" aria-labelledby="admin-markets-title"><h2 className="admin-group-title" id="admin-markets-title">Markets</h2>{supabase && <MarketSettings client={supabase} />}</section>
        <section className="admin-group" id="admin-billing" aria-labelledby="admin-billing-title"><h2 className="admin-group-title" id="admin-billing-title">Billing history</h2>
        {supabase && <><AdminBilling client={supabase} /><AdminStripeLink client={supabase} /></>}
        </section>
        <p className="admin-note"><ShieldCheck size={16}/> Market settings and account changes are recorded. Historical billing and territory records are preserved; territories are no longer offered.</p>
      </>}
    </main>
  </div>
}
