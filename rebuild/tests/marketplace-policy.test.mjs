import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_DUPLICATE_WINDOW_MS, qualifyBuyerInquiry, hasMarketRegistration, eligibilityForFreeRealtorHandoff, eligibilityForNewLead, decideMarketplaceAllocation } from '../worker/marketplace/policy.ts'

const day = 24 * 60 * 60 * 1000
const now = Date.parse('2026-12-05T15:00:00Z')
const dma = 'synthetic-dma-alpha'
const inquiry = (patch = {}) => ({ id: 'inquiry-new', canonicalBuyerId: 'buyer-one', dmaId: dma, receivedAtMs: now,
  genuineBuyer: true, validContact: true, appropriateConsent: true, ...patch })
const registration = (customerRole = 'lender', patch = {}) => ({ role: customerRole, dmaId: dma,
  authorizedToServe: true, attestedAtMs: now - 100 * day, withdrawnAtMs: null,
  licenseNumber: customerRole === 'realtor' ? 'synthetic-license' : null, licenseState: 'NC',
  nmlsId: customerRole === 'lender' ? '123456' : null,
  mortgageLicensingKind: customerRole === 'lender' ? 'state_licensed' : null,
  federallyCharteredEmployer: null, ...patch })
const customer = (id = 'lender-one', customerRole = 'lender', patch = {}) => ({ id, role: customerRole, paused: false,
  suspended: false, creditsByDma: { [dma]: 1 }, registrations: [registration(customerRole)], ...patch })
const assignment = (patch = {}) => ({ id: 'assignment-one', inquiryId: 'inquiry-original', canonicalBuyerId: 'buyer-one',
  dmaId: dma, ownerId: 'lender-one', assignedAtMs: now - day, duplicateWindowMs: DEFAULT_DUPLICATE_WINDOW_MS, ...patch })
const decide = (patch = {}) => decideMarketplaceAllocation({ inquiry: inquiry(), customers: [customer()], assignments: [],
  lastAssignedCustomerId: null, nowMs: now, ...patch })
const noCharge = (result) => { assert.equal(result.debit, null); assert.equal(result.advanceCursor, false) }

test('genuine consented buyers qualify without preapproval, urgency or a response', () => {
  assert.deepEqual(qualifyBuyerInquiry(inquiry({ preapproved: false, buyingImmediately: false, responded: false })), { qualified: true, reason: 'qualified' })
  for (const [field, value, reason] of [
    ['genuineBuyer', false, 'not_genuine_buyer'], ['genuineBuyer', null, 'genuine_buyer_unverified'],
    ['validContact', false, 'contact_invalid'], ['validContact', null, 'contact_unverified'],
    ['appropriateConsent', false, 'consent_missing'], ['appropriateConsent', null, 'consent_unverified'],
    ['dmaId', null, 'dma_unresolved'], ['canonicalBuyerId', null, 'identity_unresolved'],
  ]) {
    const result = decide({ inquiry: inquiry({ [field]: value }) })
    assert.equal(result.status, 'hold'); assert.equal(result.reason, reason); noCharge(result)
  }
})

test('one shared stable rotation alternates eligible lenders and Realtors without role priority', () => {
  const customers = [customer('lo-1'), customer('agent-1', 'realtor'), customer('lo-2'), customer('agent-2', 'realtor')]
  let cursor = null
  const owners = []
  for (let index = 0; index < 5; index += 1) {
    const result = decide({ customers, lastAssignedCustomerId: cursor, inquiry: inquiry({ id: `inquiry-${index}`, canonicalBuyerId: `buyer-${index}` }) })
    assert.equal(result.status, 'allocate'); assert.equal(result.advanceCursor, true)
    owners.push(result.ownerId); cursor = result.nextCursor
  }
  assert.deepEqual(owners, ['lo-1', 'agent-1', 'lo-2', 'agent-2', 'lo-1'])
})

