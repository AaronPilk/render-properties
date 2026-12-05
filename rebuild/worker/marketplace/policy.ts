/**
 * Pure planning rules for Richard's DMA marketplace decisions (2026-12-05).
 * This module does not allocate a lead, spend credits, verify an identity or
 * registration, contact a provider, or enforce concurrent correctness. A trusted
 * database adapter must supply authoritative identity/DMA/registration evidence,
 * lock and revalidate the buyer, market cursor and wallet, and commit ownership,
 * one credit debit, cursor and outbox together. Delivery is subject to the
 * separate operating-hours, consent and provider controls at dispatch time.
 *
 * Confirmed duration: 30 elapsed 24-hour days. Admin changes apply to NEW
 * assignments only; every historical assignment requires its immutable window.
 * This legacy integer-credit planning input is still a simulation contract.
 * Dollar funding/residual accounting requires owner approval and a real adapter.
 */
export const DEFAULT_DUPLICATE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000

export type MarketplaceRole = 'lender' | 'realtor'
export interface BuyerInquiry {
  id: string
  canonicalBuyerId: string | null
  dmaId: string | null
  receivedAtMs: number
  genuineBuyer: boolean | null
  validContact: boolean | null
  appropriateConsent: boolean | null
}
/** Self-reported declaration, not a finding of legal authorization. */
export interface ProfessionalMarketRegistration {
  role: MarketplaceRole
  /** Explicitly selected market and authorization attestation. Never infer coverage. */
  dmaId: string
  authorizedToServe: boolean
  attestedAtMs: number
  /** null means not withdrawn; omitted/malformed values fail closed. */
  withdrawnAtMs: number | null
  licenseNumber: string | null
  licenseState: string | null
  nmlsId: string | null
  mortgageLicensingKind: 'state_licensed' | 'federally_registered' | null
  /** Required self-reported employer for the federal/bank declaration. */
  federallyCharteredEmployer: string | null
}
export interface MarketplaceCustomer {
  id: string
  role: MarketplaceRole
  paused: boolean
  suspended: boolean
  creditsByDma: Readonly<Record<string, number>>
  registrations: readonly ProfessionalMarketRegistration[]
}
export interface BuyerAssignment {
  id: string
  inquiryId: string
  canonicalBuyerId: string
  dmaId: string
  ownerId: string
  /** Original assignment time; repeats must never replace or extend this. */
  assignedAtMs: number
  /** Immutable protection-duration snapshot; required from the future live adapter. */
  duplicateWindowMs: number
}
export type QualificationReason = 'qualified' | 'invalid_inquiry' | 'identity_unresolved' | 'dma_unresolved'
  | 'not_genuine_buyer' | 'genuine_buyer_unverified' | 'contact_invalid' | 'contact_unverified'
  | 'consent_missing' | 'consent_unverified'
export type EligibilityReason = 'eligible' | 'invalid_customer' | 'suspended' | 'paused'
  | 'registration_incomplete_or_withdrawn' | 'insufficient_dma_credits'
export type AllocationReason = QualificationReason | 'invalid_policy' | 'invalid_history' | 'conflicting_history'
  | 'inquiry_identity_conflict' | 'historical_episode_unresolved' | 'invalid_pool' | 'cursor_unresolved' | 'no_eligible_customer'
  | 'round_robin' | 'inquiry_replay' | 'within_duplicate_window' | 'owner_unavailable'
  | 'owner_suspended' | 'owner_registration_incomplete_or_withdrawn' | 'repeat_market_changed'
export interface MarketplaceDecision {
  status: 'allocate' | 'retain' | 'hold'
  reason: AllocationReason
  ownerId: string | null
  assignmentId: string | null
  debit: { customerId: string; dmaId: string; credits: 1 } | null
  /** Returned unchanged on holds/repeats; caller must obey advanceCursor. */
  nextCursor: string | null
  advanceCursor: boolean
  /** Policy-level clearance only; never authorizes an external communication. */
  delivery: 'allowed' | 'held'
}
export interface AllocationInput {
  inquiry: BuyerInquiry
  /** One stable, authoritative order for BOTH roles, including paused/empty rows. */
  customers: readonly MarketplaceCustomer[]
  /** Complete authoritative matches by inquiry ID and canonical buyer ID. */
  assignments: readonly BuyerAssignment[]
  lastAssignedCustomerId: string | null
  nowMs: number
  duplicateWindowMs?: number
}

const identifier = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.trim() === value
const instant = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const role = (value: unknown): value is MarketplaceRole => value === 'lender' || value === 'realtor'

