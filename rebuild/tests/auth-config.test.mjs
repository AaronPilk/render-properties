import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveAuthConfig } from '../src/auth/config.ts'

const preview = { hostname: 'preview.example.test', url: 'https://dev.example.test', publishableKey: 'sb_publishable_test' }
const empty = { url: '', publishableKey: '' }

test('public preview settings apply only to the exact development hostname', () => {
  assert.deepEqual(resolveAuthConfig('preview.example.test', empty, preview), { url: preview.url, publishableKey: preview.publishableKey })
  assert.deepEqual(resolveAuthConfig('preview.example.test.attacker.test', empty, preview), empty)
  assert.deepEqual(resolveAuthConfig('www.render.properties', empty, preview), empty)
})

test('explicit settings are used together, even when one is missing', () => {
  assert.deepEqual(resolveAuthConfig(preview.hostname, { url: ' https://other.example.test ', publishableKey: '' }, preview), { url: 'https://other.example.test', publishableKey: '' })
  assert.deepEqual(resolveAuthConfig(preview.hostname, { url: 'https://other.example.test', publishableKey: 'sb_publishable_other' }, preview), { url: 'https://other.example.test', publishableKey: 'sb_publishable_other' })
})
