import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { LocateFixed, MapPin, X } from 'lucide-react'
import { findDirectoryLocations, locationLabel, type DirectoryLocation } from './geography'

export function LocationPicker({ client, value, onChange, onSelect, inputId, onCurrentLocation, locating }: {
  client: SupabaseClient; value: string; onChange: (value: string) => void; onSelect: (location: DirectoryLocation) => void
  inputId: string; onCurrentLocation: () => void; locating: boolean
}) {
  const [options, setOptions] = useState<DirectoryLocation[]>([])
  const [expanded, setExpanded] = useState(false)
  const [active, setActive] = useState(-1)
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [revision, setRevision] = useState(0)
  const listId = useId()
  const wrapper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!expanded || value.trim().length < 2) return
    let current = true
    const timeout = window.setTimeout(() => {
      setStatus('loading')
      findDirectoryLocations(client, value).then(items => { if (current) { setOptions(items); setStatus('ready'); setActive(-1) } }, () => { if (current) { setOptions([]); setStatus('error') } })
    }, 220)
    return () => { current = false; window.clearTimeout(timeout) }
  }, [client, value, expanded, revision])
  function select(location: DirectoryLocation) { onSelect(location); setExpanded(false); setActive(-1); document.getElementById(inputId)?.focus() }
  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setExpanded(false); return }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setExpanded(true); if (options.length) setActive(current => (current + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length); return }
    if (event.key === 'Enter' && expanded && options.length) { event.preventDefault(); select(options[Math.max(0, active)]); return }
  }
  const visible = expanded && value.trim().length >= 2
  return <div className="directory-location-picker" ref={wrapper} onBlur={event => { if (!wrapper.current?.contains(event.relatedTarget as Node | null)) setExpanded(false) }}>
    <label htmlFor={inputId}>Where would you like to connect?</label>
    <div className="directory-location-input"><MapPin size={20} aria-hidden="true"/><input id={inputId} role="combobox" aria-autocomplete="list" aria-expanded={visible} aria-controls={visible ? listId : undefined} aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined} aria-describedby={`${listId}-hint`} autoComplete="off" maxLength={100} value={value} placeholder="City, state or ZIP code" onFocus={() => setExpanded(true)} onChange={event => { onChange(event.target.value); setExpanded(true); setOptions([]); setStatus('idle'); setActive(-1) }} onKeyDown={keyDown}/>{value && <button type="button" className="directory-location-clear" aria-label="Clear search location" onClick={() => { onChange(''); setExpanded(false); document.getElementById(inputId)?.focus() }}><X size={17} aria-hidden="true"/></button>}</div>
    <div className="directory-location-assist"><span id={`${listId}-hint`}>Choose a city, a ZIP code, or an entire state.</span><button type="button" className="directory-location-current" disabled={locating} onClick={onCurrentLocation}><LocateFixed size={15} aria-hidden="true"/>{locating ? 'Finding your area…' : 'Use my location'}</button></div>
    {visible && <div className="directory-location-popover">
      <ul id={listId} role="listbox" aria-label="Suggested search locations">{options.map((option, index) => <li id={`${listId}-${index}`} key={`${option.kind}:${option.state}:${option.city}:${option.postalCode}`} role="option" aria-selected={active === index} onPointerDown={event => event.preventDefault()} onClick={() => select(option)} className={active === index ? 'active' : ''}><MapPin size={18} aria-hidden="true"/><span><strong>{locationLabel(option)}</strong><small>{option.kind === 'state' ? 'Search the entire state' : option.kind === 'city' ? 'Search this city and nearby areas' : 'Search around this ZIP code'}</small></span></li>)}</ul>
      {status === 'loading' && <p role="status">Finding locations…</p>}{status === 'error' && <p role="alert">Locations couldn’t load. <button type="button" className="directory-inline-button" onClick={() => setRevision(current => current + 1)}>Try again</button></p>}{status === 'ready' && options.length === 0 && <p role="status">No matching locations. Try a city and state, such as St. Petersburg, FL, or a five-digit ZIP code.</p>}
    </div>}
  </div>
}

export function LocationWelcome({ open, busy, error, onLocate, onChoose, onDismiss }: { open: boolean; busy: boolean; error: string; onLocate: () => void; onChoose: () => void; onDismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const bodyId = useId()
  useEffect(() => {
    const node = dialog.current
    if (open && !node?.open) node?.showModal()
    if (!open && node?.open) node.close()
    return () => { if (node?.open) node.close() }
  }, [open])
  return <dialog ref={dialog} className="directory-location-dialog" aria-labelledby={titleId} aria-describedby={bodyId} onCancel={event => { event.preventDefault(); onDismiss() }} onClick={event => { if (event.target === dialog.current) { const rect = dialog.current.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onDismiss() } }}>
    <button type="button" className="directory-modal-close" aria-label="Close location choice" onClick={onDismiss}><X size={20} aria-hidden="true"/></button>
    <span className="directory-location-symbol" aria-hidden="true"><MapPin size={28}/></span>
    <p className="directory-location-eyebrow">YOUR LOCAL NETWORK</p><h2 id={titleId}>Start with your area.</h2><p id={bodyId}>Discover realtors, loan officers and vendors nearby. You can also explore a different city or state.</p>
    <button type="button" className="directory-button directory-location-cta" disabled={busy} onClick={onLocate}><LocateFixed size={18} aria-hidden="true"/>{busy ? 'Finding your area…' : 'Use my current location'}</button>
    <button type="button" className="directory-button directory-button-secondary" onClick={onChoose}>Choose another city</button>
    <p className="directory-location-privacy">Your browser will ask before sharing location. We use an approximate location to find your search area.</p>
    {error && <p className="directory-error" role="alert">{error}</p>}
    <button type="button" className="directory-inline-button" onClick={onDismiss}>Browse without a location</button>
  </dialog>
}
