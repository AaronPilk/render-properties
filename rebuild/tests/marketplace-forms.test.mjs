import test from 'node:test'
import assert from 'node:assert/strict'
import { planFormInquiry } from '../worker/marketplace/forms.ts'
import { DEFAULT_DUPLICATE_WINDOW_MS } from '../worker/marketplace/policy.ts'

const now = Date.parse('2026-12-06T01:00:00Z') // 8 PM New York, before next morning.
const dma = 'synthetic-dma'
const customer = { id: 'synthetic-lo', role: 'lender', paused: false, suspended: false, creditsByDma: { [dma]: 1 },
  registrations: [{ role: 'lender', dmaId: dma, authorizedToServe: true, attestedAtMs: now - 1, withdrawnAtMs: null,
    nmlsId: '123456', mortgageLicensingKind: 'state_licensed', licenseState: 'NC', licenseNumber: null, federallyCharteredEmployer: null }] }
const inquiry = { id: 'synthetic-inquiry', canonicalBuyerId: 'synthetic-buyer', dmaId: dma, receivedAtMs: now,
  genuineBuyer: true, validContact: true, appropriateConsent: true }
const input = (patch = {}) => ({ inquiry, customers: [customer], assignments: [], nowMs: now, lastAssignedCustomerId: null, ...patch })
const assignment = { id: 'original-assignment', inquiryId: inquiry.id, canonicalBuyerId: inquiry.canonicalBuyerId,
  dmaId: dma, ownerId: customer.id, assignedAtMs: now, duplicateWindowMs: DEFAULT_DUPLICATE_WINDOW_MS }

test('overnight forms plan ownership and debit immediately, with notification queued for next 9 AM market time', () => {
  const result = planFormInquiry(input(), { timeZone: 'America/New_York' })
  assert.equal(result.allocation.status, 'allocate')
  assert.deepEqual(result.allocation.debit, { customerId: customer.id, dmaId: dma, credits: 1 })
  assert.equal(result.allocation.advanceCursor, true)
  assert.deepEqual(result.notification, { status: 'queued_intent', recipientId: customer.id, availableAtMs: Date.parse('2026-12-06T14:00:00Z') })
  assert.equal(customer.creditsByDma[dma], 1, 'planner creates an atomic-commit intent, not a balance mutation')
})

test('opening changes notification readiness, never ownership or credits for a repeat form', () => {
  const opens = Date.parse('2026-12-06T14:00:00Z')
  const result = planFormInquiry(input({ nowMs: opens, assignments: [assignment], inquiry: { ...inquiry, id: 'new-form', receivedAtMs: opens },
    customers: [{ ...customer, creditsByDma: { [dma]: 0 } }] }), { timeZone: 'America/New_York' })
  assert.equal(result.allocation.status, 'retain'); assert.equal(result.allocation.debit, null)
  assert.equal(result.allocation.ownerId, customer.id); assert.equal(result.notification.status, 'ready_intent')
  assert.equal(result.notification.availableAtMs, opens)
})

test('ambiguous identity, changed-market protection and unknown communication settings never disclose a buyer to a new owner', () => {
  const ambiguous = planFormInquiry(input({ inquiry: { ...inquiry, canonicalBuyerId: null } }), { timeZone: 'America/New_York' })
  assert.equal(ambiguous.allocation.status, 'hold'); assert.equal(ambiguous.notification.status, 'held')
  const changed = planFormInquiry(input({ assignments: [assignment], inquiry: { ...inquiry, id: 'repeat-other-market', dmaId: 'other-market' } }), { timeZone: 'America/New_York' })
  assert.equal(changed.allocation.status, 'retain'); assert.equal(changed.allocation.reason, 'repeat_market_changed')
  assert.equal(changed.allocation.debit, null); assert.equal(changed.notification.recipientId, null)
  const unknownTimeZone = planFormInquiry(input(), { timeZone: 'not-a-zone' })
  assert.equal(unknownTimeZone.notification.status, 'held'); assert.equal(unknownTimeZone.notification.availableAtMs, null)
})
