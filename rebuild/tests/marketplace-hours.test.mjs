import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getCommunicationHours, LIVE_CALL_ANSWER_WINDOW_SECONDS } from '../worker/marketplace/hours.ts'

const check = (iso, timeZone = 'America/New_York', settings = {}) => getCommunicationHours({ nowMs: Date.parse(iso), timeZone, ...settings })
const closedUntil = (iso) => ({ valid: true, isOpen: false, nextOpensAtMs: Date.parse(iso) })
const open = { valid: true, isOpen: true, nextOpensAtMs: null }

test('daily 9 AM opening inclusive and 7 PM closing exclusive in winter', () => {
  assert.equal(LIVE_CALL_ANSWER_WINDOW_SECONDS, 30)
  assert.deepEqual(check('2026-01-15T13:59:59.999Z'), closedUntil('2026-01-15T14:00:00Z'))
  assert.deepEqual(check('2026-01-15T14:00:00Z'), open)
  assert.deepEqual(check('2026-01-15T23:59:59.999Z'), open)
  assert.deepEqual(check('2026-01-16T00:00:00Z'), closedUntil('2026-01-16T14:00:00Z'))
})

test('same market and times account for summer and spring-forward', () => {
  assert.deepEqual(check('2026-07-15T12:59:00Z'), closedUntil('2026-07-15T13:00:00Z'))
  assert.deepEqual(check('2026-03-08T06:30:00Z'), closedUntil('2026-03-08T13:00:00Z'))
  assert.deepEqual(check('2026-03-08T13:00:00Z'), open)
})

test('fall-back and different market time zones preserve local next opening', () => {
  assert.deepEqual(check('2026-11-01T05:30:00Z'), closedUntil('2026-11-01T14:00:00Z'))
  assert.deepEqual(check('2026-11-01T06:30:00Z'), closedUntil('2026-11-01T14:00:00Z'))
  assert.deepEqual(check('2026-07-15T13:00:00Z', 'America/Los_Angeles'), closedUntil('2026-07-15T16:00:00Z'))
})

test('configurable hours open at the first real instant in a DST gap and find repeated time', () => {
  assert.deepEqual(check('2026-03-08T06:00:00Z', 'America/New_York', { opensAt: '02:30', closesAt: '03:30' }), closedUntil('2026-03-08T07:00:00Z'))
  assert.deepEqual(check('2026-03-08T06:00:00Z', 'America/New_York', { opensAt: '02:15', closesAt: '02:45' }), closedUntil('2026-03-09T06:15:00Z'))
  assert.deepEqual(check('2026-11-01T06:15:00Z', 'America/New_York', { opensAt: '01:30', closesAt: '02:30' }), closedUntil('2026-11-01T06:30:00Z'))
  assert.deepEqual(check('2026-07-15T13:00:00Z', 'America/New_York', { opensAt: '10:00', closesAt: '17:00' }), closedUntil('2026-07-15T14:00:00Z'))
})

test('invalid timezone, time, date and non-same-day windows fail closed', () => {
  const invalid = { valid: false, isOpen: false, nextOpensAtMs: null }
  assert.deepEqual(check('2026-01-15T14:00:00Z', 'Not/AZone'), invalid)
  assert.deepEqual(check('2026-01-15T14:00:00Z', ''), invalid)
  assert.deepEqual(getCommunicationHours({ nowMs: NaN, timeZone: 'UTC' }), invalid)
  assert.deepEqual(getCommunicationHours({ nowMs: Date.parse('2026-01-15T14:00:00Z'), timeZone: 'UTC', opensAt: null }), invalid)
  assert.deepEqual(check('2026-01-15T14:00:00Z', 'UTC', { opensAt: '9:00' }), invalid)
  assert.deepEqual(check('2026-01-15T14:00:00Z', 'UTC', { opensAt: '20:00', closesAt: '09:00' }), invalid)
  assert.deepEqual(check('2026-01-15T14:00:00Z', 'UTC', { opensAt: '09:00', closesAt: '09:00' }), invalid)
})
