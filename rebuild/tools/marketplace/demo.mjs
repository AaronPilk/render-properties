/**
 * Offline, synthetic, sequential model. No network, database, credentials or UI.
 * Wallet/payment/handoff code below is a TEST HARNESS, not production persistence.
 * Run: node tools/marketplace/demo.mjs (from rebuild/).
 */
import assert from 'node:assert/strict'
import { DEFAULT_DUPLICATE_WINDOW_MS, decideMarketplaceAllocation, hasMarketRegistration, eligibilityForFreeRealtorHandoff } from '../../worker/marketplace/policy.ts'
import { getCommunicationHours, LIVE_CALL_ANSWER_WINDOW_SECONDS } from '../../worker/marketplace/hours.ts'
import { planFormInquiry } from '../../worker/marketplace/forms.ts'
import { INITIAL_COMMERCIAL_DEFAULTS, preparePurchaseTermsForReview, describeDollarBalance } from '../../worker/marketplace/commercial.ts'
import { screenReplacementRequest } from '../../worker/marketplace/replacements.ts'

const dma = 'synthetic-dma-alpha'
const start = Date.parse('2026-12-05T15:00:00Z')
const day = 24 * 60 * 60 * 1000
const customer = (id, role) => ({ id, role, paused: false, suspended: false, creditsByDma: { [dma]: 0 },
  registrations: [{ role, dmaId: dma, authorizedToServe: true, attestedAtMs: start - day, withdrawnAtMs: null,
    licenseNumber: role === 'realtor' ? 'synthetic-license' : null, licenseState: 'NC', nmlsId: role === 'lender' ? '123456' : null,
    mortgageLicensingKind: role === 'lender' ? 'state_licensed' : null, federallyCharteredEmployer: null }] })
const customers = [customer('synthetic-lo', 'lender'), customer('synthetic-realtor', 'realtor')]
const assignments = []
const ledger = []
const purchases = new Map()
const handoffs = []
let cursor = null
let sequence = 0
const checks = []
const passed = (message) => checks.push(message)
const remaining = () => customers.reduce((sum, row) => sum + row.creditsByDma[dma], 0)

// Fake verified payment evidence only. No processor, real amounts or launch pricing.
function syntheticPurchase({ id, ownerId, credits, approved, paymentVerified, atMs = start }) {
  if (purchases.has(id)) return 'replayed'
  const row = customers.find((item) => item.id === ownerId)
  const registered = row && hasMarketRegistration(row, dma, atMs)
  if (!row || !registered || row.suspended || approved !== true || paymentVerified !== true || !Number.isSafeInteger(credits) || credits < 1) return 'rejected'
  purchases.set(id, { ownerId, dma, credits, termsVersion: 'synthetic-offer-v1' })
  row.creditsByDma[dma] += credits
  ledger.push({ kind: 'synthetic_purchase', purchaseId: id, ownerId, credits })
  return 'funded'
}

function inquiry(id, buyerId, receivedAtMs = start, patch = {}) {
  return { id, canonicalBuyerId: buyerId, dmaId: dma, receivedAtMs, genuineBuyer: true, validContact: true,
    appropriateConsent: true, ...patch }
}

// Deliberately sequential in-memory commit, NOT evidence of concurrency safety.
function apply(incoming, nowMs = incoming.receivedAtMs) {
  const args = { inquiry: incoming, customers, assignments, lastAssignedCustomerId: cursor, nowMs }
  const result = incoming.channel === 'form'
    ? planFormInquiry(args, { timeZone: 'America/New_York' }).allocation
    : decideMarketplaceAllocation(args)
  if (result.status === 'allocate') {
    const row = customers.find((item) => item.id === result.ownerId)
    assert.ok(row.creditsByDma[dma] >= 1)
    row.creditsByDma[dma] -= result.debit.credits
    const assignment = { id: `synthetic-assignment-${++sequence}`, inquiryId: incoming.id, canonicalBuyerId: incoming.canonicalBuyerId,
      dmaId: dma, ownerId: result.ownerId, assignedAtMs: nowMs, duplicateWindowMs: DEFAULT_DUPLICATE_WINDOW_MS }
    assignments.push(assignment)
    ledger.push({ kind: 'synthetic_debit', assignmentId: assignment.id, ownerId: row.id, credits: -1 })
    cursor = result.nextCursor
    return { ...result, assignmentId: assignment.id }
  }
  return result
}

