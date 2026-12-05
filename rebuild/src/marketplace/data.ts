import type { SupabaseClient } from '@supabase/supabase-js'

export type ProfessionalRole = 'lender' | 'realtor'
export const PROFESSIONAL_ATTESTATION = 'I attest that this professional registration information is accurate, that I am authorized to serve each selected market under my applicable license or federal registration, and that I am responsible for required professional advertising disclosures.'
export type MarketFields = {
  code: string; name: string; boundaryReference: string; timeZone: string; active: boolean
  loPriceCents: number; realtorPriceCents: number; minimumPurchaseCents: number; lowBalanceAlertCents: number
  opensAt: string; closesAt: string; duplicateWindowDays: number
  targetAcquisitionCostCents: number; realtorAcquisitionCeilingCents: number
}
export type Market = MarketFields & { id: string; version: number; updatedAt: string; changeReason?: string }
export type MarketDraft = MarketFields & { id: string | null; expectedVersion: number | null; changeReason: string }
export type RegistrationDraft = {
  role: ProfessionalRole; licenseNumber: string; licenseState: string; nmlsId: string
  mortgageLicensingKind: 'state_licensed' | 'federally_registered' | null
  federallyCharteredEmployer: string; marketIds: string[]; attested: boolean; expectedVersion: number | null
}
export type Registration = Omit<RegistrationDraft, 'attested' | 'expectedVersion'> & { id: string; version: number; attestedAt: string; updatedAt: string }

const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const integer = (value: unknown, min: number, max = 99999999): value is number => Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max
const states = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR VI GU MP AS'.split(' '))
const text = (value: unknown, max: number, required = true): string => {
  if (typeof value !== 'string' || value.length > max || [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || (required && !value.trim())) throw new Error('Check the required details and field lengths.')
  return value.trim()
}
const stamp = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value))

export const newMarket = (): MarketDraft => ({ id: null, expectedVersion: null, code: '', name: '', boundaryReference: '', timeZone: '', active: false,
  loPriceCents: 4900, realtorPriceCents: 3400, minimumPurchaseCents: 50000, lowBalanceAlertCents: 5000,
  opensAt: '09:00', closesAt: '19:00', duplicateWindowDays: 30, targetAcquisitionCostCents: 2500, realtorAcquisitionCeilingCents: 3500, changeReason: '' })
export const newRegistration = (role: ProfessionalRole): RegistrationDraft => ({ role, licenseNumber: '', licenseState: '', nmlsId: '', mortgageLicensingKind: role === 'lender' ? 'state_licensed' : null, federallyCharteredEmployer: '', marketIds: [], attested: false, expectedVersion: null })
export const money = (cents: number): string => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)

/** Convert the user's decimal string to integer cents without rounding away money. */
export function dollarsToCents(value: string): number {
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(value)) throw new Error('Enter an amount with no more than two decimal places.')
  const [whole, fraction = ''] = value.split('.')
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!integer(result, 0)) throw new Error('Enter a valid dollar amount.')
  return result
}

function marketFields(value: MarketFields): MarketFields {
  const fields = { code: text(value.code, 40).toUpperCase(), name: text(value.name, 120), boundaryReference: text(value.boundaryReference, 2000), timeZone: text(value.timeZone, 100), active: value.active,
    loPriceCents: value.loPriceCents, realtorPriceCents: value.realtorPriceCents, minimumPurchaseCents: value.minimumPurchaseCents, lowBalanceAlertCents: value.lowBalanceAlertCents,
    opensAt: value.opensAt, closesAt: value.closesAt, duplicateWindowDays: value.duplicateWindowDays,
    targetAcquisitionCostCents: value.targetAcquisitionCostCents, realtorAcquisitionCeilingCents: value.realtorAcquisitionCeilingCents }
  if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(fields.code) || typeof fields.active !== 'boolean') throw new Error('Enter a market code of 2–40 letters, numbers, dashes or underscores, starting with a letter or number.')
  if (fields.name.length < 2 || fields.boundaryReference.length < 3) throw new Error('Enter the market name and its coverage reference.')
  try { new Intl.DateTimeFormat('en-US', { timeZone: fields.timeZone }).format(0) } catch { throw new Error('Choose a valid market time zone, such as America/New_York.') }
  if (!fields.timeZone.includes('/') || /^(?:[+-]|posix\/|right\/)/.test(fields.timeZone)) throw new Error('Choose a named market time zone, such as America/New_York.')
  for (const key of ['loPriceCents', 'realtorPriceCents', 'minimumPurchaseCents'] as const) if (!integer(fields[key], 1)) throw new Error('Prices and the minimum purchase must be positive dollar amounts.')
  if (fields.realtorPriceCents >= fields.loPriceCents) throw new Error('The Realtor price must be lower than the loan officer price.')
  if (!integer(fields.lowBalanceAlertCents, 0) || !integer(fields.duplicateWindowDays, 1, 365)) throw new Error('Check the balance alert and duplicate protection period.')
  if (![fields.opensAt, fields.closesAt].every(v => typeof v === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)) || fields.opensAt >= fields.closesAt) throw new Error('Closing time must be after opening time on the same day.')
  if (!integer(fields.targetAcquisitionCostCents, 1) || !integer(fields.realtorAcquisitionCeilingCents, 1, 3500)
      || fields.targetAcquisitionCostCents >= fields.realtorPriceCents || fields.targetAcquisitionCostCents > fields.realtorAcquisitionCeilingCents) throw new Error('The acquisition target must stay below the Realtor selling price and within the ceiling (at most $35).')
  return fields
}

