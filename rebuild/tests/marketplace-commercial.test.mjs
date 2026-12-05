import test from 'node:test'
import assert from 'node:assert/strict'
import {
  INITIAL_COMMERCIAL_DEFAULTS, validMarketCommercialTerms, preparePurchaseTermsForReview,
  describeDollarBalance, evaluateAcquisitionPlan,
} from '../worker/marketplace/commercial.ts'
import { REPLACEMENT_REQUEST_WINDOW_MS, REPLACEMENT_REVIEW_TARGET_BUSINESS_DAYS, screenReplacementRequest } from '../worker/marketplace/replacements.ts'

const terms = (patch = {}) => ({ version: 'synthetic-v1', dmaId: 'synthetic-dma', ...INITIAL_COMMERCIAL_DEFAULTS, ...patch })
const now = Date.parse('2026-12-05T15:00:00Z')
const request = (patch = {}) => ({ debitId: 'synthetic-debit', ownerId: 'synthetic-owner', requesterId: 'synthetic-owner',
  billedAtMs: now, requestedAtMs: now + 1000, reason: 'fraud', evidenceRefs: ['private-evidence-ref'], existingRequestId: null, ...patch })

test('confirmed dollar prices and minimum are configurable; invalid role pricing or unsafe amounts fail', () => {
  assert.equal(INITIAL_COMMERCIAL_DEFAULTS.lenderLeadPriceCents, 4900)
  assert.equal(INITIAL_COMMERCIAL_DEFAULTS.realtorLeadPriceCents, 3400)
  assert.equal(INITIAL_COMMERCIAL_DEFAULTS.minimumPurchaseCents, 50000)
  assert.equal(validMarketCommercialTerms(terms()), true)
  assert.equal(validMarketCommercialTerms(terms({ lenderLeadPriceCents: 6000, realtorLeadPriceCents: 4200, minimumPurchaseCents: 70000 })), true)
  for (const patch of [{ lenderLeadPriceCents: 0 }, { realtorLeadPriceCents: 4900 }, { realtorLeadPriceCents: 5000 },
    { minimumPurchaseCents: 1.5 }, { minimumPurchaseCents: 0 }, { lowBalanceThresholdCents: -1 },
    { lenderLeadPriceCents: Number.MAX_SAFE_INTEGER + 1 }, { version: '' }]) assert.equal(validMarketCommercialTerms(terms(patch)), false)
  for (const amount of [49999, -1, 50000.1, Infinity, '50000']) assert.equal(preparePurchaseTermsForReview(terms(), 'lender', amount), null)
  assert.equal(preparePurchaseTermsForReview(terms(), 'vendor', 50000), null)
})

test('review snapshots retain all $500 without silently converting to 10 or 14 credits or changing earlier terms', () => {
  const catalog = terms()
  const lo = preparePurchaseTermsForReview(catalog, 'lender', 50000)
  const agent = preparePurchaseTermsForReview(catalog, 'realtor', 50000)
  assert.equal(lo.amountCents, 50000); assert.equal(agent.amountCents, 50000)
  assert.equal(lo.leadPriceCents, 4900); assert.equal(agent.leadPriceCents, 3400)
  assert.equal(lo.executable, false); assert.equal(lo.accountingApprovalRequired, true)
  assert.equal(Object.hasOwn(lo, 'credits'), false)
  catalog.lenderLeadPriceCents = 6000; catalog.minimumPurchaseCents = 70000; catalog.version = 'synthetic-v2'
  assert.equal(lo.leadPriceCents, 4900); assert.equal(lo.minimumPurchaseCents, 50000); assert.equal(lo.catalogVersion, 'synthetic-v1')
  assert.equal(Object.isFrozen(lo), true)
})

test('low-balance notices use dollars and distinguish zero from value too small to buy one lead', () => {
  assert.deepEqual(describeDollarBalance(0, 4900), { balanceCents: 0, notice: 'zero', canCoverLeadAtQuotedPrice: false, accountingApprovalRequired: true })
  const residual = describeDollarBalance(1000, 4900)
  assert.equal(residual.balanceCents, 1000); assert.equal(residual.notice, 'low'); assert.equal(residual.canCoverLeadAtQuotedPrice, false)
  assert.equal(describeDollarBalance(5000, 4900).notice, 'low')
  assert.equal(describeDollarBalance(5001, 4900).notice, 'none')
  assert.equal(describeDollarBalance(4900, 4900).canCoverLeadAtQuotedPrice, true)
  assert.equal(describeDollarBalance(3400, 3400).canCoverLeadAtQuotedPrice, true)
  assert.equal(describeDollarBalance(7000, 4900, 7000).notice, 'low')
  for (const value of [-1, NaN, 0.5, '50000']) assert.equal(describeDollarBalance(value, 4900), null)
})