test('only a positive safe integer credit in the requested DMA funds selection', () => {
  for (const balance of [0, -1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '1', undefined]) {
    assert.equal(eligibilityForNewLead(customer('c', 'lender', { creditsByDma: { [dma]: balance, 'synthetic-dma-beta': 20 } }), dma, now).reason, 'insufficient_dma_credits')
  }
  const result = decide({ customers: [customer('empty', 'lender', { creditsByDma: { [dma]: 0, 'synthetic-dma-beta': 9 } }), customer('agent', 'realtor')] })
  assert.deepEqual(result.debit, { customerId: 'agent', dmaId: dma, credits: 1 })
  const exhausted = decide({ customers: [customer('agent', 'realtor', { creditsByDma: { [dma]: 0 } })], lastAssignedCustomerId: 'agent' })
  assert.equal(exhausted.reason, 'no_eligible_customer'); noCharge(exhausted)
})

test('paused, suspended, incomplete and withdrawn registrations cannot enter paid rotation', () => {
  const blocked = [
    customer('paused', 'lender', { paused: true }), customer('suspended', 'lender', { suspended: true }),
    customer('role', 'vendor'), customer('truthy', 'lender', { suspended: 'false' }),
    ...[{ authorizedToServe: false }, { authorizedToServe: 'true' }, { withdrawnAtMs: now }, { role: 'realtor' },
      { dmaId: 'synthetic-dma-beta' }, { attestedAtMs: now + 1 }, { attestedAtMs: null },
      { withdrawnAtMs: undefined }, { nmlsId: '' }, { nmlsId: 'not-a-number' }, { mortgageLicensingKind: null },
      { licenseState: null }, { mortgageLicensingKind: 'federally_registered', federallyCharteredEmployer: null },
    ].map((patch, index) => customer(`bad-${index}`, 'lender', { registrations: [registration('lender', patch)] })),
  ]
  for (const row of blocked) assert.equal(eligibilityForNewLead(row, dma, now).eligible, false)
  assert.equal(decide({ customers: [...blocked, customer('agent-good', 'realtor')] }).ownerId, 'agent-good')
  assert.equal(eligibilityForNewLead(customer('valid-now', 'lender', { registrations: [registration('lender', { attestedAtMs: now })] }), dma, now).eligible, true)
})

test('federal MLO still supplies NMLS and employer; registrations have no routine annual verification gate', () => {
  const federal = customer('bank-lo', 'lender', { registrations: [registration('lender', {
    mortgageLicensingKind: 'federally_registered', federallyCharteredEmployer: 'Synthetic National Bank',
    licenseState: null, attestedAtMs: now - 3 * 365 * day,
  })] })
  assert.equal(hasMarketRegistration(federal, dma, now), true)
  assert.equal(eligibilityForNewLead(federal, dma, now).eligible, true)
  assert.equal(hasMarketRegistration({ ...federal, registrations: [{ ...federal.registrations[0], nmlsId: null }] }, dma, now), false)
  // Legacy verifier/expiry fields are not substitutes for the required declaration.
  assert.equal(hasMarketRegistration(customer('old', 'lender', { registrations: [], licenses: [{ verified: true, active: true }] }), dma, now), false)
})

test('free Realtor handoffs require the same market registration, without buying credits or accepting a match', () => {
  const free = customer('free-realtor', 'realtor', { creditsByDma: {}, paused: true })
  assert.equal(eligibilityForFreeRealtorHandoff(free, dma, now), true)
  for (const patch of [{ licenseNumber: null }, { licenseState: null }, { authorizedToServe: false }, { withdrawnAtMs: now }]) {
    assert.equal(eligibilityForFreeRealtorHandoff({ ...free, registrations: [registration('realtor', patch)] }, dma, now), false)
  }
  assert.equal(eligibilityForFreeRealtorHandoff({ ...free, suspended: true }, dma, now), false)
  assert.equal(eligibilityForFreeRealtorHandoff(free, 'other-market', now), false)
})

test('cross-channel repeats preserve original owner with no debit or cursor movement despite pause or zero balance', () => {
  const original = assignment()
  for (const channel of ['form', 'call', 'text']) {
    const result = decide({ inquiry: inquiry({ id: `repeat-${channel}`, channel }), assignments: [original],
      customers: [customer('lender-one', 'lender', { paused: true, creditsByDma: { [dma]: 0 } }), customer('agent', 'realtor')],
      lastAssignedCustomerId: 'agent' })
    assert.equal(result.status, 'retain'); assert.equal(result.ownerId, original.ownerId)
    assert.equal(result.assignmentId, original.id); assert.equal(result.delivery, 'allowed')
    assert.equal(result.nextCursor, 'agent'); noCharge(result)
  }
  assert.equal(original.assignedAtMs, now - day)
})

