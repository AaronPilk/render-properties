import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { findDirectoryLocations, nearestDirectoryLocation } from '../src/directory/geography.ts'

// Read-only geography checks against the new development project. Authentication
// uses the existing synthetic realtor; no profile, customer or provider writes.
const report = { checkedAt: new Date().toISOString(), project: 'xdunqjoddcoygamyuhbt', readOnly: true, checks: [] }
let client
let step = 'fixture and environment guards'
function passed(name) { report.checks.push({ name, result: 'passed' }); console.log(`PASS ${name}`) }
function noCoordinates(location) {
  assert.deepEqual(Object.keys(location).sort(), ['city', 'kind', 'label', 'postalCode', 'state'])
}
try {
  const fixture = JSON.parse(readFileSync('../docs/private/development-test-accounts.json', 'utf8'))
  const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split('\n').filter(line => line.includes('=')).map(line => {
    const separator = line.indexOf('=')
    return [line.slice(0, separator), line.slice(separator + 1).replace(/^"|"$/g, '')]
  }))
  assert.equal(fixture.project, report.project)
  assert.equal(env.VITE_SUPABASE_URL, `https://${report.project}.supabase.co`)
  const user = fixture.users.find(item => item.role === 'realtor')
  assert.ok(user && /^render-e2e-[a-f0-9]+-realtor@example\.com$/.test(user.email))
  assert.ok(typeof user.password === 'string' && user.password.length > 0)
  client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  step = 'synthetic realtor sign-in'
  const login = await client.auth.signInWithPassword({ email: user.email, password: user.password })
  assert.equal(login.error, null)
  assert.equal(login.data.user?.id, user.id)

  step = 'St. Petersburg and full-state-name aliases'
  const aliases = await Promise.all(['St. Petersburg, FL', 'Saint Petersburg Florida'].map(query => findDirectoryLocations(client, query)))
  const cities = aliases.map(options => options.find(item => item.kind === 'city' && item.state === 'FL' && /petersburg/i.test(item.city)))
  assert.ok(cities.every(Boolean))
  assert.equal(cities[0].postalCode, cities[1].postalCode)
  aliases.flat().forEach(noCoordinates)
  passed(step)

  step = 'Texas name and TX abbreviation offer statewide scope'
  for (const query of ['Texas', 'TX']) {
    const options = await findDirectoryLocations(client, query)
    assert.ok(options.length >= 1 && options.length <= 8)
    const state = options.find(item => item.kind === 'state' && item.state === 'TX')
    assert.ok(state)
    assert.equal(state.city, null)
    assert.equal(state.postalCode, null)
    noCoordinates(state)
  }
  passed(step)

  step = 'ZIP suggestions and bounded response'
  const postal = await findDirectoryLocations(client, '33701')
  assert.ok(postal.some(item => item.kind === 'zip' && item.postalCode === '33701' && item.state === 'FL'))
  postal.forEach(noCoordinates)
  assert.ok((await findDirectoryLocations(client, 'Sa')).length <= 8)
  const invalidLimit = await client.rpc('directory_location_suggestions', { p_query: 'Sa', p_limit: 9 })
  assert.equal(invalidLimit.error?.code, '22023')
  passed(step)

  step = 'nearest ZIP uses coarse coordinates and returns only a named search area'
  const lookupClient = { rpc(name, params) {
    assert.equal(name, 'directory_nearest_postal')
    assert.deepEqual(params, { p_latitude: 27.77, p_longitude: -82.64 })
    return client.rpc(name, params)
  } }
  const nearby = await nearestDirectoryLocation(lookupClient, 27.771234, -82.641234)
  assert.equal(nearby.kind, 'zip')
  assert.equal(nearby.state, 'FL')
  assert.match(nearby.city, /petersburg/i)
  assert.match(nearby.postalCode, /^\d{5}$/)
  noCoordinates(nearby)
  passed(step)

  step = 'unsupported location and invalid coordinates have safe recovery'
  await assert.rejects(() => nearestDirectoryLocation(client, 0, 0), /outside our supported search areas/)
  const invalidCoordinates = await client.rpc('directory_nearest_postal', { p_latitude: 91, p_longitude: 0 })
  assert.equal(invalidCoordinates.error?.code, '22023')
  passed(step)

  step = 'anonymous geography access denied'
  const anonymous = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  for (const [name, params] of [
    ['directory_location_suggestions', { p_query: 'Texas', p_limit: 8 }],
    ['directory_nearest_postal', { p_latitude: 27.77, p_longitude: -82.64 }],
  ]) {
    const result = await anonymous.rpc(name, params)
    assert.ok(result.error)
    assert.equal(result.data, null)
  }
  passed(step)
} catch {
  report.checks.push({ name: step, result: 'failed' })
  console.error(`FAIL ${step}; credentials and raw responses omitted`)
  process.exitCode = 1
} finally {
  if (client) {
    try {
      const cleanup = await client.auth.signOut({ scope: 'local' })
      if (cleanup.error) { report.checks.push({ name: 'synthetic session cleanup', result: 'failed' }); process.exitCode = 1 }
    } catch { report.checks.push({ name: 'synthetic session cleanup', result: 'failed' }); process.exitCode = 1 }
  }
  report.passed = report.checks.length > 0 && report.checks.every(check => check.result === 'passed')
  // This ignored report contains only check names and status, never credentials,
  // member IDs, raw API payloads or device coordinates.
  writeFileSync('../docs/private/geography-smoke-results.json', `${JSON.stringify(report, null, 2)}\n`, { mode: 0o600 })
  console.log(`Geography checks: ${report.checks.filter(check => check.result === 'passed').length} passed; ${report.checks.filter(check => check.result === 'failed').length} failed. Sanitized report saved.`)
}