export function normalizeMarket(value: MarketDraft): MarketDraft {
  if (!value || (value.id !== null && !uuid(value.id)) || (value.id === null ? value.expectedVersion !== null : !integer(value.expectedVersion, 1))) throw new Error('Reload this market before saving.')
  const changeReason = text(value.changeReason, 500)
  if (changeReason.length < 3) throw new Error('Provide a short reason for this change.')
  return { id: value.id, expectedVersion: value.expectedVersion, ...marketFields(value), changeReason }
}
function parseMarket(value: unknown): Market {
  if (!record(value) || !uuid(value.id) || !integer(value.version, 1) || !stamp(value.updatedAt)) throw new Error('Market details could not be loaded.')
  return { ...marketFields(value as unknown as MarketFields), id: value.id, version: value.version, updatedAt: value.updatedAt,
    ...(typeof value.changeReason === 'string' ? { changeReason: value.changeReason } : {}) }
}

export function normalizeRegistration(value: RegistrationDraft): RegistrationDraft {
  if (!value || !['lender', 'realtor'].includes(value.role) || value.attested !== true) throw new Error('Confirm that you are authorized to serve the selected markets.')
  if (value.expectedVersion !== null && !integer(value.expectedVersion, 1)) throw new Error('Reload your saved professional details before updating.')
  if (!Array.isArray(value.marketIds) || value.marketIds.length > 250 || value.marketIds.some(id => !uuid(id)) || new Set(value.marketIds).size !== value.marketIds.length) throw new Error('Choose valid markets without duplicates.')
  const licenseState = value.role === 'lender' && value.mortgageLicensingKind === 'federally_registered' ? '' : text(value.licenseState, 2, false).toUpperCase()
  if (licenseState && !states.has(licenseState)) throw new Error('Enter a valid two-letter license state.')
  const result = { role: value.role, licenseNumber: text(value.licenseNumber, 80, false), licenseState,
    nmlsId: text(value.nmlsId, 12, false), mortgageLicensingKind: value.mortgageLicensingKind,
    federallyCharteredEmployer: text(value.federallyCharteredEmployer, 160, false), marketIds: [...value.marketIds], attested: true, expectedVersion: value.expectedVersion }
  if (value.role === 'realtor') {
    if (!result.licenseNumber || !result.licenseState) throw new Error('Enter your real estate license number and state.')
    return { ...result, nmlsId: '', mortgageLicensingKind: null, federallyCharteredEmployer: '' }
  }
  if (!/^\d{1,12}$/.test(result.nmlsId) || !['state_licensed', 'federally_registered'].includes(result.mortgageLicensingKind ?? '')) throw new Error('Enter your NMLS ID and registration type.')
  if (result.mortgageLicensingKind === 'state_licensed' && !result.licenseState) throw new Error('Enter your license state.')
  if (result.mortgageLicensingKind === 'federally_registered' && result.federallyCharteredEmployer.length < 2) throw new Error('Enter the federally chartered bank that employs you.')
  return { ...result, licenseNumber: '', licenseState: result.mortgageLicensingKind === 'federally_registered' ? '' : result.licenseState, federallyCharteredEmployer: result.mortgageLicensingKind === 'federally_registered' ? result.federallyCharteredEmployer : '' }
}
function parseRegistration(value: unknown): Registration {
  if (!record(value) || !uuid(value.id) || !integer(value.version, 1) || !stamp(value.attestedAt) || !stamp(value.updatedAt)) throw new Error('Your professional details could not be loaded.')
  const clean = normalizeRegistration({ ...value, licenseNumber: value.licenseNumber ?? '', licenseState: value.licenseState ?? '', nmlsId: value.nmlsId ?? '', federallyCharteredEmployer: value.federallyCharteredEmployer ?? '', attested: true, expectedVersion: value.version } as RegistrationDraft)
  const { attested: _, expectedVersion: __, ...fields } = clean
  return { ...fields, id: value.id, version: value.version, attestedAt: value.attestedAt, updatedAt: value.updatedAt }
}

async function request(client: SupabaseClient, name: string, args?: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await client.rpc(name, args)
  if (error) throw new Error('The update could not be confirmed. Reload to check the latest saved details before trying again.')
  return data
}
function list<T>(value: unknown, parse: (row: unknown) => T): T[] {
  if (!Array.isArray(value) || value.length > 5000) throw new Error('These details could not be loaded.')
  return value.map(parse)
}
export async function loadMarkets(client: SupabaseClient, admin = false): Promise<Market[]> { return list(await request(client, admin ? 'admin_marketplace_markets' : 'marketplace_markets'), parseMarket) }
export async function saveMarket(client: SupabaseClient, draft: MarketDraft): Promise<Market> { return parseMarket(await request(client, 'admin_save_marketplace_market', { payload: normalizeMarket(draft) })) }
export async function marketHistory(client: SupabaseClient, id: string): Promise<Market[]> {
  if (!uuid(id)) throw new Error('Choose a valid market.')
  return list(await request(client, 'admin_marketplace_market_history', { p_market_id: id }), parseMarket)
}
export async function loadRegistrations(client: SupabaseClient): Promise<Registration[]> { return list(await request(client, 'my_marketplace_registrations'), parseRegistration) }
export async function saveRegistration(client: SupabaseClient, draft: RegistrationDraft): Promise<Registration> { return parseRegistration(await request(client, 'save_marketplace_registration', { payload: normalizeRegistration(draft) })) }