test('advertising planning uses funded demand and keeps Realtor CAC below sale price and within $35 ceiling', () => {
  const plan = (patch = {}) => evaluateAcquisitionPlan({ costPerLeadCents: 2500, terms: terms(),
    fundedCapacityByRole: { lender: 3, realtor: 2 }, budgetApproved: true, ...patch })
  assert.equal(INITIAL_COMMERCIAL_DEFAULTS.targetAcquisitionCostCents, 2500)
  assert.equal(plan().permitted, true)
  assert.equal(plan({ costPerLeadCents: 3399 }).permitted, true)
  assert.equal(plan({ costPerLeadCents: 3400 }).reason, 'realtor_cost_limit')
  assert.equal(plan({ costPerLeadCents: 3500, terms: terms({ realtorLeadPriceCents: 4000 }) }).permitted, true)
  assert.equal(plan({ costPerLeadCents: 3501, terms: terms({ realtorLeadPriceCents: 4000 }) }).reason, 'realtor_cost_limit')
  assert.equal(plan({ fundedCapacityByRole: { lender: 0, realtor: 0 } }).reason, 'unfunded_market')
  assert.equal(plan({ budgetApproved: false }).reason, 'approval_required')
  assert.equal(plan({ fundedCapacityByRole: { lender: 100, realtor: 1 }, costPerLeadCents: 3400 }).reason, 'realtor_cost_limit')
  assert.equal(plan({ fundedCapacityByRole: { lender: 0, realtor: 2 } }).permitted, true)
  assert.equal(plan({ fundedCapacityByRole: { lender: 0.5, realtor: 0 } }).reason, 'invalid_plan')
  assert.equal(plan({ fundedCapacityByRole: { lender: 5, realtor: 0 }, costPerLeadCents: 3000 }).permitted, true)
})

test('replacement evidence for four allowed reasons always queues admin review and never restores credits automatically', () => {
  assert.equal(REPLACEMENT_REVIEW_TARGET_BUSINESS_DAYS, 2)
  for (const reason of ['fraud', 'invalid_contact', 'spam', 'incorrect_duplicate']) {
    const result = screenReplacementRequest(request({ reason }))
    assert.equal(result.status, 'admin_review'); assert.equal(result.automaticCredit, false); assert.equal(result.creditDelta, 0)
  }
  for (const reason of ['nonresponse', 'not_preapproved', 'not_buying_immediately', 'changed_mind']) {
    assert.equal(screenReplacementRequest(request({ reason })).reason, 'reason_not_eligible')
  }
  for (const evidenceRefs of [[], [''], null]) assert.equal(screenReplacementRequest(request({ evidenceRefs })).reason, 'evidence_required')
  assert.equal(screenReplacementRequest(request({ requesterId: 'someone-else' })).reason, 'not_owner')
})

test('seven-day replacement boundary is inclusive; late requests need an exception and replay never creates a new credit', () => {
  assert.equal(REPLACEMENT_REQUEST_WINDOW_MS, 7 * 24 * 60 * 60 * 1000)
  assert.equal(screenReplacementRequest(request({ requestedAtMs: now + REPLACEMENT_REQUEST_WINDOW_MS })).status, 'admin_review')
  const late = screenReplacementRequest(request({ requestedAtMs: now + REPLACEMENT_REQUEST_WINDOW_MS + 1 }))
  assert.equal(late.status, 'exception_review'); assert.equal(late.automaticCredit, false)
  const replay = screenReplacementRequest(request({ existingRequestId: 'existing-request', requestedAtMs: now + REPLACEMENT_REQUEST_WINDOW_MS + 1 }))
  assert.equal(replay.status, 'existing_request'); assert.equal(replay.existingRequestId, 'existing-request'); assert.equal(replay.creditDelta, 0)
  assert.equal(screenReplacementRequest(request({ requestedAtMs: now - 1 })).reason, 'invalid_request')
  assert.equal(screenReplacementRequest(null).reason, 'invalid_request')
})
