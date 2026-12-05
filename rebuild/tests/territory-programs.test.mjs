import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePackageZips, loadTerritoryPrograms, saveRoutingPolicy, grantTerritoryPackage, revokeTerritoryPackage, territoryRoute } from '../src/territories/programs.ts'

function fake(results = {}) {
  const calls = []
  return { calls, client: { rpc: async (name, args) => { calls.push([name, args]); return results[name] ?? { data: null, error: null } } } }
}
const policy = { enabled: false, source_scope: 'render_inquiries', updated_at: '2026-12-04T10:00:00Z' }
const entry = { id: 'package', name: 'Atlanta', lender_name: 'Lender', postal_codes: ['01234', '30301'], starts_at: '2026-12-04T13:30:00Z', ends_at: '2027-01-04T13:30:00Z', active_grants: 2, total_grants: 2 }

test('ZIP parser preserves leading zeroes and accepts common separators', () => {
  assert.deepEqual(parsePackageZips(' 30301, 01234; 30305\n '), ['01234', '30301', '30305'])
  for (const bad of ['', '1234', '12345-1234', '12345,12345', '1234x', Array.from({ length: 201 }, (_, i) => String(i).padStart(5, '0')).join(',')]) assert.throws(() => parsePackageZips(bad), /unique five-digit ZIP/)
  assert.equal(parsePackageZips(Array.from({ length: 200 }, (_, i) => String(i).padStart(5, '0')).join(',')).length, 200)
})
test('load validates policy and package payloads', async () => {
  const f = fake({ admin_territory_routing_policy: { data: policy, error: null }, admin_territory_packages: { data: [entry], error: null } })
  assert.deepEqual(await loadTerritoryPrograms(f.client), { policy, packages: [entry] })
  assert.deepEqual(f.calls.map(([name]) => name).sort(), ['admin_territory_packages', 'admin_territory_routing_policy'])
  for (const bad of [{ ...policy, enabled: 'false' }, { ...policy, source_scope: 'unknown' }, null]) {
    await assert.rejects(loadTerritoryPrograms(fake({ admin_territory_routing_policy: { data: bad, error: null }, admin_territory_packages: { data: [entry], error: null } }).client), /Unable to load/)
  }
  for (const bad of [{ ...entry, postal_codes: ['1234'] }, { ...entry, active_grants: '2' }, {}]) {
    await assert.rejects(loadTerritoryPrograms(fake({ admin_territory_routing_policy: { data: policy, error: null }, admin_territory_packages: { data: [bad], error: null } }).client), /Unable to load/)
  }
})
test('routing scope is explicit and invalid inputs never call server', async () => {
  const f = fake()
  await saveRoutingPolicy(f.client, false, 'render_inquiries')
  await saveRoutingPolicy(f.client, true, 'all_unowned')
  assert.deepEqual(f.calls, [
    ['admin_save_territory_routing_policy', { p_enabled: false, p_source_scope: 'render_inquiries' }],
    ['admin_save_territory_routing_policy', { p_enabled: true, p_source_scope: 'all_unowned' }],
  ])
  await assert.rejects(saveRoutingPolicy(f.client, false, 'invalid'), /Invalid routing/)
  await assert.rejects(saveRoutingPolicy(f.client, 'false', 'render_inquiries'), /Invalid routing/)
  assert.equal(f.calls.length, 2)
})
test('package reservations send sorted ZIP strings and unchanged UTC instants', async () => {
  const f = fake(); const start = '2026-12-04T13:30:00.000Z', end = '2027-01-04T13:30:00.000Z'
  await grantTerritoryPackage(f.client, ' Atlanta ', 'lender', '30301,01234', start, end)
  assert.deepEqual(f.calls, [['admin_grant_territory_package', { p_name: 'Atlanta', p_lender: 'lender', p_zips: ['01234','30301'], p_start: start, p_end: end }]])
  for (const [name, lender, zips, first, last] of [
    ['', 'lender', '01234', start, end], ['ok', '', '01234', start, end], ['ok','lender','01234',end,start], ['ok','lender','01234','invalid',end], ['ok','lender','bad',start,end],
  ]) await assert.rejects(grantTerritoryPackage(f.client, name, lender, zips, first, last))
  assert.equal(f.calls.length, 1)
})
test('preview and apply use distinct RPCs and every server status is retained', async () => {
  const statuses = ['ready','disabled','routed','already_owned','outside_scope','missing_zip','no_active_owner','owner_ineligible','review_required']
  for (const status of statuses) {
    const f = fake({ admin_preview_territory_route: { data: { status }, error: null } })
    assert.equal((await territoryRoute(f.client, 'lead')).status, status)
    assert.deepEqual(f.calls, [['admin_preview_territory_route', { p_lead: 'lead' }]])
  }
  const f = fake({ admin_route_lead_by_territory: { data: { status: 'routed', lender_name: 'Lender', postal_code: '01234' }, error: null } })
  assert.equal((await territoryRoute(f.client, 'lead', true)).status, 'routed')
  assert.deepEqual(f.calls, [['admin_route_lead_by_territory', { p_lead: 'lead' }]])
  await assert.rejects(territoryRoute(fake({ admin_preview_territory_route: { data: { status:'unexpected' }, error:null } }).client,'lead'),/Could not check/)
  await assert.rejects(territoryRoute(fake({ admin_preview_territory_route: { data: { status:'ready',lender_name:3 }, error:null } }).client,'lead'),/Could not check/)
})
test('server failures produce safe actionable errors', async () => {
  const denied = { data: null, error: { message: 'secret internal detail' } }
  await assert.rejects(saveRoutingPolicy(fake({admin_save_territory_routing_policy:denied}).client, false, 'render_inquiries'), /^Error: Could not save routing policy\.$/)
  await assert.rejects(grantTerritoryPackage(fake({admin_grant_territory_package:denied}).client, 'p', 'l', '01234', '2026-01-01T00:00:00Z', '2027-01-01T00:00:00Z'), /existing exclusive territory/)
  await assert.rejects(revokeTerritoryPackage(fake({admin_revoke_territory_package:denied}).client, 'p'), /^Error: Could not revoke this package\.$/)
  await assert.rejects(territoryRoute(fake({admin_preview_territory_route:denied}).client, 'lead'), /^Error: Could not check ZIP routing\.$/)
})
