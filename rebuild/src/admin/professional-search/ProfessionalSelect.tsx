import { useEffect, useId, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Professional } from '../lead-access/data'
import { normalizeProfessionalQuery, searchProfessionals, type ProfessionalRole } from './data'
import { currentResults, selectableProfessionals, type SearchResults } from './selection'
import './professional-search.css'

/** The selected account persists when the search query or result page changes. */
export function ProfessionalSelect({ client, value, onChange, label='Professional', role, fallback=[], excludedIds=[], disabled=false, required=false }: {
  client: SupabaseClient; value:string; onChange:(value:string)=>void; label?:string; role?:ProfessionalRole
  fallback?:Professional[]; excludedIds?:string[]; disabled?:boolean; required?:boolean
}) {
  const inputId=useId(), selectId=useId()
  const [query,setQuery]=useState('')
  const [results,setResults]=useState<SearchResults|null>(null)
  const [selected,setSelected]=useState<Professional|null>(null)
  const trimmed=query.trim(), normalized=normalizeProfessionalQuery(query)
  const key=normalized ? `${role ?? 'all'}:${normalized}` : ''
  useEffect(() => {
    if (!normalized || disabled) return
    let active=true
    const timer=setTimeout(() => {
      searchProfessionals(client,normalized,role).then(items => {
        if (active) setResults({key,status:'ready',items})
      }, () => { if (active) setResults({key,status:'error',items:[]}) })
    },250)
    return () => { active=false; clearTimeout(timer) }
  },[client,normalized,role,key,disabled])
  const loaded=currentResults(results,key)
  const found=trimmed ? (normalized && loaded?.status==='ready' ? loaded.items : []) : fallback
  const options=selectableProfessionals(found,fallback,selected,value,role,excludedIds)
  const available=found.filter(item => (!role || item.roles.includes(role)) && !excludedIds.includes(item.user_id))
  return <div className="professional-select">
    <label htmlFor={inputId}>Search {label.toLowerCase()} by name or email</label>
    <input id={inputId} type="search" autoComplete="off" maxLength={100} value={query} disabled={disabled} onChange={event=>setQuery(event.target.value)} />
    {trimmed && !normalized && <p>Enter at least two characters.</p>}
    {normalized && !disabled && !loaded && <p role="status">Searching…</p>}
    {normalized && loaded?.status==='error' && <p role="alert">Couldn’t search professionals. Change your search and try again.</p>}
    {normalized && loaded?.status==='ready' && !available.length && <p>No matching professionals found.</p>}
    {normalized && loaded?.status==='ready' && loaded.items.length===50 && <p>Showing the first 50 matches. Refine your search to narrow results.</p>}
    <label htmlFor={selectId}>{label}</label>
    <select id={selectId} value={value} required={required} disabled={disabled} onChange={event=>{
      const next=event.target.value
      setSelected(options.find(item=>item.user_id===next) ?? null)
      onChange(next)
    }}>
      <option value="">Select {label.toLowerCase()}</option>
      {value && !options.some(item=>item.user_id===value) && <option value={value}>Selected account · {value.slice(-6)}</option>}
      {options.map(item=><option key={item.user_id} value={item.user_id}>{item.display_name} · {item.email ?? `Account ${item.user_id.slice(-6)}`}</option>)}
    </select>
  </div>
}
