import type { SupabaseClient } from '@supabase/supabase-js'
import type { DirectoryFilters } from './navigation'

export type DirectoryLocation = { kind: 'city' | 'state' | 'zip'; label: string; city: string | null; state: string; postalCode: string | null }

function parseLocation(value: unknown): DirectoryLocation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('We couldn’t load that location. Please try again.')
  const item = value as Record<string, unknown>
  if (!['city', 'state', 'zip'].includes(String(item.kind)) || typeof item.label !== 'string' || item.label.length > 320
    || typeof item.state !== 'string' || !/^[A-Z]{2}$/.test(item.state)
    || (item.city !== null && (typeof item.city !== 'string' || item.city.length > 255))
    || (item.postalCode !== null && (typeof item.postalCode !== 'string' || !/^\d{5}$/.test(item.postalCode)))
    || (item.kind !== 'state' && (!item.postalCode || !item.city))) throw new Error('We couldn’t load that location. Please try again.')
  return { kind: item.kind as DirectoryLocation['kind'], label: item.label, city: item.city as string | null, state: item.state, postalCode: item.postalCode as string | null }
}

export async function findDirectoryLocations(client: SupabaseClient, query: string): Promise<DirectoryLocation[]> {
  const text = query.trim()
  if (text.length < 2) return []
  if (text.length > 100 || [...text].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) throw new Error('Enter a city, state or five-digit ZIP code.')
  const { data, error } = await client.rpc('directory_location_suggestions', { p_query: text, p_limit: 8 })
  if (error || !Array.isArray(data) || data.length > 8) throw new Error('Locations couldn’t load. Please try again.')
  return data.map(parseLocation)
}

export function approximateCoordinates(latitude: number, longitude: number): { latitude: number; longitude: number } {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) throw new Error('Your location could not be determined. Choose a city or ZIP code instead.')
  return { latitude: Math.round(latitude * 100) / 100, longitude: Math.round(longitude * 100) / 100 }
}

export async function nearestDirectoryLocation(client: SupabaseClient, latitude: number, longitude: number): Promise<DirectoryLocation> {
  // Only approximately kilometre-sized coordinates leave the browser. They
  // are used for one lookup and are never put in URLs, storage or profiles.
  const coarse = approximateCoordinates(latitude, longitude)
  const { data, error } = await client.rpc('directory_nearest_postal', { p_latitude: coarse.latitude, p_longitude: coarse.longitude })
  if (error) throw new Error('We couldn’t find your search area. Choose a city or ZIP code instead.')
  if (data === null) throw new Error('Your location is outside our supported search areas. Choose a US city, state or ZIP code instead.')
  return parseLocation(data)
}

export function deviceLocation(geolocation: Pick<Geolocation, 'getCurrentPosition'> | undefined): Promise<{ latitude: number; longitude: number }> {
  if (!geolocation) return Promise.reject(new Error('Location isn’t available in this browser. Choose a city or ZIP code instead.'))
  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(position => {
      try { resolve(approximateCoordinates(position.coords.latitude, position.coords.longitude)) }
      catch (error) { reject(error) }
    }, error => reject(new Error(error.code === 1
      ? 'Location access is off. Choose a city or ZIP code, or enable location in your browser settings.'
      : error.code === 3 ? 'Finding your location took too long. Try again or choose a city or ZIP code.'
        : 'Your location couldn’t be found. Choose a city or ZIP code instead.')),
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 })
  })
}

const offeredInMemory = new Set<string>()
export function shouldOfferLocation(userId: string, search: string, storage?: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  const key = `render:directory-location-offered:v1:${userId}`
  if (offeredInMemory.has(key)) return false
  try {
    const offered = storage?.getItem(key) === '1'
    return !offered && !new URLSearchParams(search).size
  } catch { return !new URLSearchParams(search).size }
}

export function rememberLocationOffer(userId: string, storage?: Pick<Storage, 'setItem'>): void {
  const key = `render:directory-location-offered:v1:${userId}`
  offeredInMemory.add(key)
  try { storage?.setItem(key, '1') } catch { /* In-memory fallback supports restricted browsers. */ }
}

export function locationLabel(location: DirectoryLocation): string {
  return location.kind === 'state' ? `${location.label} · Statewide` : location.kind === 'zip' ? `${location.city}, ${location.state} · ${location.postalCode}` : location.label
}

export function locationFromFilters(filters: DirectoryFilters): DirectoryLocation | null {
  if (!filters.city && !filters.state && !filters.postalCode) return null
  const kind = filters.locationKind || (filters.postalCode ? 'zip' : filters.city ? 'city' : 'state')
  return { kind, label: filters.locationLabel || [filters.city, filters.state].filter(Boolean).join(', ') || filters.postalCode,
    city: filters.city || null, state: filters.state, postalCode: filters.postalCode || null }
}

export function filtersForLocation(filters: DirectoryFilters, location: DirectoryLocation): DirectoryFilters {
  return { ...filters, city: location.city || '', state: location.state, postalCode: location.postalCode || '',
    locationKind: location.kind, locationLabel: location.label, radiusMiles: location.kind === 'state' ? 0 : 25, page: 1 }
}

export function directoryGeographicQuery(filters: DirectoryFilters): { city: string; state: string; postalCode: string; radiusMiles?: number } {
  if (filters.locationKind === 'state') return { city: '', state: filters.state, postalCode: '' }
  if (filters.radiusMiles) return { city: '', state: '', postalCode: filters.postalCode, radiusMiles: filters.radiusMiles }
  if (filters.locationKind === 'city') return { city: filters.city, state: filters.state, postalCode: '' }
  if (filters.locationKind === 'zip') return { city: '', state: '', postalCode: filters.postalCode }
  return { city: filters.city, state: filters.state, postalCode: filters.postalCode }
}
