import test from 'node:test'
import assert from 'node:assert/strict'
import { directoryReturnPath, pathForSection, professionalIdForPath, sectionForPath, workspaceSections } from '../src/workspace/navigation.ts'

test('member destinations survive reload and match their browser paths', () => {
  for (const section of workspaceSections) {
    const path = pathForSection(section)
    assert.equal(sectionForPath(path), section)
    assert.equal(sectionForPath(`${path.replace(/\/$/, '')}/`), section)
  }
})

test('unknown locations do not impersonate a known member destination', () => {
  assert.equal(sectionForPath('/app/unknown'), 'Overview')
  assert.equal(sectionForPath('/app/profile/unexpected'), 'Overview')
})

test('professional detail routes preserve identity across refresh', () => {
  const id = 'cc000000-0000-4000-8000-000000000001'
  assert.equal(professionalIdForPath(`/app/professionals/${id}`), id)
  assert.equal(sectionForPath(`/app/professionals/${id}/`), 'Find professionals')
  assert.equal(sectionForPath(`/app/professionals/${id}/`, '?from=vendors'), 'Vendors')
  assert.equal(professionalIdForPath('/app/professionals/not-an-id'), null)
  assert.equal(professionalIdForPath(`/app/professionals/${id}/edit`), null)
})

test('directory return destinations retain filters without open redirects', () => {
  const path = '/app/vendors?category=home-inspector&city=Charlotte&page=2'
  assert.equal(directoryReturnPath(`?returnTo=${encodeURIComponent(path)}`), path)
  assert.equal(directoryReturnPath('?from=vendors'), '/app/vendors')
  for (const destination of ['https://outside.example', '//outside.example', '/app/vendors/../admin', '/app/vendorsevil', '/app/vendors\\outside', '/app/directory\n']) {
    assert.equal(directoryReturnPath(`?returnTo=${encodeURIComponent(destination)}`), '/app/directory')
  }
})