// A missed-call event creates a delivery intent only, never a second allocation.
function missedCallIntent(assignmentId, nowMs) {
  const assignment = assignments.find((item) => item.id === assignmentId)
  assert.ok(assignment)
  const hours = getCommunicationHours({ nowMs, timeZone: 'America/New_York' })
  assert.ok(hours.valid)
  return { recipientId: assignment.ownerId, payload: { buyerName: 'Synthetic Buyer', buyerPhone: 'synthetic-phone' },
    status: hours.isOpen ? 'ready_not_sent' : 'queued_not_sent', availableAtMs: hours.nextOpensAtMs ?? nowMs }
}

assert.equal(syntheticPurchase({ id: 'unapproved', ownerId: customers[0].id, credits: 2, approved: false, paymentVerified: true }), 'rejected')
assert.equal(syntheticPurchase({ id: 'unverified', ownerId: customers[0].id, credits: 2, approved: true, paymentVerified: false }), 'rejected')
assert.equal(remaining(), 0)
for (const row of customers) assert.equal(syntheticPurchase({ id: `purchase-${row.id}`, ownerId: row.id, credits: 2, approved: true, paymentVerified: true }), 'funded')
assert.equal(syntheticPurchase({ id: 'purchase-synthetic-lo', ownerId: customers[0].id, credits: 2, approved: true, paymentVerified: true }), 'replayed')
assert.equal(remaining(), 4)
passed('Only explicitly approved, fake verified purchases fund credits; payment replay adds nothing.')

const first = apply(inquiry('call-a', 'buyer-a'))
const second = apply(inquiry('call-b', 'buyer-b', start + 1000))
assert.deepEqual([first.ownerId, second.ownerId], ['synthetic-lo', 'synthetic-realtor'])
assert.equal(remaining(), 2)
passed('Two different buyers rotate LO → Realtor in one shared market pool, one credit each.')

const cursorBeforeRepeat = cursor
customers[0].paused = true
const repeat = apply(inquiry('text-a', 'buyer-a', start + 2000))
assert.equal(repeat.status, 'retain')
assert.equal(repeat.ownerId, first.ownerId)
assert.equal(remaining(), 2)
assert.equal(cursor, cursorBeforeRepeat)
customers[0].paused = false
passed('A repeat text stays with the original owner during pause, with no new debit or rotation.')

const missed = missedCallIntent(second.assignmentId, start + 3000)
assert.equal(LIVE_CALL_ANSWER_WINDOW_SECONDS, 30)
assert.equal(missed.recipientId, second.ownerId)
assert.equal(missed.status, 'ready_not_sent')
assert.equal(assignments.length, 2)
assert.equal(remaining(), 2)
passed('Missed-call text intent targets the assigned Realtor; ownership and the original charge remain.')

const overnight = missedCallIntent(first.assignmentId, Date.parse('2026-12-06T01:00:00Z'))
assert.equal(overnight.status, 'queued_not_sent')
assert.equal(overnight.availableAtMs, Date.parse('2026-12-06T14:00:00Z'))
assert.equal(getCommunicationHours({ nowMs: start, timeZone: 'America/Los_Angeles' }).isOpen, false)
passed('Overnight notification waits until 9 AM market time; different market time zones are honored.')

// Simulates an authorized direct handoff to a self-registered, attested synthetic Realtor.
// The real authenticated handoff RPC, privacy enforcement and recipient query are not built here.
const freeRecipient = customer('synthetic-preferred-realtor', 'realtor')
assert.equal(eligibilityForFreeRealtorHandoff(freeRecipient, dma, start), true)
const beforeHandoff = remaining()
handoffs.push({ assignmentId: first.assignmentId, assigningOwnerId: first.ownerId, realtorId: freeRecipient.id })
assert.equal(assignments[0].ownerId, 'synthetic-lo')
assert.equal(handoffs[0].realtorId, freeRecipient.id)
assert.equal(remaining(), beforeHandoff)
passed('A direct Realtor handoff is recorded separately; the LO remains owner and no second credit is used.')