test('30-day duplicate window is anchored to original assignment and exclusive at the boundary', () => {
  assert.equal(DEFAULT_DUPLICATE_WINDOW_MS, 30 * day)
  const original = assignment({ assignedAtMs: now - DEFAULT_DUPLICATE_WINDOW_MS })
  assert.equal(decide({ assignments: [original], inquiry: inquiry({ receivedAtMs: now - 1 }) }).status, 'retain')
  const atBoundary = decide({ assignments: [original] })
  assert.equal(atBoundary.status, 'allocate'); assert.deepEqual(atBoundary.debit, { customerId: 'lender-one', dmaId: dma, credits: 1 })
  // A repeat near the end is an interaction, not a new assignment/window anchor.
  const nearEnd = decide({ assignments: [original], inquiry: inquiry({ id: 'near-end', receivedAtMs: now - 5 }) })
  assert.equal(nearEnd.status, 'retain'); assert.equal(original.assignedAtMs, now - 30 * day)
  assert.equal(decide({ assignments: [original], inquiry: inquiry({ id: 'after', receivedAtMs: now + 1 }), nowMs: now + 1 }).status, 'allocate')
})

test('configurable window and old inquiry replay do not rebill while pre-assignment arrivals hold', () => {
  assert.equal(decide({ assignments: [assignment({ assignedAtMs: now - 8 * day, duplicateWindowMs: 7 * day })], duplicateWindowMs: 7 * day }).status, 'allocate')
  assert.equal(decide({ assignments: [assignment({ assignedAtMs: now - 8 * day, duplicateWindowMs: 9 * day })], duplicateWindowMs: 9 * day }).status, 'retain')
  const early = decide({ assignments: [assignment()], inquiry: inquiry({ receivedAtMs: now - 2 * day }) })
  assert.equal(early.reason, 'historical_episode_unresolved'); noCharge(early)
  const replay = decide({ assignments: [assignment({ assignedAtMs: now - 90 * day })], inquiry: inquiry({ id: 'inquiry-original' }) })
  assert.equal(replay.reason, 'inquiry_replay'); noCharge(replay)
})

test('multi-episode late events retain the owner at receipt time and never disclose to a newer owner', () => {
  const dayZero = now - 32 * day
  const original = assignment({ assignedAtMs: dayZero })
  const newer = assignment({ id: 'assignment-two', inquiryId: 'inquiry-two', ownerId: 'agent', assignedAtMs: dayZero + 31 * day })
  const customers = [customer(), customer('agent', 'realtor')]
  const history = [newer, original]
  const late = decide({ assignments: history, customers, inquiry: inquiry({ id: 'late-text', receivedAtMs: dayZero + 10 * day }), lastAssignedCustomerId: 'agent' })
  assert.equal(late.status, 'retain'); assert.equal(late.ownerId, 'lender-one'); assert.equal(late.assignmentId, original.id)
  assert.equal(late.delivery, 'allowed'); assert.equal(late.nextCursor, 'agent'); noCharge(late)
  const replay = decide({ assignments: history, customers, inquiry: inquiry({ id: 'inquiry-original' }) })
  assert.equal(replay.ownerId, 'lender-one'); assert.equal(replay.reason, 'inquiry_replay'); noCharge(replay)
  const current = decide({ assignments: history, customers })
  assert.equal(current.ownerId, 'agent'); assert.equal(current.assignmentId, newer.id); noCharge(current)
  const gap = decide({ assignments: history, customers, inquiry: inquiry({ id: 'late-gap', receivedAtMs: dayZero + 30 * day + 1 }) })
  assert.equal(gap.status, 'hold'); assert.equal(gap.reason, 'historical_episode_unresolved'); noCharge(gap)
  const conflicting = assignment({ id: 'conflict', inquiryId: 'conflict-inquiry', ownerId: 'agent', assignedAtMs: dayZero })
  const ambiguous = decide({ assignments: [...history, conflicting], customers, inquiry: inquiry({ id: 'late-conflict', receivedAtMs: dayZero + 10 * day }) })
  assert.equal(ambiguous.reason, 'conflicting_history'); noCharge(ambiguous)
})

