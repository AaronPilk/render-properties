import type { MarketplaceRole } from './policy.ts'

/** Configurable defaults only; no checkout, charge, wallet or catalog mutation. */
export const INITIAL_COMMERCIAL_DEFAULTS = Object.freeze({
  lenderLeadPriceCents: 4900,
  realtorLeadPriceCents: 3400,
  minimumPurchaseCents: 50000,
  lowBalanceThresholdCents: 5000,
  targetAcquisitionCostCents: 2500,
  realtorAcquisitionCeilingCents: 3500,
})

export interface MarketCommercialTerms {
  version: string
  dmaId: string
  lenderLeadPriceCents: number
  realtorLeadPriceCents: number
  minimumPurchaseCents: number
  lowBalanceThresholdCents: number
}
const cents = (amount: unknown): amount is number => typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0
const id = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value === value.trim()

export function validMarketCommercialTerms(terms: MarketCommercialTerms): boolean {
  return Boolean(terms && id(terms.version) && id(terms.dmaId)
    && cents(terms.lenderLeadPriceCents) && terms.lenderLeadPriceCents > 0
    && cents(terms.realtorLeadPriceCents) && terms.realtorLeadPriceCents > 0
    && terms.realtorLeadPriceCents < terms.lenderLeadPriceCents
    && cents(terms.minimumPurchaseCents) && terms.minimumPurchaseCents > 0
    && cents(terms.lowBalanceThresholdCents))
}

/**
 * Nonbinding review snapshot. Dollar accounting, residual reuse, pricing across
 * later purchases and replacement value require Richard's approval. This helper
 * preserves every paid cent and deliberately returns NO credit conversion/debit.
 */
export function preparePurchaseTermsForReview(terms: MarketCommercialTerms, customerRole: MarketplaceRole, amountCents: number) {
  if (!validMarketCommercialTerms(terms) || (customerRole !== 'lender' && customerRole !== 'realtor')
    || !cents(amountCents) || amountCents < terms.minimumPurchaseCents) return null
  return Object.freeze({
    catalogVersion: terms.version,
    dmaId: terms.dmaId,
    role: customerRole,
    amountCents,
    leadPriceCents: customerRole === 'lender' ? terms.lenderLeadPriceCents : terms.realtorLeadPriceCents,
    minimumPurchaseCents: terms.minimumPurchaseCents,
    accountingApprovalRequired: true as const,
    executable: false as const,
  })
}

/** Display/planning only: residual value must never be rounded away or shown as zero. */
export function describeDollarBalance(balanceCents: number, leadPriceCents: number,
  lowBalanceThresholdCents: number = INITIAL_COMMERCIAL_DEFAULTS.lowBalanceThresholdCents) {
  if (!cents(balanceCents) || !cents(leadPriceCents) || leadPriceCents === 0 || !cents(lowBalanceThresholdCents)) return null
  return {
    balanceCents,
    notice: balanceCents === 0 ? 'zero' : balanceCents <= lowBalanceThresholdCents ? 'low' : 'none',
    canCoverLeadAtQuotedPrice: balanceCents >= leadPriceCents,
    accountingApprovalRequired: true as const,
  }
}

/**
 * A pure advertising planning gate, not permission to spend. Aggregate capacity
 * comes from approved accounting; budgets and content still need explicit approval.
 * Realtor acquisition stays strictly below its price AND at/below the $35 ceiling.
 */
export function evaluateAcquisitionPlan(input: {
  costPerLeadCents: number
  /** Trusted eligible capacity, after reservations; NOT inferred from raw dollars here. */
  fundedCapacityByRole: { lender: number; realtor: number }
  terms: MarketCommercialTerms
  budgetApproved: boolean
}) {
  if (!input || !cents(input.costPerLeadCents) || !validMarketCommercialTerms(input.terms)
    || !input.fundedCapacityByRole || !cents(input.fundedCapacityByRole.lender) || !cents(input.fundedCapacityByRole.realtor)
    || !Number.isSafeInteger(input.fundedCapacityByRole.lender + input.fundedCapacityByRole.realtor)) return { permitted: false, reason: 'invalid_plan' }
  if (input.budgetApproved !== true) return { permitted: false, reason: 'approval_required' }
  if (input.fundedCapacityByRole.lender + input.fundedCapacityByRole.realtor === 0) return { permitted: false, reason: 'unfunded_market' }
  // The market has ONE shared pool: LO capacity cannot bypass the Realtor cost
  // constraint while even one funded Realtor remains eligible for this campaign.
  if (input.fundedCapacityByRole.realtor > 0 && (input.costPerLeadCents >= input.terms.realtorLeadPriceCents
    || input.costPerLeadCents > INITIAL_COMMERCIAL_DEFAULTS.realtorAcquisitionCeilingCents)) return { permitted: false, reason: 'realtor_cost_limit' }
  return { permitted: true, reason: 'planning_limits_satisfied' }
}