/** Preapproval, purchase immediacy, and response rate are deliberately not gates. */
export function qualifyBuyerInquiry(inquiry: BuyerInquiry): { qualified: boolean; reason: QualificationReason } {
  let reason: QualificationReason = 'qualified'
  if (!inquiry || !identifier(inquiry.id) || !instant(inquiry.receivedAtMs)) reason = 'invalid_inquiry'
  else if (!identifier(inquiry.canonicalBuyerId)) reason = 'identity_unresolved'
  else if (!identifier(inquiry.dmaId)) reason = 'dma_unresolved'
  else if (inquiry.genuineBuyer !== true) reason = inquiry.genuineBuyer === false ? 'not_genuine_buyer' : 'genuine_buyer_unverified'
  else if (inquiry.validContact !== true) reason = inquiry.validContact === false ? 'contact_invalid' : 'contact_unverified'
  else if (inquiry.appropriateConsent !== true) reason = inquiry.appropriateConsent === false ? 'consent_missing' : 'consent_unverified'
  return { qualified: reason === 'qualified', reason }
}

/**
 * Registration/attestation completeness only. No routine manual verification,
 * annual expiry or licensing-law inference. Implementation-specific legal
 * requirements must be reviewed separately before activation.
 */
export function hasMarketRegistration(customer: MarketplaceCustomer, dmaId: string, nowMs: number): boolean {
  if (!customer || !role(customer.role) || !identifier(dmaId) || !instant(nowMs)) return false
  return Array.isArray(customer.registrations) && customer.registrations.some(registration => {
    if (!registration || registration.role !== customer.role || registration.dmaId !== dmaId
      || registration.authorizedToServe !== true || !instant(registration.attestedAtMs)
      || registration.attestedAtMs > nowMs || registration.withdrawnAtMs !== null) return false
    if (customer.role === 'realtor') return identifier(registration.licenseNumber)
      && typeof registration.licenseState === 'string' && /^[A-Z]{2}$/.test(registration.licenseState)
    if (typeof registration.nmlsId !== 'string' || !/^[0-9]+$/.test(registration.nmlsId)) return false
    return (registration.mortgageLicensingKind === 'state_licensed'
        && typeof registration.licenseState === 'string' && /^[A-Z]{2}$/.test(registration.licenseState))
      || (registration.mortgageLicensingKind === 'federally_registered' && identifier(registration.federallyCharteredEmployer))
  })
}
/** The same registration declaration is required for a free handoff, without a balance gate. */
export function eligibilityForFreeRealtorHandoff(customer: MarketplaceCustomer, dmaId: string, nowMs: number): boolean {
  return customerShape(customer) && customer.role === 'realtor' && !customer.suspended
    && hasMarketRegistration(customer, dmaId, nowMs)
}
function customerShape(customer: MarketplaceCustomer): boolean {
  return Boolean(customer && identifier(customer.id) && role(customer.role)
    && typeof customer.paused === 'boolean' && typeof customer.suspended === 'boolean')
}

export function eligibilityForNewLead(customer: MarketplaceCustomer, dmaId: string, nowMs: number): { eligible: boolean; reason: EligibilityReason } {
  let reason: EligibilityReason = 'eligible'
  if (!customerShape(customer) || !identifier(dmaId) || !instant(nowMs)) reason = 'invalid_customer'
  else if (customer.suspended) reason = 'suspended'
  else if (customer.paused) reason = 'paused'
  else if (!hasMarketRegistration(customer, dmaId, nowMs)) reason = 'registration_incomplete_or_withdrawn'
  else {
    const credits = customer.creditsByDma && Object.hasOwn(customer.creditsByDma, dmaId) ? customer.creditsByDma[dmaId] : undefined
    if (!Number.isSafeInteger(credits) || (credits ?? 0) < 1) reason = 'insufficient_dma_credits'
  }
  return { eligible: reason === 'eligible', reason }
}