test('overlapping protection episodes fail closed across different timestamps, repeated owners and exact replays', () => {
  const dayZero = now - 2 * day
  const original = assignment({ assignedAtMs: dayZero, duplicateWindowMs: 30 * day })
  for (const ownerId of ['agent', 'lender-one']) {
    const second = assignment({ id: 'assignment-second', inquiryId: 'inquiry-second', assignedAtMs: dayZero + day, ownerId, duplicateWindowMs: 30 * day })
    for (const inquiryId of ['inquiry-new', original.inquiryId, second.inquiryId]) {
      const result = decide({ assignments: [second, original], customers: [customer(), customer('agent', 'realtor')],
        inquiry: inquiry({ id: inquiryId }), lastAssignedCustomerId: 'agent' })
      assert.equal(result.status, 'hold'); assert.equal(result.reason, 'conflicting_history')
      assert.equal(result.delivery, 'held'); assert.equal(result.ownerId, null)
      assert.equal(result.nextCursor, 'agent'); noCharge(result)
    }
  }
})

test('assignment-specific window snapshots preserve earlier policy instead of applying the current setting retroactively', () => {
  const dayZero = now - 10 * day
  const original = assignment({ assignedAtMs: dayZero, duplicateWindowMs: 7 * day })
  const newer = assignment({ id: 'assignment-newer', inquiryId: 'inquiry-newer', ownerId: 'agent', assignedAtMs: dayZero + 8 * day, duplicateWindowMs: 20 * day })
  const customers = [customer(), customer('agent', 'realtor')]
  const history = [original, newer]
  // A larger current default must not make historically nonoverlapping episodes conflict.
  const current = decide({ assignments: history, customers, duplicateWindowMs: 30 * day })
  assert.equal(current.status, 'retain'); assert.equal(current.ownerId, 'agent'); noCharge(current)
  // A smaller current default must not shorten the old owner's seven-day window.
  const delayed = decide({ assignments: history, customers, duplicateWindowMs: day, inquiry: inquiry({ id: 'late', receivedAtMs: dayZero + 5 * day }) })
  assert.equal(delayed.status, 'retain'); assert.equal(delayed.ownerId, 'lender-one'); noCharge(delayed)
  const stillProtected = decide({ assignments: history, customers, duplicateWindowMs: day })
  assert.equal(stillProtected.status, 'retain'); assert.equal(stillProtected.ownerId, 'agent')
  const conflictingLongWindow = [
    assignment({ assignedAtMs: now - 50 * day, duplicateWindowMs: 45 * day }),
    assignment({ id: 'second', inquiryId: 'second', ownerId: 'agent', assignedAtMs: now - 10 * day, duplicateWindowMs: 7 * day }),
  ]
  assert.equal(decide({ assignments: conflictingLongWindow, customers, duplicateWindowMs: day }).reason, 'conflicting_history')
})

test('adjacent protected episodes are legitimate and invalid historical window snapshots hold', () => {
  const first = assignment({ assignedAtMs: now - 8 * day, duplicateWindowMs: 7 * day })
  const adjacent = assignment({ id: 'adjacent', inquiryId: 'adjacent-inquiry', ownerId: 'agent', assignedAtMs: now - day, duplicateWindowMs: 30 * day })
  const result = decide({ assignments: [first, adjacent], customers: [customer(), customer('agent', 'realtor')] })
  assert.equal(result.status, 'retain'); assert.equal(result.ownerId, 'agent'); noCharge(result)
  for (const duplicateWindowMs of [undefined, 0, -1, 0.5, NaN, Infinity, null, '30', Number.MAX_SAFE_INTEGER]) {
    const invalid = decide({ assignments: [assignment({ duplicateWindowMs })] })
    assert.equal(invalid.reason, 'invalid_history'); noCharge(invalid)
  }
})

