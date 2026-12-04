/**
 * A deliberately limited first contract. It does not establish product-required
 * fields or collect financial data. Validate only after request-size, rate-limit,
 * origin, and bot protections are in place; this is not an intake endpoint.
 */
export type LeadKind = 'buyer' | 'seller' | 'refinance'

export type LeadDraft = {
  kind: LeadKind
  contact?: { name?: string; email?: string; phone?: string }
  location?: { city?: string; state?: string; postalCode?: string }
}

export type ValidationResult =
  | { ok: true; value: LeadDraft }
  | { ok: false; errors: ValidationError[] }

export type ValidationError = {
  field: 'body' | 'kind' | 'contact' | 'contact.name' | 'contact.email' | 'contact.phone' | 'location' | 'location.city' | 'location.state' | 'location.postalCode'
  code: 'invalid_type' | 'invalid_value' | 'too_long' | 'unknown_field'
}

type ObjectValue = Record<string, unknown>
const isObject = (value: unknown): value is ObjectValue =>
  value !== null && typeof value === 'object' && !Array.isArray(value)

function hasOnlyFields(value: ObjectValue, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key))
}

function readText(
  source: ObjectValue, key: string, field: ValidationError['field'], max: number,
  errors: ValidationError[],
): string | undefined {
  const value = source[key]
  if (value === undefined) return undefined
  if (typeof value !== 'string') { errors.push({ field, code: 'invalid_type' }); return undefined }
  const trimmed = value.trim()
  if (!trimmed || [...trimmed].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) { errors.push({ field, code: 'invalid_value' }); return undefined }
  if (trimmed.length > max) { errors.push({ field, code: 'too_long' }); return undefined }
  return trimmed
}

/** Return field codes only; never reflect submitted personal information. */
export function validateLeadDraft(input: unknown): ValidationResult {
  if (!isObject(input)) return { ok: false, errors: [{ field: 'body', code: 'invalid_type' }] }
  const errors: ValidationError[] = []
  if (!hasOnlyFields(input, ['kind', 'contact', 'location'])) errors.push({ field: 'body', code: 'unknown_field' })
  const kind = input.kind
  if (kind !== 'buyer' && kind !== 'seller' && kind !== 'refinance') errors.push({ field: 'kind', code: 'invalid_value' })

  let contact: LeadDraft['contact']
  if (input.contact !== undefined) {
    if (!isObject(input.contact)) errors.push({ field: 'contact', code: 'invalid_type' })
    else {
      if (!hasOnlyFields(input.contact, ['name', 'email', 'phone'])) errors.push({ field: 'contact', code: 'unknown_field' })
      const name = readText(input.contact, 'name', 'contact.name', 120, errors)
      const email = readText(input.contact, 'email', 'contact.email', 254, errors)
      const phone = readText(input.contact, 'phone', 'contact.phone', 40, errors)
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push({ field: 'contact.email', code: 'invalid_value' })
      if (phone && (!/^[+\d().\-\s]+$/.test(phone) || phone.replace(/\D/g, '').length < 7 || phone.replace(/\D/g, '').length > 15)) errors.push({ field: 'contact.phone', code: 'invalid_value' })
      contact = { ...(name && { name }), ...(email && { email }), ...(phone && { phone }) }
    }
  }

  let location: LeadDraft['location']
  if (input.location !== undefined) {
    if (!isObject(input.location)) errors.push({ field: 'location', code: 'invalid_type' })
    else {
      if (!hasOnlyFields(input.location, ['city', 'state', 'postalCode'])) errors.push({ field: 'location', code: 'unknown_field' })
      const city = readText(input.location, 'city', 'location.city', 100, errors)
      const state = readText(input.location, 'state', 'location.state', 100, errors)
      const postalCode = readText(input.location, 'postalCode', 'location.postalCode', 20, errors)
      location = { ...(city && { city }), ...(state && { state }), ...(postalCode && { postalCode }) }
    }
  }
  if (errors.length || (kind !== 'buyer' && kind !== 'seller' && kind !== 'refinance')) return { ok: false, errors }
  return { ok: true, value: { kind, ...(contact && { contact }), ...(location && { location }) } }
}
