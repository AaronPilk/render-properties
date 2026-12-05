import test from 'node:test'
import assert from 'node:assert/strict'
import { approximateCoordinates, deviceLocation, directoryGeographicQuery, filtersForLocation, findDirectoryLocations, locationFromFilters, nearestDirectoryLocation, rememberLocationOffer, shouldOfferLocation } from '../src/directory/geography.ts'
import { directoryBackHref, directoryFiltersFromSearch, directorySearch, emptyDirectoryFilters, professionalProfileHref } from '../src/directory/navigation.ts'

const stPete = { kind: 'city', label: 'Saint Petersburg, FL', city: 'Saint Petersburg', state: 'FL', postalCode: '33701' }
const texas = { kind: 'state', label: 'Texas', city: null, state: 'TX', postalCode: null }

test('location typeahead is bounded, validates response shape and excludes raw coordinates', async () => {
  const calls = []
  const client = { rpc: async (...args) => { calls.push(args); return { data: [{ ...stPete, latitude: 27.771234, longitude: -82.641234 }], error: null } } }
  assert.deepEqual(await findDirectoryLocations(client, ' F '), [])
  assert.equal(calls.length, 0)
  assert.deepEqual(await findDirectoryLocations(client, '  St. Petersburg  '), [stPete])
  assert.deepEqual(calls, [['directory_location_suggestions', { p_query: 'St. Petersburg', p_limit: 8 }]])
  await assert.rejects(() => findDirectoryLocations(client, 'a'.repeat(101)), /city, state or five-digit ZIP/)
  await assert.rejects(() => findDirectoryLocations(client, 'T\u0000X'), /city, state or five-digit ZIP/)
  assert.equal(calls.length, 1)
  await assert.rejects(() => findDirectoryLocations({ rpc: async () => ({ data: Array(9).fill(stPete), error: null }) }, 'FL'), /Locations couldn’t load/)
  await assert.rejects(() => findDirectoryLocations({ rpc: async () => ({ data: [{ ...stPete, postalCode: 'bad' }], error: null }) }, 'FL'), /load that location/)
  await assert.rejects(() => findDirectoryLocations({ rpc: async () => ({ data: null, error: { code: '42501' } }) }, 'FL'), /Locations couldn’t load/)
})

test('nearest-location lookup sends only coarse coordinates and returns an actionable unsupported-area error', async () => {
  const calls = []
  const zip = { ...stPete, kind: 'zip', label: 'Saint Petersburg, FL 33701' }
  const client = { rpc: async (...args) => { calls.push(args); return { data: zip, error: null } } }
  assert.deepEqual(await nearestDirectoryLocation(client, 27.771234, -82.641234), zip)
  assert.deepEqual(calls, [['directory_nearest_postal', { p_latitude: 27.77, p_longitude: -82.64 }]])
  for (const [lat, lon] of [[NaN, 0], [Infinity, 0], [91, 0], [0, -181]]) assert.throws(() => approximateCoordinates(lat, lon), /Choose a city or ZIP/)
  await assert.rejects(() => nearestDirectoryLocation({ rpc: async () => ({ data: null, error: null }) }, 0, 0), /outside our supported search areas/)
})

test('browser location is requested once when invoked and supports manual recovery for every failure', async () => {
  let requests = 0
  const mock = { getCurrentPosition(success, _failure, options) {
    requests += 1
    assert.deepEqual(options, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 })
    success({ coords: { latitude: 27.771234, longitude: -82.641234 } })
  } }
  assert.equal(requests, 0)
  assert.deepEqual(await deviceLocation(mock), { latitude: 27.77, longitude: -82.64 })
  assert.equal(requests, 1)
  await assert.rejects(() => deviceLocation(undefined), /Location isn’t available.*Choose a city/)
  for (const [code, message] of [[1, /Location access is off.*Choose a city/], [2, /couldn’t be found.*Choose a city/], [3, /took too long.*choose a city/]]) {
    await assert.rejects(() => deviceLocation({ getCurrentPosition(_success, failure) { failure({ code }) } }), message)
  }
})

test('welcome prompt is a pure initial check, offered once per account session and skipped for deep links', () => {
  const saved = new Map()
  const storage = { getItem: key => saved.get(key) || null, setItem: (key, value) => saved.set(key, value) }
  assert.equal(shouldOfferLocation('geography-prompt-a', '', storage), true)
  assert.equal(shouldOfferLocation('geography-prompt-a', '', storage), true)
  assert.equal(saved.size, 0)
  rememberLocationOffer('geography-prompt-a', storage)
  assert.equal(shouldOfferLocation('geography-prompt-a', '', storage), false)
  assert.deepEqual([...saved.values()], ['1'])
  assert.equal(shouldOfferLocation('geography-prompt-b', '?state=TX', storage), false)
  assert.equal(shouldOfferLocation('geography-prompt-c', '?returning=1', storage), false)
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(shouldOfferLocation('geography-prompt-d', '', blocked), true)
  rememberLocationOffer('geography-prompt-d', blocked)
  assert.equal(shouldOfferLocation('geography-prompt-d', '', blocked), false)
})

test('city, statewide, exact ZIP and radius choices produce separate scopes while preserving role and name', () => {
  const initial = { ...emptyDirectoryFilters, role: 'lender', query: 'Alex', page: 4 }
  const nearby = filtersForLocation(initial, stPete)
  assert.equal(nearby.page, 1)
  assert.equal(nearby.radiusMiles, 25)
  assert.equal(nearby.role, 'lender')
  assert.equal(nearby.query, 'Alex')
  assert.deepEqual(directoryGeographicQuery(nearby), { city: '', state: '', postalCode: '33701', radiusMiles: 25 })
  assert.deepEqual(directoryGeographicQuery({ ...nearby, radiusMiles: 0 }), { city: 'Saint Petersburg', state: 'FL', postalCode: '' })
  const statewide = filtersForLocation(nearby, texas)
  assert.equal(statewide.radiusMiles, 0)
  assert.deepEqual(directoryGeographicQuery(statewide), { city: '', state: 'TX', postalCode: '' })
  const exactZip = { ...nearby, locationKind: 'zip', radiusMiles: 0 }
  assert.deepEqual(directoryGeographicQuery(exactZip), { city: '', state: '', postalCode: '33701' })
})

test('market labels and search scope survive detail and browser-back links without coordinates', () => {
  const filters = filtersForLocation({ ...emptyDirectoryFilters, role: 'realtor' }, stPete)
  const search = directorySearch(filters, 'professionals')
  const parsed = directoryFiltersFromSearch(search)
  assert.deepEqual(locationFromFilters(parsed), stPete)
  assert.deepEqual(directoryGeographicQuery(parsed), directoryGeographicQuery(filters))
  assert.doesNotMatch(search, /latitude|longitude|27\.77|-82\.64/)
  const detail = professionalProfileHref('test-professional', 'professionals', search)
  assert.equal(directoryBackHref(detail.slice(detail.indexOf('?'))), `/app/directory${search}`)
})