export function decideMarketplaceAllocation(input: AllocationInput): MarketplaceDecision {
  const { inquiry, customers, assignments, nowMs, lastAssignedCustomerId } = input
  const windowMs = input.duplicateWindowMs ?? DEFAULT_DUPLICATE_WINDOW_MS
  const protectionUntil = (item: BuyerAssignment): number => item.assignedAtMs + item.duplicateWindowMs
  const hold = (reason: AllocationReason): MarketplaceDecision => ({ status: 'hold', reason, ownerId: null,
    assignmentId: null, debit: null, nextCursor: lastAssignedCustomerId, advanceCursor: false, delivery: 'held' })
  if (!instant(nowMs) || !Number.isSafeInteger(windowMs) || windowMs <= 0
    || (lastAssignedCustomerId !== null && !identifier(lastAssignedCustomerId))) return hold('invalid_policy')
  const qualification = qualifyBuyerInquiry(inquiry)
  if (!inquiry || !instant(inquiry.receivedAtMs) || inquiry.receivedAtMs > nowMs) return hold('invalid_inquiry')
  if (!identifier(inquiry.canonicalBuyerId)) return hold('identity_unresolved')
  if (!Array.isArray(assignments) || assignments.some(item => !item || !identifier(item.id) || !identifier(item.inquiryId)
    || !identifier(item.canonicalBuyerId) || !identifier(item.dmaId) || !identifier(item.ownerId)
    || !instant(item.assignedAtMs) || item.assignedAtMs > nowMs
    || (!Number.isSafeInteger(item.duplicateWindowMs) || item.duplicateWindowMs <= 0)
    || !Number.isSafeInteger(protectionUntil(item)))) return hold('invalid_history')
  if (!Array.isArray(customers) || customers.some(item => !item || !identifier(item.id))
    || new Set(customers.map(item => item.id)).size !== customers.length) return hold('invalid_pool')

  const replays = assignments.filter(item => item.inquiryId === inquiry.id)
  if (replays.length > 1) return hold('conflicting_history')
  if (replays.some(item => item.canonicalBuyerId !== inquiry.canonicalBuyerId || item.dmaId !== inquiry.dmaId)) return hold('inquiry_identity_conflict')
  const history = assignments.filter(item => item.canonicalBuyerId === inquiry.canonicalBuyerId)
    .sort((a, b) => b.assignedAtMs - a.assignedAtMs)
  // A second sale during an existing protection period is conflicting history,
  // even if its timestamp differs or both rows name the same owner. Check before
  // replay handling so a replay cannot bypass a known ownership/debit conflict.
  // Intervals are half-open: a new episode exactly at old expiry is legitimate.
  for (let index = 1; index < history.length; index += 1) {
    if (protectionUntil(history[index]) > history[index - 1].assignedAtMs) return hold('conflicting_history')
  }
  // Resolve the episode at RECEIPT time, not whichever owner happens to be
  // newest when an event is processed. An old call must never leak to a buyer's
  // later owner. Exact inquiry replay always returns its recorded assignment.
  const episode = history.find(item => item.assignedAtMs <= inquiry.receivedAtMs)
  const protectedAssignment = replays[0] ?? (episode && inquiry.receivedAtMs < protectionUntil(episode) ? episode : undefined)
  if (!protectedAssignment && history.some(item => item.assignedAtMs > inquiry.receivedAtMs)) {
    // The event predates all known assignments or sits in an uncovered gap
    // before a later episode. Identity/episode review must settle that ambiguity.
    return hold('historical_episode_unresolved')
  }
  if (protectedAssignment) {
    const owner = customers.find(item => item.id === protectedAssignment.ownerId)
    let reason: AllocationReason = replays.length ? 'inquiry_replay' : 'within_duplicate_window'
    let delivery: MarketplaceDecision['delivery'] = 'allowed'
    if (!qualification.qualified) { reason = qualification.reason; delivery = 'held' }
    else if (inquiry.dmaId !== protectedAssignment.dmaId) { reason = 'repeat_market_changed'; delivery = 'held' }
    else if (!owner || !customerShape(owner)) { reason = 'owner_unavailable'; delivery = 'held' }
    else if (owner.suspended) { reason = 'owner_suspended'; delivery = 'held' }
    else if (!hasMarketRegistration(owner, protectedAssignment.dmaId, nowMs)) { reason = 'owner_registration_incomplete_or_withdrawn'; delivery = 'held' }
    // Paused status and zero credits do not invalidate an existing assignment.
    return { status: 'retain', reason, ownerId: protectedAssignment.ownerId, assignmentId: protectedAssignment.id,
      debit: null, nextCursor: lastAssignedCustomerId, advanceCursor: false, delivery }
  }
  if (!qualification.qualified) return hold(qualification.reason)
  const dmaId = inquiry.dmaId as string
  const previousIndex = lastAssignedCustomerId === null ? -1 : customers.findIndex(item => item.id === lastAssignedCustomerId)
  if (lastAssignedCustomerId !== null && previousIndex === -1) return hold('cursor_unresolved')
  for (let offset = 1; offset <= customers.length; offset += 1) {
    const customer = customers[(previousIndex + offset) % customers.length]
    if (!eligibilityForNewLead(customer, dmaId, nowMs).eligible) continue
    return { status: 'allocate', reason: 'round_robin', ownerId: customer.id, assignmentId: null,
      debit: { customerId: customer.id, dmaId, credits: 1 }, nextCursor: customer.id, advanceCursor: true, delivery: 'allowed' }
  }
  return hold('no_eligible_customer')
}
