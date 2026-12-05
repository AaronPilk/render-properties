import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Building2, MapPin, Store, Users } from 'lucide-react'
import { loadDirectoryProfile, loadDirectorySettings, loadVendorCategories, saveDirectorySettings, searchDirectory, type DirectoryProfile } from './data'
import { requestMatch, respondToMatch } from '../matching/data'
import { directoryBackHref, directoryFiltersFromSearch, directoryPath, directorySearch, emptyDirectoryFilters, professionalProfileHref, safeBusinessWebsite, type DirectoryFilters, type DirectoryMode } from './navigation'
import { LocationPicker, LocationWelcome } from './LocationPicker'
import { deviceLocation, directoryGeographicQuery, filtersForLocation, findDirectoryLocations, locationFromFilters, nearestDirectoryLocation, rememberLocationOffer, shouldOfferLocation, type DirectoryLocation } from './geography'
import './directory.css'

type Category = { slug: string; name: string }
type SharedProps = { client: SupabaseClient; userId: string; roles: string[] }
type SearchState = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; items: DirectoryProfile[]; total: number; page: number; pageSize: number }
const roleLabel = (role: string) => role === 'lender' ? 'Loan officer' : role === 'realtor' ? 'Realtor' : role === 'vendor' ? 'Vendor' : ''
function nameFor(profile: DirectoryProfile) { return profile.display_name || profile.company_name || 'Render professional' }
function locationFor(profile: DirectoryProfile) { return [profile.city, profile.state_code, profile.postal_code].filter(Boolean).join(', ') }
function locationStorage(): Storage | undefined { try { return window.sessionStorage } catch { return undefined } }
function offerLocationWelcome(userId: string): boolean {
  const fromProfile = document.referrer && new URL(document.referrer).pathname.startsWith('/app/professionals/')
  const historyReturn = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'back_forward'
  return shouldOfferLocation(userId, fromProfile || historyReturn ? '?returning=1' : window.location.search, locationStorage())
}
function Initials({ profile, large = false }: { profile: DirectoryProfile; large?: boolean }) {
  const initials = nameFor(profile).trim().split(/\s+/).slice(0, 2).map(part => [...part][0]).join('').toUpperCase()
  return <span className={`directory-avatar${large ? ' directory-avatar-large' : ''}`} aria-hidden="true">{initials}</span>
}
function RoleTags({ profile }: { profile: DirectoryProfile }) { return <div className="directory-tags">{profile.roles.filter(role => roleLabel(role)).map(role => <span key={role}>{roleLabel(role)}</span>)}{profile.vendor_category_names.map(name => <span key={name} className="directory-category">{name}</span>)}</div> }

