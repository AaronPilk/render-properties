import { useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { emptyProfile, loadProfessionalProfile, normalizeProfile, saveProfessionalProfile } from './data'
import type { ProfileFields } from './data'
import { DirectorySettingsPanel } from '../directory/Directory'
import './professional-profile.css'

type State = 'loading' | 'ready' | 'error'
export function ProfessionalProfile({ client, userId, roles = [], onSaved }: { client: SupabaseClient; userId: string; roles?: string[]; onSaved?: () => void }) {
  const [status, setStatus] = useState<State>('loading')
  const [fields, setFields] = useState<ProfileFields>({ ...emptyProfile })
  const [version, setVersion] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let active = true
    loadProfessionalProfile(client, userId).then(data => { if (active) { setFields(data); setStatus('ready') } }, () => { if (active) setStatus('error') })
    return () => { active = false }
  }, [client,userId,version])
  function setField(key: keyof ProfileFields, value: string) { setFields(current => ({ ...current, [key]: value })); setNotice('') }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    setError(''); setNotice('')
    try { normalizeProfile(fields) } catch (failure) { setError(failure instanceof Error ? failure.message : 'Check your profile details.'); return }
    setSaving(true)
    try { await saveProfessionalProfile(client, userId, fields); setNotice('Profile saved.'); onSaved?.() }
    catch { setError('We couldn’t save your profile. Please try again.') }
    finally { setSaving(false) }
  }
  return <><section className="professional-profile" aria-labelledby="professional-profile-title">
    <h2 id="professional-profile-title">Your professional profile</h2>
    <p>These details are optional. License identifiers are self-reported.</p>
    {status === 'loading' && <p role="status">Loading your profile…</p>}
    {status === 'error' && <><p role="alert">We couldn’t load your profile.</p><button type="button" onClick={() => { setStatus('loading'); setVersion(value => value + 1) }}>Try again</button></>}
    {status === 'ready' && <form onSubmit={submit}>
      <div className="professional-profile-grid">
        <label>First name<input maxLength={120} autoComplete="given-name" value={fields.first_name} onChange={e => setField('first_name',e.target.value)}/></label>
        <label>Last name<input maxLength={120} autoComplete="family-name" value={fields.last_name} onChange={e => setField('last_name',e.target.value)}/></label>
        <label>Display name<input maxLength={120} autoComplete="name" value={fields.display_name} onChange={e => setField('display_name',e.target.value)}/></label>
        <label>Brokerage or company<input maxLength={160} autoComplete="organization" value={fields.company_name} onChange={e => setField('company_name',e.target.value)}/></label>
        <label>City<input maxLength={100} autoComplete="address-level2" value={fields.city} onChange={e => setField('city',e.target.value)}/></label>
        <label>State abbreviation<input maxLength={2} autoComplete="address-level1" value={fields.state_code} onChange={e => setField('state_code',e.target.value.toUpperCase())}/></label>
        <label>ZIP code<input maxLength={10} autoComplete="postal-code" inputMode="numeric" value={fields.postal_code} onChange={e => setField('postal_code',e.target.value)}/></label>
        <label>Business phone<input type="tel" maxLength={25} autoComplete="tel" value={fields.business_phone} onChange={e => setField('business_phone',e.target.value)}/></label>
        <label>Business website<input type="url" maxLength={2048} placeholder="https://example.com" autoComplete="url" value={fields.business_website} onChange={e => setField('business_website',e.target.value)}/></label>
        <label>License identifier<input maxLength={100} value={fields.license_identifier} onChange={e => setField('license_identifier',e.target.value)}/></label>
      </div>
      <label>About<textarea rows={5} maxLength={5000} value={fields.bio} onChange={e => setField('bio',e.target.value)}/></label>
      <label>Specialties<textarea rows={3} maxLength={1000} placeholder="Describe the areas you specialize in." value={fields.specialties} onChange={e => setField('specialties',e.target.value)}/></label>
      <label>Services offered<textarea rows={3} maxLength={2000} placeholder="Describe the professional services you provide." value={fields.services_description} onChange={e => setField('services_description',e.target.value)}/></label>
      <label>Service area<textarea rows={2} maxLength={500} placeholder="Cities, counties or regions you serve." value={fields.service_area} onChange={e => setField('service_area',e.target.value)}/></label>
      {error && <p role="alert" className="professional-profile-error">{error}</p>}{notice && <p role="status" className="professional-profile-notice">{notice}</p>}
      <button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</button>
    </form>}
  </section><DirectorySettingsPanel client={client} userId={userId} roles={roles}/></>
}
