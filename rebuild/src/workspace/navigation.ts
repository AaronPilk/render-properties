/** Member navigation uses stable URLs so back, forward and refresh agree. */
export const workspaceSections = ['Overview', 'Find professionals', 'Vendors', 'Markets', 'Leads', 'Connections', 'Messages', 'Profile', 'Notifications', 'Contacts', 'Invitation'] as const
export type Section = typeof workspaceSections[number]

const sectionPaths: Record<Section, string> = {
  Overview: '/app/',
  'Find professionals': '/app/directory',
  Vendors: '/app/vendors',
  Markets: '/app/markets',
  Leads: '/app/leads',
  Connections: '/app/connections',
  Messages: '/app/messages',
  Profile: '/app/profile',
  Notifications: '/app/notifications',
  Contacts: '/app/contacts',
  Invitation: '/app/invite',
}

export function pathForSection(section: Section): string { return sectionPaths[section] }

export function sectionForPath(path: string, search = ''): Section {
  const normalized = path.replace(/\/+$/, '') || '/'
  if (professionalIdForPath(normalized)) return directoryReturnPath(search).startsWith('/app/vendors') ? 'Vendors' : 'Find professionals'
  return workspaceSections.find(section => sectionPaths[section].replace(/\/+$/, '') === normalized) ?? 'Overview'
}

export function professionalIdForPath(path: string): string | null {
  return /^\/app\/professionals\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i.exec(path)?.[1] ?? null
}

/** A profile can return only to a member directory, never a supplied external URL. */
export function directoryReturnPath(search: string): string {
  const params = new URLSearchParams(search)
  const value = params.get('returnTo')
  if (value && /^\/app\/(directory|vendors)(\?|$)/.test(value) && !/[\\\r\n]/.test(value)) return value
  return params.get('from') === 'vendors' ? '/app/vendors' : '/app/directory'
}