function ConnectionActions({ client, profile, userId, onChanged }: { client: SupabaseClient; profile: DirectoryProfile; userId: string; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const locked = useRef(false)
  async function act(work: () => Promise<void>, success: string) {
    if (locked.current) return
    locked.current = true; setBusy(true); setError(''); setNotice('')
    try { await work(); setNotice(success); onChanged() }
    catch { setError('The connection could not be updated. Refresh this profile before trying again.') }
    finally { locked.current = false; setBusy(false) }
  }
  return <div className="directory-relationship">
    {profile.user_id === userId ? <a className="directory-button directory-button-secondary" href="/app/profile">Edit your profile</a> : profile.connection_status === 'accepted' && profile.connection_id ? <><span className="directory-connection-status">Connected</span><a className="directory-button" href={`/app/messages?connection=${encodeURIComponent(profile.connection_id)}`}>Message</a></> : profile.connection_status === 'pending' ? <>
      <span className="directory-connection-status">{profile.connection_direction === 'received' ? 'Connection request received' : 'Connection request sent'}</span>
      {profile.connection_direction === 'received' && profile.connection_id ? <div className="directory-actions"><button className="directory-button" type="button" disabled={busy} onClick={() => act(() => respondToMatch(client, profile.connection_id!, 'accepted'), 'Connection accepted.')}>{busy ? 'Updating…' : 'Accept connection'}</button><button className="directory-button directory-button-secondary" type="button" disabled={busy} onClick={() => act(() => respondToMatch(client, profile.connection_id!, 'declined'), 'Connection request declined.')}>Decline</button></div> : <a className="directory-text-link" href="/app/connections">Manage request</a>}
    </> : profile.can_request ? <button className="directory-button" type="button" disabled={busy} onClick={() => act(() => requestMatch(client, profile.user_id), 'Connection request sent.')}>{busy ? 'Sending request…' : 'Request connection'}</button> : null}
    {notice && <p className="directory-notice" role="status">{notice}</p>}{error && <p className="directory-error" role="alert">{error}</p>}
  </div>
}

export function ProfessionalDirectory({ client, userId, roles, mode }: SharedProps & { mode: DirectoryMode }) {
  const eligible = roles.some(role => ['realtor', 'lender', 'vendor', 'admin'].includes(role))
  const [filters, setFilters] = useState<DirectoryFilters>(() => directoryFiltersFromSearch(window.location.search))
  const [draft, setDraft] = useState<DirectoryFilters>(filters)
  const [marketText, setMarketText] = useState(() => locationFromFilters(filters)?.label || '')
  const [locationDirty, setLocationDirty] = useState(false)
  const [welcome, setWelcome] = useState(() => eligible && offerLocationWelcome(userId))
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const locationRequest = useRef(0)
  const locationInputId = `directory-location-${mode}`
  useEffect(() => {
    if (!eligible) return
    rememberLocationOffer(userId, locationStorage())
  }, [eligible, userId])
  useEffect(() => () => { locationRequest.current += 1 }, [])
  const [state, setState] = useState<SearchState>({ status: 'loading' })
  const [categories, setCategories] = useState<Category[]>([])
  const [categoryError, setCategoryError] = useState(false)
  const [validation, setValidation] = useState('')
  const [revision, setRevision] = useState(0)
  const resultsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const restore = () => { locationRequest.current += 1; setLocating(false); setWelcome(false); setLocationError(''); setValidation(''); const next = directoryFiltersFromSearch(window.location.search); setFilters(next); setDraft(next); setMarketText(locationFromFilters(next)?.label || ''); setLocationDirty(false); setState({ status: 'loading' }) }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  useEffect(() => {
    if (!eligible) return
    let current = true
    const geography = directoryGeographicQuery(filters)
    searchDirectory(client, { ...filters, ...geography, radiusMiles: geography.radiusMiles, role: mode === 'vendors' ? 'vendor' : filters.role, vendorCategory: mode === 'vendors' ? filters.vendorCategory : '', pageSize: 12 }).then(
      data => { if (current) setState({ status: 'ready', ...data }) },
      failure => { if (current) setState({ status: 'error', message: failure instanceof Error && failure.message.includes('ZIP code') ? failure.message : 'Check your connection and filters, then try again.' }) },
    )
    return () => { current = false }
  }, [client, filters, mode, revision, eligible])
  useEffect(() => {
    if (mode !== 'vendors' || !eligible) return
    let current = true
    loadVendorCategories(client).then(items => { if (current) { setCategories(items); setCategoryError(false) } }, () => { if (current) setCategoryError(true) })
    return () => { current = false }
  }, [client, mode, revision, eligible])
  function changeDraft(key: keyof DirectoryFilters, value: string) { setDraft(current => ({ ...current, [key]: value })); setValidation('') }
  function apply(next: DirectoryFilters, scroll = false) {
    locationRequest.current += 1; setLocating(false)
    const query = directorySearch(next, mode)
    const url = `${directoryPath(mode)}${query}`
    if (`${window.location.pathname}${window.location.search}` !== url) window.history.pushState(null, '', url)
    setFilters(next); setDraft(next); setMarketText(locationFromFilters(next)?.label || ''); setLocationDirty(false); setState({ status: 'loading' }); setValidation('')
    if (scroll) { resultsRef.current?.focus({ preventScroll: true }); resultsRef.current?.scrollIntoView({ block: 'start' }) }
  }
  function selectLocation(location: DirectoryLocation) {
    locationRequest.current += 1; setLocating(false); setLocationError(''); setValidation('')
    setDraft(current => filtersForLocation(current, location)); setMarketText(location.label); setLocationDirty(false)
  }
  function dismissWelcome(focusPicker = false) {
    locationRequest.current += 1; setLocating(false); setWelcome(false)
    if (focusPicker) window.setTimeout(() => document.getElementById(locationInputId)?.focus(), 0)
  }
  async function useCurrentLocation() {
    if (locating) return
    const request = ++locationRequest.current
    setLocating(true); setLocationError(''); setValidation('')
    try {
      const coordinates = await deviceLocation(navigator.geolocation)
      if (request !== locationRequest.current) return
      const location = await nearestDirectoryLocation(client, coordinates.latitude, coordinates.longitude)
      if (request !== locationRequest.current) return
      const next = filtersForLocation(draft, location)
      setWelcome(false); setLocationDirty(false); apply(next)
    } catch (failure) { if (request === locationRequest.current) setLocationError(failure instanceof Error ? failure.message : 'Choose a city or ZIP code to continue.') }
    finally { if (request === locationRequest.current) setLocating(false) }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const request = ++locationRequest.current
    setLocating(false)
    let next = { ...draft, page: 1 }
    if (locationDirty && marketText.trim()) {
      try {
        const options = await findDirectoryLocations(client, marketText)
        if (request !== locationRequest.current) return
        if (options.length !== 1) { setValidation('Choose a matching city, state or ZIP from the location suggestions.'); document.getElementById(locationInputId)?.focus(); return }
        next = filtersForLocation(next, options[0])
      } catch (failure) { if (request === locationRequest.current) setValidation(failure instanceof Error ? failure.message : 'Choose a location from the suggestions.'); return }
    }
    if (next.radiusMiles && !next.postalCode.trim()) { setValidation('Choose a city or ZIP code to search nearby.'); return }
    apply(next)
  }
  const activeFilters = Boolean(filters.query || filters.role || filters.city || filters.state || filters.postalCode || filters.vendorCategory || filters.radiusMiles)
  const search = directorySearch(filters, mode)
  const vendor = mode === 'vendors'
  if (!eligible) return <div className="directory-empty"><h2>Professional access is needed</h2><p>The directory is available to approved realtors, loan officers and vendors. You can request a professional role or check its review status from your profile.</p><a className="directory-button" href="/app/profile">Go to your profile</a></div>
  return <section className="directory-view" aria-label={vendor ? 'Vendor directory' : 'Professional directory'}>
    <div className="directory-intro"><div><h2>{vendor ? 'Find the right service provider.' : 'Find your next professional connection.'}</h2><p>{vendor ? 'Find services in your area or choose another market. Explore profiles to see what each vendor offers.' : 'Start with your area, explore another market, and meet the people who work there.'}</p></div><a className="directory-text-link" href="/app/profile">Manage your listing</a></div>
    <LocationWelcome open={welcome} busy={locating} error={locationError} onLocate={useCurrentLocation} onChoose={() => dismissWelcome(true)} onDismiss={() => dismissWelcome()}/>
    <form className="directory-search directory-search-geography" onSubmit={submit} role="search" aria-label={vendor ? 'Search vendors' : 'Search professionals'}>
      <LocationPicker client={client} inputId={locationInputId} value={marketText} locating={locating} onCurrentLocation={useCurrentLocation} onSelect={selectLocation} onChange={value => {
        locationRequest.current += 1; setLocating(false); setMarketText(value); setLocationDirty(Boolean(value.trim())); setValidation(''); setLocationError('')
        if (!value.trim()) setDraft(current => ({ ...current, city: '', state: '', postalCode: '', locationKind: '', locationLabel: '', radiusMiles: 0 }))
      }}/>
      <div className="directory-market-filters">
        {vendor ? <label>Service category<select name="category" value={draft.vendorCategory} onChange={event => changeDraft('vendorCategory', event.target.value)}><option value="">All categories</option>{categories.map(category => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select></label> : <label>Who are you looking for?<select name="role" value={draft.role} onChange={event => changeDraft('role', event.target.value)}><option value="">All professionals</option><option value="realtor">Realtors</option><option value="lender">Loan officers</option><option value="vendor">Vendors</option></select></label>}
        <label>Search area<select name="radius" disabled={locationDirty || !marketText || draft.locationKind === 'state'} value={draft.radiusMiles} onChange={event => setDraft(current => ({ ...current, radiusMiles: Number(event.target.value) }))}><option value={0}>{draft.locationKind === 'state' ? 'Entire state' : draft.locationKind === 'city' ? 'This city only' : 'This ZIP only'}</option>{[10,25,50,100,250,500].map(radius => <option key={radius} value={radius}>Within {radius} miles</option>)}</select></label>
        <button className="directory-button" type="submit">Find {vendor ? 'vendors' : 'professionals'}</button>
      </div>
      <div className="directory-search-secondary"><details open={filters.query ? true : undefined}><summary>Search by name or company</summary><label>Name or company<input type="search" name="q" maxLength={100} placeholder="Optional name or company" value={draft.query} onChange={event => changeDraft('query', event.target.value)}/></label></details><button className="directory-inline-button" type="button" onClick={() => { locationRequest.current += 1; setLocating(false); setLocationError(''); apply({ ...emptyDirectoryFilters }) }}>Clear filters</button></div>
      {draft.radiusMiles > 0 && <p className="directory-location-note">Distances are approximate. Nearby searches include profiles with a supported ZIP code.</p>}
      {categoryError && <p className="directory-error" role="alert">Service categories couldn’t load. You can still search by location. <button className="directory-inline-button" type="button" onClick={() => setRevision(value => value + 1)}>Retry categories</button></p>}
      {!welcome && locationError && <p className="directory-error" role="alert">{locationError}</p>}
      {validation && <p className="directory-error" role="alert">{validation}</p>}
    </form>
    <div className="directory-results" ref={resultsRef} tabIndex={-1} aria-busy={state.status === 'loading'}>
      <div className="directory-results-heading"><h3 aria-live="polite">{state.status === 'ready' ? `${state.total.toLocaleString()} ${vendor ? state.total === 1 ? 'vendor' : 'vendors' : state.total === 1 ? 'professional' : 'professionals'}` : 'Directory results'}</h3><span>{filters.radiusMiles ? 'Nearest first' : 'Alphabetical by name'}</span></div>
      {state.status === 'loading' && <div className="directory-loading" role="status">Searching the directory…</div>}
      {state.status === 'error' && <div className="directory-empty"><h3>We couldn’t complete this search</h3><p role="alert">{state.message}</p><button className="directory-button" type="button" onClick={() => { setState({ status: 'loading' }); setRevision(value => value + 1) }}>Try again</button></div>}
      {state.status === 'ready' && (state.items.length === 0 ? <div className="directory-empty">{vendor ? <Store size={30} aria-hidden="true"/> : <Users size={30} aria-hidden="true"/>}<h3>{state.total > 0 ? 'No profiles on this page' : activeFilters ? 'No profiles match these filters' : 'No published profiles yet'}</h3><p>{state.total > 0 ? 'The results have changed. Return to the first page to see matching profiles.' : activeFilters ? 'Try a wider area, another city or state, or show all professionals.' : 'Professionals appear here after they publish their directory profile. You can manage yours from Profile.'}</p>{state.total > 0 ? <button className="directory-button" type="button" onClick={() => apply({ ...filters, page: 1 })}>First page</button> : activeFilters ? <button className="directory-button" type="button" onClick={() => apply({ ...emptyDirectoryFilters })}>Show all {vendor ? 'vendors' : 'professionals'}</button> : <a className="directory-button" href="/app/profile">Manage your profile</a>}</div> : <>
        <ul className="directory-grid">{state.items.map(profile => <li key={profile.user_id} className="directory-card"><div className="directory-card-person"><Initials profile={profile}/><div><h3><a href={professionalProfileHref(profile.user_id, mode, search)}>{nameFor(profile)}</a></h3><RoleTags profile={profile}/></div></div><div className="directory-card-body">{profile.company_name && <p className="directory-meta"><Building2 size={16} aria-hidden="true"/><span>{profile.company_name}</span></p>}{locationFor(profile) && <p className="directory-meta"><MapPin size={16} aria-hidden="true"/><span>{locationFor(profile)}</span></p>}{profile.distance_miles != null && <p className="directory-distance">About {profile.distance_miles.toLocaleString(undefined, { maximumFractionDigits: 1 })} miles away</p>}<p className="directory-card-bio">{profile.bio || profile.services_description || 'Open this profile to see their professional details.'}</p></div><div className="directory-card-footer"><a className="directory-button directory-button-secondary" href={professionalProfileHref(profile.user_id, mode, search)}>View profile<span className="visually-hidden"> for {nameFor(profile)}</span></a>{profile.user_id === userId ? <span>Your profile</span> : profile.connection_status === 'accepted' ? <span className="directory-connection-status">Connected</span> : profile.connection_status === 'pending' ? <span>{profile.connection_direction === 'received' ? 'Request received' : 'Request sent'}</span> : null}</div></li>)}</ul>
        <nav className="directory-pagination" aria-label="Directory result pages"><button className="directory-button directory-button-secondary" type="button" disabled={state.page <= 1} onClick={() => apply({ ...filters, page: state.page - 1 }, true)}>Previous</button><span>Page {state.page} of {Math.max(1, Math.ceil(state.total / state.pageSize))}</span><button className="directory-button directory-button-secondary" type="button" disabled={state.page * state.pageSize >= state.total} onClick={() => apply({ ...filters, page: state.page + 1 }, true)}>Next</button></nav>
      </>)}
    </div>
  </section>
}

export function ProfessionalDetail({ client, userId, roles, profileId, backHref }: SharedProps & { profileId: string; backHref?: string }) {
  const eligible = roles.some(role => ['realtor', 'lender', 'vendor', 'admin'].includes(role))
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error' } | { status: 'ready'; profile: DirectoryProfile | null }>({ status: 'loading' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!eligible) return
    let current = true
    loadDirectoryProfile(client, profileId).then(profile => { if (current) setState({ status: 'ready', profile }) }, () => { if (current) setState({ status: 'error' }) })
    return () => { current = false }
  }, [client, profileId, revision, eligible])
  const back = backHref && /^\/app\/(directory|vendors)(\?|$)/.test(backHref) ? backHref : directoryBackHref(window.location.search)
  const profile = state.status === 'ready' ? state.profile : null
  const website = profile ? safeBusinessWebsite(profile.business_website) : null
  if (!eligible) return <div className="directory-empty"><h2>Professional access is needed</h2><p>Request a professional role or check its review status before viewing member profiles.</p><a className="directory-button" href="/app/profile">Go to your profile</a></div>
  return <section className="directory-detail" aria-label="Professional profile">
    <a className="directory-back directory-text-link" href={back}>Back to {back.startsWith('/app/vendors') ? 'vendors' : 'professionals'}</a>
    {state.status === 'loading' && <p className="directory-loading" role="status">Loading professional profile…</p>}
    {state.status === 'error' && <div className="directory-empty"><h2>We couldn’t load this profile</h2><p role="alert">Check your connection and try again.</p><button className="directory-button" type="button" onClick={() => { setState({ status: 'loading' }); setRevision(value => value + 1) }}>Try again</button></div>}
    {state.status === 'ready' && !profile && <div className="directory-empty"><h2>This profile isn’t available</h2><p>The member may have unpublished their profile or changed their account access.</p><a className="directory-button" href={back}>Return to the directory</a></div>}
    {profile && <>
      <header className="directory-profile-hero"><Initials profile={profile} large/><div className="directory-profile-title"><RoleTags profile={profile}/><h2>{nameFor(profile)}</h2>{profile.company_name && <p>{profile.company_name}</p>}{locationFor(profile) && <p className="directory-meta"><MapPin size={17} aria-hidden="true"/><span>{locationFor(profile)}</span></p>}</div></header>
      <div className="directory-profile-layout"><div className="directory-profile-sections"><section className="directory-profile-section"><h3>About</h3><p className="directory-prose">{profile.bio || 'This professional hasn’t added a biography yet.'}</p></section>{profile.specialties && <section className="directory-profile-section"><h3>Specialties</h3><p className="directory-prose">{profile.specialties}</p></section>}{(profile.services_description || profile.vendor_category_names.length > 0) && <section className="directory-profile-section"><h3>Services</h3>{profile.vendor_category_names.length > 0 && <p className="directory-service-category">{profile.vendor_category_names.join(', ')}</p>}{profile.services_description && <p className="directory-prose">{profile.services_description}</p>}</section>}<section className="directory-profile-section"><h3>Location and service area</h3><p className="directory-prose">{profile.service_area || locationFor(profile) || 'No service area has been added.'}</p></section></div>
        <aside className="directory-profile-sidebar"><section className="directory-profile-section"><h3>Work together</h3><ConnectionActions client={client} profile={profile} userId={userId} onChanged={() => setRevision(value => value + 1)}/>{!profile.can_request && !['pending', 'accepted'].includes(profile.connection_status || '') && profile.user_id !== userId && <p>{profile.roles.includes('vendor') ? 'Use the business contact details this vendor has shared.' : 'Connection requests are available between eligible realtors and loan officers.'}</p>}</section><section className="directory-profile-section"><h3>Business details</h3><dl>{profile.business_phone && <><dt>Phone</dt><dd><a href={`tel:${profile.business_phone.replace(/[^+\d]/g, '')}`}>{profile.business_phone}</a></dd></>}{website && <><dt>Website</dt><dd><a href={website} target="_blank" rel="noopener noreferrer">{new URL(website).hostname}<span className="visually-hidden"> (opens in a new tab)</span></a></dd></>}{profile.license_identifier && <><dt>License identifier</dt><dd>{profile.license_identifier}<small>Self-reported by this member</small></dd></>}</dl>{!profile.business_phone && !website && !profile.license_identifier && <p>This member hasn’t shared business contact details in the directory.</p>}</section></aside>
      </div>
    </>}
  </section>
}

export function DirectorySettingsPanel({ client, userId, roles }: SharedProps) {
  const [settings, setSettings] = useState<{ directory_published: boolean; directory_contact_visible: boolean; vendor_category_slugs: string[] } | null>(null)
  const [categories, setCategories] = useState<Category[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [published, setPublished] = useState(false)
  const [revision, setRevision] = useState(0)
  const eligible = roles.some(role => ['realtor', 'lender', 'vendor'].includes(role))
  useEffect(() => {
    if (!eligible) return
    let active = true
    Promise.all([loadDirectorySettings(client, userId), loadVendorCategories(client)]).then(([data, options]) => { if (active) { setSettings(data); setPublished(data.directory_published); setCategories(options); setFailed(false) } }, () => { if (active) setFailed(true) })
    return () => { active = false }
  }, [client, userId, eligible, revision])
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!settings || saving) return
    setSaving(true); setError(''); setNotice('')
    try { await saveDirectorySettings(client, userId, settings); setPublished(settings.directory_published); setNotice(settings.directory_published ? 'Your directory listing is published.' : 'Your directory listing is hidden.') }
    catch { setError('We couldn’t save your directory settings. Please try again.') }
    finally { setSaving(false) }
  }
  if (!eligible) return null
  return <section className="directory-settings" aria-labelledby="directory-settings-title"><h2 id="directory-settings-title">Your directory listing</h2><p>Choose what other signed-in Render members can see.</p>{failed ? <><p className="directory-error" role="alert">We couldn’t load directory settings.</p><button className="directory-button" type="button" onClick={() => { setFailed(false); setRevision(value => value + 1) }}>Try again</button></> : !settings ? <p role="status">Loading directory settings…</p> : <form onSubmit={save}>
    <label className="directory-setting"><input type="checkbox" disabled={saving} checked={settings.directory_published} onChange={event => { setSettings({ ...settings, directory_published: event.target.checked }); setNotice('') }}/><span><strong>Publish my professional profile</strong><span>Your display name, roles, company, city, state, ZIP code, biography, specialties, service categories and service details appear in member searches. Eligible realtors and loan officers can request a connection.</span></span></label>
    <label className="directory-setting"><input type="checkbox" disabled={saving} checked={settings.directory_contact_visible} onChange={event => { setSettings({ ...settings, directory_contact_visible: event.target.checked }); setNotice('') }}/><span><strong>Show my business contact details</strong><span>Include the business phone, website and license identifier saved in your profile. Your sign-in email is never included.</span></span></label>
    {roles.includes('vendor') && <fieldset className="directory-category-options"><legend>Service categories</legend><p>Select up to 20 services your business provides. {settings.vendor_category_slugs.length} selected.</p><div>{categories.map(category => <label key={category.slug}><input type="checkbox" disabled={saving || (settings.vendor_category_slugs.length >= 20 && !settings.vendor_category_slugs.includes(category.slug))} checked={settings.vendor_category_slugs.includes(category.slug)} onChange={event => { setSettings({ ...settings, vendor_category_slugs: event.target.checked ? [...settings.vendor_category_slugs, category.slug] : settings.vendor_category_slugs.filter(slug => slug !== category.slug) }); setNotice('') }}/><span>{category.name}</span></label>)}</div></fieldset>}
    {error && <p className="directory-error" role="alert">{error}</p>}{notice && <p className="directory-notice" role="status">{notice}</p>}<div className="directory-actions"><button className="directory-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save directory settings'}</button>{published && <a className="directory-text-link" href={professionalProfileHref(userId, roles.includes('vendor') ? 'vendors' : 'professionals', '')}>View your listed profile</a>}</div>
  </form>}</section>
}
