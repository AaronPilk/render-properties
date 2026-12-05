import test from 'node:test'
import assert from 'node:assert/strict'
import { directoryFiltersFromSearch, directorySearch, professionalProfileHref, directoryBackHref, safeBusinessWebsite } from '../src/directory/navigation.ts'
import { directoryGeographicQuery } from '../src/directory/geography.ts'

test('directory filters survive profile navigation and only return to known member routes', () => {
  const filters = directoryFiltersFromSearch('?q=Alex+%26+Partners&city=Charlotte&state=nc&zip=28202&category=home-inspection&page=3')
  const search = directorySearch(filters, 'vendors')
  const profile = professionalProfileHref('member-id', 'vendors', search)
  assert.equal(directoryBackHref(profile.slice(profile.indexOf('?'))), `/app/vendors${search}`)
  assert.equal(filters.state, 'NC')
  assert.equal(filters.page, 3)
  assert.equal(directoryBackHref('?returnTo=https://evil.test/'), '/app/directory')
  assert.equal(directoryBackHref('?returnTo=//evil.test/'), '/app/directory')
  assert.equal(directoryBackHref('?returnTo=%2Fapp%2Fvendors%2F..%2Fadmin'), '/app/directory')
  assert.equal(directoryBackHref('?from=vendors&returnTo=javascript:alert(1)'), '/app/vendors')
})

test('untrusted URL filters cannot change role scope or request invalid page sizes', () => {
  const result = directoryFiltersFromSearch('?page=Infinity&role=admin&state=NCEXTRA&debug=true')
  assert.equal(result.role, '')
  assert.equal(result.page, 1)
  assert.equal(result.state, 'NC')
  assert.equal(directorySearch(result, 'professionals'), '?state=NC&area=state')
  assert.equal(directoryFiltersFromSearch('?page=-10').page, 1)
  assert.equal(directoryFiltersFromSearch('?page=1.5').page, 1)
  assert.equal(directoryFiltersFromSearch('?page=100000000000000000').page, 1)
  assert.equal(directorySearch({ ...result, role: 'lender', vendorCategory: 'example' }, 'vendors'), '?state=NC&area=state&category=example')
})

test('business website links reject executable URLs and embedded credentials', () => {
  for (const input of [null, '', 'javascript:alert(1)', 'data:text/html,hi', 'https://user:pass@example.test', 'https://example.test/a b']) assert.equal(safeBusinessWebsite(input), null)
  assert.equal(safeBusinessWebsite('https://example.test/about?source=render'), 'https://example.test/about?source=render')
})

test('nearby search links preserve the chosen market while its RPC excludes conflicting city and state filters', () => {
  const filters = directoryFiltersFromSearch('?zip=28202&radius=100&city=Charlotte&state=NC')
  assert.equal(filters.radiusMiles, 100)
  assert.equal(filters.postalCode, '28202')
  assert.equal(filters.city, 'Charlotte')
  assert.equal(filters.state, 'NC')
  assert.deepEqual(directoryGeographicQuery(filters), { city: '', state: '', postalCode: '28202', radiusMiles: 100 })
  const search = directorySearch(filters, 'professionals')
  assert.equal(search, '?city=Charlotte&state=NC&zip=28202&radius=100&area=zip')
  const href = professionalProfileHref('member-id', 'professionals', search)
  assert.equal(directoryBackHref(href.slice(href.indexOf('?'))), `/app/directory${search}`)
  assert.equal(directoryFiltersFromSearch('?radius=99999').radiusMiles, 0)
  assert.equal(directoryFiltersFromSearch('?area=state&state=TX&radius=100').radiusMiles, 0)
})
