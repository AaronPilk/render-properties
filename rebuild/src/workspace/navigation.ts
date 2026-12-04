/** Member navigation uses stable URLs so back, forward and refresh agree. */
export const workspaceSections = ['Overview', 'Leads', 'Connections', 'Messages', 'Profile', 'Notifications'] as const
export type Section = typeof workspaceSections[number]

const sectionPaths: Record<Section, string> = {
  Overview: '/app/',
  Leads: '/app/leads',
  Connections: '/app/connections',
  Messages: '/app/messages',
  Profile: '/app/profile',
  Notifications: '/app/notifications',
}

export function pathForSection(section: Section): string { return sectionPaths[section] }

export function sectionForPath(path: string): Section {
  const normalized = path.replace(/\/+$/, '') || '/'
  return workspaceSections.find(section => sectionPaths[section].replace(/\/+$/, '') === normalized) ?? 'Overview'
}
