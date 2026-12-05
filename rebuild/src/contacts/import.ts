export type ContactDraft = { name: string; email: string; phone: string }
export const MAX_IMPORT = 1000
export const MAX_CSV_BYTES = 1024 * 1024
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export function normalizeContact(value: ContactDraft): ContactDraft {
  const name = value.name.trim(), email = value.email.trim().toLowerCase(), phone = value.phone.trim()
  if (!name || name.length > 160 || [...name].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) throw new Error('Each contact needs a name of 1–160 characters.')
  if (!email && !phone) throw new Error('Each contact needs an email address or phone number.')
  if (email && (email.length > 254 || !emailPattern.test(email))) throw new Error(`Check the email address for ${name}.`)
  if (phone && (phone.length > 32 || !/^\+?[0-9(). -]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, '')))) throw new Error(`Check the phone number for ${name}.`)
  return { name, email, phone }
}
export function deduplicateDrafts(values: ContactDraft[]): { contacts: ContactDraft[]; skipped: number } {
  if (values.length > MAX_IMPORT) throw new Error(`Choose up to ${MAX_IMPORT} contacts per import.`)
  const emails = new Set<string>(), phones = new Set<string>(), contacts: ContactDraft[] = []
  let skipped = 0
  for (const raw of values) {
    const value = normalizeContact(raw), digits = value.phone.replace(/\D/g, '')
    if ((value.email && emails.has(value.email)) || (digits && phones.has(digits))) { skipped++; continue }
    contacts.push(value); if (value.email) emails.add(value.email); if (digits) phones.add(digits)
  }
  return { contacts, skipped }
}
/** RFC4180-style quoting, including embedded newlines and doubled quotes. */
export function parseContactCsv(text: string): ContactDraft[] {
  if (new TextEncoder().encode(text).length > MAX_CSV_BYTES) throw new Error('Choose a CSV file smaller than 1 MB.')
  const rows: string[][] = [], row: string[] = []
  let cell = '', quoted = false, closed = false
  const endCell = () => { row.push(cell); cell = ''; closed = false }
  const endRow = () => { endCell(); if (row.some(value => value.trim())) rows.push([...row]); row.length = 0; if (rows.length > MAX_IMPORT + 1) throw new Error(`Import up to ${MAX_IMPORT} contacts at a time.`) }
  text = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < text.length; i++) {
    const character = text[i]
    if (quoted) { if (character === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (character === '"') { quoted = false; closed = true } else cell += character }
    else if (character === '"') { if (cell || closed) throw new Error('The CSV has invalid quotes. Use name,email,phone columns.'); quoted = true }
    else if (character === ',') endCell()
    else if (character === '\r' || character === '\n') { if (character === '\r' && text[i + 1] === '\n') i++; endRow() }
    else { if (closed && character.trim()) throw new Error('The CSV has text after a closing quote.'); if (!closed) cell += character }
  }
  if (quoted) throw new Error('The CSV has an unclosed quote.')
  if (cell || row.length || closed) endRow()
  if (!rows.length) throw new Error('The CSV is empty.')
  const headers = rows.shift()!.map(value => value.trim().toLowerCase())
  if (new Set(headers).size !== headers.length || !headers.includes('name') || (!headers.includes('email') && !headers.includes('phone')) || headers.some(value => !['name', 'email', 'phone'].includes(value))) throw new Error('Use columns named name,email,phone. Only those contact details are imported.')
  return rows.map((fields, i) => {
    if (fields.length !== headers.length) throw new Error(`Check the number of columns in row ${i + 2}.`)
    const get = (name: string) => fields[headers.indexOf(name)] ?? ''
    return normalizeContact({ name: get('name'), email: get('email'), phone: get('phone') })
  })
}

type PickerContact = { name?: string[]; email?: string[]; tel?: string[] }
type Picker = { select: (properties: string[], options: { multiple: boolean }) => Promise<PickerContact[]> }
export function contactsPickerAvailable(): boolean { return typeof navigator !== 'undefined' && typeof window !== 'undefined' && window.isSecureContext && window.top === window && typeof (navigator as Navigator & { contacts?: Picker }).contacts?.select === 'function' }
export async function chooseDeviceContacts(): Promise<ContactDraft[]> {
  if (!contactsPickerAvailable()) throw new Error('This browser cannot open your contacts. Add them manually or import a CSV.')
  // Call directly from the click handler: browsers require a user gesture.
  const chosen = await (navigator as Navigator & { contacts: Picker }).contacts.select(['name', 'email', 'tel'], { multiple: true })
  if (chosen.length > MAX_IMPORT) throw new Error(`Choose up to ${MAX_IMPORT} contacts at a time.`)
  return chosen.map(person => normalizeContact({ name: person.name?.[0] || person.email?.[0] || person.tel?.[0] || '', email: person.email?.[0] ?? '', phone: person.tel?.[0] ?? '' }))
}