test('new inquiry after the window can go to a different funded role without replacing historical ownership', () => {
  const original = assignment({ assignedAtMs: now - 31 * day })
  const customers = [customer('lender-one', 'lender', { creditsByDma: { [dma]: 0 } }), customer('agent', 'realtor')]
  const planned = decide({ assignments: [original], customers, lastAssignedCustomerId: 'lender-one' })
  assert.equal(planned.status, 'allocate'); assert.equal(planned.ownerId, 'agent')
  // Simulated persisted history supplied by a caller, not written by the planner.
  const newer = assignment({ id: 'assignment-two', inquiryId: 'inquiry-new', ownerId: 'agent', assignedAtMs: now })
  const history = [original, newer]
  const replay = decide({ assignments: history, customers, inquiry: inquiry({ id: 'inquiry-original' }), lastAssignedCustomerId: 'agent' })
  assert.equal(replay.status, 'retain'); assert.equal(replay.ownerId, 'lender-one'); noCharge(replay)
  assert.equal(original.ownerId, 'lender-one'); assert.equal(newer.ownerId, 'agent')
})

test('explicitly purchased credits restore paid eligibility only when the customer is not paused', () => {
  const empty = customer('agent', 'realtor', { creditsByDma: { [dma]: 0 } })
  assert.equal(eligibilityForNewLead(empty, dma, now).eligible, false)
  const funded = { ...empty, creditsByDma: { [dma]: 2 } }
  assert.equal(eligibilityForNewLead(funded, dma, now).eligible, true)
  assert.equal(eligibilityForNewLead({ ...funded, paused: true }, dma, now).reason, 'paused')
  assert.equal(empty.creditsByDma[dma], 0)
})

test('unsafe delivery to suspended, missing or withdrawn-registration prior owner holds delivery without reselling', () => {
  const cases = [
    { customers: [customer('lender-one', 'lender', { suspended: true })], reason: 'owner_suspended' },
    { customers: [], reason: 'owner_unavailable' },
    { customers: [customer('lender-one', 'lender', { registrations: [registration('lender', { withdrawnAtMs: now })] })], reason: 'owner_registration_incomplete_or_withdrawn' },
  ]
  for (const { customers, reason } of cases) {
    const result = decide({ customers, assignments: [assignment()] })
    assert.equal(result.status, 'retain'); assert.equal(result.ownerId, 'lender-one'); assert.equal(result.reason, reason)
    assert.equal(result.delivery, 'held'); noCharge(result)
  }
  for (const patch of [{ appropriateConsent: false }, { validContact: null }, { dmaId: 'synthetic-dma-beta' }, { dmaId: null }]) {
    const result = decide({ assignments: [assignment()], inquiry: inquiry(patch) })
    assert.equal(result.status, 'retain'); assert.equal(result.delivery, 'held'); noCharge(result)
  }
})

test('unknown identity, DMA, cursor, malformed history or ambiguous pool never guesses an allocation', () => {
  for (const patch of [
    { inquiry: inquiry({ canonicalBuyerId: null, zip: '28202' }) }, { inquiry: inquiry({ dmaId: null, zip: '28202' }) },
    { lastAssignedCustomerId: 'missing' }, { customers: [customer(), customer()] },
    { assignments: [assignment({ assignedAtMs: now + 1 })] },
    { assignments: [assignment(), assignment({ id: 'second', inquiryId: 'other', ownerId: 'agent' })] },
    { assignments: [assignment()], inquiry: inquiry({ id: 'inquiry-original', canonicalBuyerId: 'different' }) },
    { duplicateWindowMs: 0 }, { duplicateWindowMs: Infinity }, { inquiry: inquiry({ receivedAtMs: now + 1 }) },
    { inquiry: inquiry({ genuineBuyer: 'true' }) },
  ]) { const result = decide(patch); assert.equal(result.status, 'hold'); noCharge(result) }
})

test('planner is deterministic and leaves customer balances, rotation order and assignment history untouched', () => {
  const input = { inquiry: inquiry(), customers: [customer(), customer('agent', 'realtor')], assignments: [], lastAssignedCustomerId: null, nowMs: now }
  const original = structuredClone(input)
  const first = decideMarketplaceAllocation(input)
  assert.deepEqual(decideMarketplaceAllocation(input), first)
  assert.deepEqual(input, original)
  assert.equal(input.customers[0].creditsByDma[dma], 1, 'debit is an intent only, not a committed balance mutation')
})
