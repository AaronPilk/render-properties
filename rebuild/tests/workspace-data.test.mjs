import test from 'node:test'
import assert from 'node:assert/strict'
import { saveProfile } from '../src/workspace/data.ts'

function mockClient({ denied = false } = {}) {
  const calls = []
  const chain = {
    update(values) { calls.push(['update', values]); return chain },
    insert(values) { calls.push(['insert', values]); return chain },
    eq(field, value) { calls.push(['eq', field, value]); return chain },
    select(value) { calls.push(['select', value]); return chain },
    async maybeSingle() { return denied ? { error: null, data: null } : { error: null, data: { user_id: 'user-a' } } },
  }
  return { client: { from(name) { calls.push(['from', name]); return chain } }, calls }
}
const fields = { display_name: '  Alex  ', first_name: 'Alex', last_name: '', bio: ' hello ' }
test('profile creation associates only the current user and safe fields', async () => {
  const { client, calls } = mockClient()
  await saveProfile(client, 'user-a', false, fields)
  assert.deepEqual(calls[1], ['insert', { user_id: 'user-a', display_name: 'Alex', first_name: 'Alex', last_name: null, bio: 'hello' }])
})
test('profile update restricts the target and cannot change ownership', async () => {
  const { client, calls } = mockClient()
  await saveProfile(client, 'user-a', true, fields)
  assert.equal(Object.hasOwn(calls[1][1], 'user_id'), false)
  assert.deepEqual(calls[2], ['eq', 'user_id', 'user-a'])
})
test('an update returning no permitted row reports failure', async () => {
  const { client } = mockClient({ denied: true })
  await assert.rejects(saveProfile(client, 'user-a', true, fields))
})
