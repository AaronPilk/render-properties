import test from 'node:test'
import assert from 'node:assert/strict'
import { planFormInquiry } from '../worker/marketplace/forms.ts'
import { DEFAULT_DUPLICATE_WINDOW_MS } from '../worker/marketplace/policy.ts'
import { getCommunicationHours } from '../worker/marketplace/hours.ts'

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

test('earlier configured opening cannot release overnight form texts before 9 AM, including on recheck', () => {
  const communication = { timeZone: 'America/New_York', opensAt: '07:00' }
  const result = planFormInquiry(input(), communication)
  assert.equal(result.allocation.status, 'allocate')
  assert.equal(result.notification.status, 'queued_intent')
  assert.equal(result.notification.availableAtMs, Date.parse('2026-12-06T14:00:00Z'))
  const early = Date.parse('2026-12-06T12:00:00Z') // 7 AM New York.
  const atOpening = planFormInquiry(input({ nowMs: early, assignments: [assignment] }), communication)
  assert.equal(atOpening.allocation.status, 'retain'); assert.equal(atOpening.allocation.debit, null)
  assert.equal(atOpening.notification.status, 'queued_intent')
  assert.equal(atOpening.notification.availableAtMs, Date.parse('2026-12-06T14:00:00Z'))
  assert.equal(getCommunicationHours({ nowMs: early, ...communication }).isOpen, true,
    'other approved call/text hours retain their separately configured opening')
  const nine = Date.parse('2026-12-06T14:00:00Z')
  const ready = planFormInquiry(input({ nowMs: nine, assignments: [assignment] }), communication)
  assert.equal(ready.notification.status, 'ready_intent'); assert.equal(ready.notification.availableAtMs, nine)
})

test('later approved opening wins; windows ending before 9 AM hold form messages without delaying allocation', () => {
  const later = planFormInquiry(input(), { timeZone: 'America/New_York', opensAt: '10:00' })
  assert.equal(later.notification.availableAtMs, Date.parse('2026-12-06T15:00:00Z'))
  for (const closesAt of ['08:00', '09:00']) {
    const noWindow = planFormInquiry(input(), { timeZone: 'America/New_York', opensAt: '07:00', closesAt })
    assert.equal(noWindow.allocation.status, 'allocate')
    assert.equal(noWindow.notification.status, 'held'); assert.equal(noWindow.notification.availableAtMs, null)
  }
  const invalid = planFormInquiry(input(), { timeZone: 'America/New_York', opensAt: '07:99' })
  assert.equal(invalid.notification.status, 'held')
})

test('form minimum is 9 AM in the market time zone across daylight saving changes', () => {
  for (const [receipt, timeZone, expected] of [
    ['2027-03-14T06:00:00Z', 'America/New_York', '2027-03-14T13:00:00Z'],
    ['2027-11-07T05:00:00Z', 'America/New_York', '2027-11-07T14:00:00Z'],
    ['2027-03-14T09:00:00Z', 'America/Los_Angeles', '2027-03-14T16:00:00Z'],
  ]) {
    const receivedAtMs = Date.parse(receipt)
    const result = planFormInquiry(input({ nowMs: receivedAtMs, inquiry: { ...inquiry, receivedAtMs } }), { timeZone, opensAt: '07:00' })
    assert.equal(result.notification.status, 'queued_intent')
    assert.equal(result.notification.availableAtMs, Date.parse(expected))
  }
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
