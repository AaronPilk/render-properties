import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dollarsToCents, newMarket, normalizeMarket, newRegistration, normalizeRegistration, PROFESSIONAL_ATTESTATION, loadMarkets, saveMarket, loadRegistrations, saveRegistration, marketHistory } from '../src/marketplace/data.ts'
import { pathForSection, sectionForPath } from '../src/workspace/navigation.ts'

const id = '00000000-0000-4000-8000-000000000001'
const market = { ...newMarket(), code: 'TEST-DMA', name: 'Synthetic market', boundaryReference: 'Synthetic boundary v1', timeZone: 'America/New_York', changeReason: 'Test settings', id, version: 1, updatedAt: '2026-12-05T12:00:00Z' }
const draft = { ...market, expectedVersion: 1 }
const realtor = { ...newRegistration('realtor'), licenseNumber: 'SYNTHETIC-1', licenseState: 'FL', attested: true, marketIds: [id] }
const registration = { ...realtor, id, version: 1, attestedAt: market.updatedAt, updatedAt: market.updatedAt }
function client(data, error = null) { const calls = []; return { calls, rpc: async (...args) => { calls.push(args); return { data, error } } } }

test('dollar input retains cents exactly without silently rounding residual prepaid value', () => {
  assert.equal(dollarsToCents('500'), 50000)
  assert.equal(dollarsToCents('0.01'), 1)
  assert.equal(dollarsToCents('10.10'), 1010)
  for (const input of ['49.999', '-1', 'NaN', '1e2', '$500', '', '500 ', '0x10', '1000000']) assert.throws(() => dollarsToCents(input))
})
test('admin market writes allowlist fields and carry a version check', async () => {
  const api = client(market)
  await saveMarket(api, { ...draft, ownerId: 'other', paid: true, extra: 'secret' })
  const [name, args] = api.calls[0]
  assert.equal(name, 'admin_save_marketplace_market')
  assert.equal(args.payload.expectedVersion, 1)
  assert.equal(args.payload.loPriceCents, 4900)
  assert.equal(args.payload.minimumPurchaseCents, 50000)
  for (const injected of ['ownerId', 'paid', 'extra', 'version', 'updatedAt']) assert.equal(Object.hasOwn(args.payload, injected), false)
  assert.throws(() => normalizeMarket({ ...draft, expectedVersion: null }))
})
test('market validation enforces timezone, money, relative prices and advertising limits', () => {
  for (const patch of [{ code: 'x' }, { timeZone: 'nonsense' }, { timeZone: '+05:00' }, { realtorPriceCents: 4900 }, { loPriceCents: 49.5 }, { minimumPurchaseCents: 0 }, { opensAt: '19:00' }, { duplicateWindowDays: 0 }, { targetAcquisitionCostCents: 3400 }, { realtorAcquisitionCeilingCents: 3501 }, { changeReason: '' }]) assert.throws(() => normalizeMarket({ ...draft, ...patch }), JSON.stringify(patch))
  assert.equal(normalizeMarket({ ...draft, code: 'test-dma' }).code, 'TEST-DMA')
})
test('professional registration is scoped by server session and cannot inject admin, balance or verified status', async () => {
  const api = client(registration)
  const saved = await saveRegistration(api, { ...realtor, userId: 'someone-else', verified: true, balanceCents: 1000000 })
  assert.equal(saved.role, 'realtor')
  assert.equal(api.calls[0][0], 'save_marketplace_registration')
  for (const injected of ['userId', 'verified', 'balanceCents']) assert.equal(Object.hasOwn(api.calls[0][1].payload, injected), false)
  assert.equal(api.calls[0][1].payload.expectedVersion, null)
  for (const patch of [{ role: 'admin' }, { attested: false }, { licenseState: 'ZZ' }, { licenseNumber: '' }, { marketIds: [id, id] }]) assert.throws(() => normalizeRegistration({ ...realtor, ...patch }))
})
test('NMLS and employer remain required for federal registration while state license is not', () => {
  const federal = { ...newRegistration('lender'), attested: true, nmlsId: '123456', mortgageLicensingKind: 'federally_registered', federallyCharteredEmployer: 'Synthetic Bank' }
  assert.equal(normalizeRegistration(federal).licenseState, '')
  assert.throws(() => normalizeRegistration({ ...federal, nmlsId: '' }))
  assert.throws(() => normalizeRegistration({ ...federal, federallyCharteredEmployer: '' }))
  const stateLicensed = { ...federal, mortgageLicensingKind: 'state_licensed', licenseState: 'NC' }
  assert.equal(normalizeRegistration(stateLicensed).federallyCharteredEmployer, '')
  assert.throws(() => normalizeRegistration({ ...stateLicensed, licenseState: '' }))
})
test('account setup can be completed before markets open and updates require a version', () => {
  assert.deepEqual(normalizeRegistration({ ...realtor, marketIds: [] }).marketIds, [])
  assert.equal(normalizeRegistration({ ...realtor, expectedVersion: 2 }).expectedVersion, 2)
  assert.throws(() => normalizeRegistration({ ...realtor, expectedVersion: -1 }))
})
test('RPC reads fail closed on denied or malformed records instead of fabricating success or zero balances', async () => {
  await assert.rejects(loadMarkets(client(null, { code: '42501' })))
  await assert.rejects(loadMarkets(client([{ ...market, realtorPriceCents: '3400' }])))
  await assert.rejects(loadRegistrations(client([{ ...registration, role: 'admin' }])))
  const api = client([market])
  assert.equal((await loadMarkets(api))[0].name, market.name)
  assert.equal(api.calls[0][0], 'marketplace_markets')
  await loadMarkets(api, true)
  assert.equal(api.calls[1][0], 'admin_marketplace_markets')
  await marketHistory(api, id)
  assert.deepEqual(api.calls[2], ['admin_marketplace_market_history', { p_market_id: id }])
  assert.equal((await loadRegistrations(client([registration])))[0].version, 1)
})
test('accepted attestation matches immutable audit wording and market navigation survives browser history', () => {
  const migration = readFileSync(new URL('../supabase/migrations/20261205194028_marketplace_market_registration_foundation.sql', import.meta.url), 'utf8')
  assert.ok(migration.includes(`'${PROFESSIONAL_ATTESTATION}'`))
  assert.equal(pathForSection('Markets'), '/app/markets')
  assert.equal(sectionForPath('/app/markets/'), 'Markets')
})