const overnightTime = Date.parse('2026-12-06T01:00:00Z')
const overnightForm = inquiry('form-c', 'buyer-c', overnightTime, { channel: 'form' })
const formPlan = planFormInquiry({ inquiry: overnightForm, customers, assignments, lastAssignedCustomerId: cursor, nowMs: overnightTime }, { timeZone: 'America/New_York' })
assert.equal(formPlan.allocation.status, 'allocate')
assert.equal(formPlan.notification.status, 'queued_intent')
assert.equal(formPlan.notification.availableAtMs, Date.parse('2026-12-06T14:00:00Z'))
apply(overnightForm)
assert.equal(remaining(), 1)
passed('An overnight form assigns and debits immediately; its outbound notification waits until 9 AM.')
apply(inquiry('form-d', 'buyer-d', overnightTime + 1000, { channel: 'form' }))
const exhausted = apply(inquiry('form-e', 'buyer-e', overnightTime + 2000))
assert.equal(exhausted.reason, 'no_eligible_customer')
assert.equal(remaining(), 0)
assert.equal(ledger.filter((item) => item.kind === 'synthetic_purchase').length, 2)
const zeroBalanceRepeat = apply(inquiry('form-a-repeat', 'buyer-a', overnightTime + 3000))
assert.equal(zeroBalanceRepeat.status, 'retain')
assert.equal(remaining(), 0)
passed('At zero credits new buyers wait, existing buyers stay owned, and no automatic purchase occurs.')

const later = start + 31 * day
assert.equal(syntheticPurchase({ id: 'approved-topup', ownerId: customers[1].id, credits: 1, approved: true, paymentVerified: true, atMs: later }), 'funded')
const newEpisode = apply(inquiry('buyer-a-new-inquiry', 'buyer-a', later))
assert.equal(newEpisode.status, 'allocate')
assert.equal(newEpisode.ownerId, 'synthetic-realtor')
assert.equal(assignments[0].ownerId, 'synthetic-lo')
const replay = apply(inquiry('call-a', 'buyer-a'), later + 1000)
assert.equal(replay.status, 'retain')
assert.equal(replay.ownerId, 'synthetic-lo')
assert.equal(remaining(), 0)
passed('An approved purchase restores capacity; a new inquiry after 30 days may rotate, while old event replay never rebills.')

for (const patch of [{ dmaId: null }, { canonicalBuyerId: null }, { appropriateConsent: false }]) {
  const result = apply(inquiry('unresolved', 'new-buyer', later + 2000, patch))
  assert.equal(result.status, 'hold')
  assert.equal(result.debit, null)
}
assert.equal(ledger.filter((item) => item.kind === 'synthetic_debit').length, 5)
assert.equal(assignments.length, 5)
assert.equal(remaining(), 0)
passed('Unresolved market/identity and missing consent cannot create a charge or assignment.')

const reviewedTerms = preparePurchaseTermsForReview({ version: 'synthetic-catalog-v1', dmaId: dma, ...INITIAL_COMMERCIAL_DEFAULTS }, 'lender', 50000)
assert.equal(reviewedTerms.amountCents, 50000)
assert.equal(reviewedTerms.leadPriceCents, 4900)
assert.equal(reviewedTerms.executable, false)
assert.equal(reviewedTerms.accountingApprovalRequired, true)
const residual = describeDollarBalance(1000, 4900)
assert.equal(residual.balanceCents, 1000)
assert.equal(residual.canCoverLeadAtQuotedPrice, false)
assert.equal(residual.notice, 'low')
passed('Dollar-price review preserves the full $500 and residual value; actual conversion/accounting stays approval-gated.')

const replacement = screenReplacementRequest({ debitId: 'synthetic-debit', ownerId: 'synthetic-lo', requesterId: 'synthetic-lo',
  billedAtMs: start, requestedAtMs: start + day, reason: 'invalid_contact', evidenceRefs: ['synthetic-evidence'], existingRequestId: null })
assert.equal(replacement.status, 'admin_review')
assert.equal(replacement.automaticCredit, false)
assert.equal(replacement.creditDelta, 0)
passed('Evidence-backed replacement request waits for admin review and never restores credits automatically.')

console.log('Offline synthetic marketplace demo — no database, providers or real messages.')
for (const message of checks) console.log(`PASS: ${message}`)
console.log(`${checks.length} scenarios passed. Database transactions, real permissions and provider delivery remain separate implementation work.`)
