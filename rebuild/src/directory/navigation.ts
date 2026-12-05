export type DirectoryMode = 'professionals' | 'vendors'
export type DirectoryFilters = { query: string; role: '' | 'realtor' | 'lender' | 'vendor'; city: string; state: string; postalCode: string; vendorCategory: string; radiusMiles: number; page: number; locationKind: '' | 'city' | 'state' | 'zip'; locationLabel: string }

export const emptyDirectoryFilters: DirectoryFilters = { query: '', role: '', city: '', state: '', postalCode: '', vendorCategory: '', radiusMiles: 0, page: 1, locationKind: '', locationLabel: '' }

export function directoryFiltersFromSearch(search: string): DirectoryFilters {
  const params = new URLSearchParams(search)
  const page = Number(params.get('page'))
  const role = params.get('role')
  const radius = Number(params.get('radius'))
  const kind = params.get('area')
  const locationKind = kind === 'city' || kind === 'state' || kind === 'zip' ? kind : params.get('zip') ? 'zip' : params.get('city') ? 'city' : params.get('state') ? 'state' : ''
  const radiusMiles = locationKind !== 'state' && [10, 25, 50, 100, 250, 500].includes(radius) ? radius : 0
  return {
    query: (params.get('q') || '').slice(0, 100),
    role: role === 'realtor' || role === 'lender' || role === 'vendor' ? role : '',
    city: (params.get('city') || '').slice(0, 100),
    state: (params.get('state') || '').slice(0, 2).toUpperCase(),
    postalCode: (params.get('zip') || '').slice(0, 10),
    vendorCategory: (params.get('category') || '').slice(0, 100),
    radiusMiles,
    locationKind,
    locationLabel: (params.get('place') || '').slice(0, 160),
    page: Number.isSafeInteger(page) && page > 0 && page <= 10000 ? page : 1,
  }
}

export function directorySearch(filters: DirectoryFilters, mode: DirectoryMode): string {
  const params = new URLSearchParams()
  if (filters.query.trim()) params.set('q', filters.query.trim())
  if (mode === 'professionals' && filters.role) params.set('role', filters.role)
  if (filters.city.trim()) params.set('city', filters.city.trim())
  if (filters.state.trim()) params.set('state', filters.state.trim().toUpperCase())
  if (filters.postalCode.trim()) params.set('zip', filters.postalCode.trim())
  if (filters.radiusMiles) params.set('radius', String(filters.radiusMiles))
  if (filters.locationKind) params.set('area', filters.locationKind)
  if (filters.locationLabel) params.set('place', filters.locationLabel)
  if (mode === 'vendors' && filters.vendorCategory) params.set('category', filters.vendorCategory)
  if (filters.page > 1) params.set('page', String(filters.page))
  return params.size ? `?${params}` : ''
}

export function directoryPath(mode: DirectoryMode): string { return mode === 'vendors' ? '/app/vendors' : '/app/directory' }

export function professionalProfileHref(userId: string, mode: DirectoryMode, search: string): string {
  const params = new URLSearchParams({ from: mode === 'vendors' ? 'vendors' : 'directory' })
  const listing = directorySearch(directoryFiltersFromSearch(search), mode)
  params.set('returnTo', `${directoryPath(mode)}${listing}`)
  return `/app/professionals/${encodeURIComponent(userId)}?${params}`
}

// Only reconstruct our own known list routes. Never accept a return URL from
// profile links as a redirect destination.
export function directoryBackHref(search: string): string {
  const params = new URLSearchParams(search)
  const returnTo = params.get('returnTo') || ''
  if (/^\/app\/(directory|vendors)(\?|$)/.test(returnTo)) {
    const [path, query = ''] = returnTo.split('?')
    const returnMode = path === '/app/vendors' ? 'vendors' : 'professionals'
    return `${directoryPath(returnMode)}${directorySearch(directoryFiltersFromSearch(query), returnMode)}`
  }
  const mode = params.get('from') === 'vendors' ? 'vendors' : 'professionals'
  return `${directoryPath(mode)}${directorySearch(directoryFiltersFromSearch(params.get('listing') || ''), mode)}`
}

export function safeBusinessWebsite(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && !/\s/.test(value) ? url.href : null
  } catch { return null }
}
