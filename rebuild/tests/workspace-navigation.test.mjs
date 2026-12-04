import test from 'node:test'
import assert from 'node:assert/strict'
import { pathForSection, sectionForPath, workspaceSections } from '../src/workspace/navigation.ts'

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
