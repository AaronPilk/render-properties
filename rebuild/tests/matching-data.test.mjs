import test from 'node:test'
import assert from 'node:assert/strict'
import { loadMatching, requestMatch, respondToMatch, setDiscoverable } from '../src/matching/data.ts'

function fixture({ denied = false, updateResults = [{ data: { user_id: 'user-a' }, error: null }], insertResults = [{ data: { user_id: 'user-a' }, error: null }] } = {}) {
  const calls = []
  const client = {
    from(table) {
      calls.push(['from', table])
      return {
        select(columns) { calls.push(['select', columns]); return { eq(column, value) { calls.push(['eq', column, value]); return { maybeSingle: async () => ({ data: { discoverable: false }, error: null }) } } } },
        update(value) { calls.push(['update', value]); return { eq(column, id) { calls.push(['eq', column, id]); return { select(columns) { calls.push(['select', columns]); return { maybeSingle: async () => denied ? { data: null, error: { code: '42501' } } : updateResults.shift() } } } } } },
        insert(value) { calls.push(['insert', value]); return { select(columns) { calls.push(['select', columns]); return { maybeSingle: async () => insertResults.shift() } } } },
      }
    },
    async rpc(name, args) { calls.push(['rpc', name, args]); return { data: name === 'request_match' ? 'match-id' : [], error: denied ? new Error('denied') : null } },
  }
  return { client, calls }
}
test('directory and connection reads use server-scoped endpoints', async () => {
  const { client, calls } = fixture()
  const data = await loadMatching(client, 'user-a')
  assert.equal(data.discoverable, false)
  assert.deepEqual(calls.filter(call => call[0] === 'rpc').map(call => call[1]), ['match_candidates', 'my_match_connections'])
  assert.deepEqual(calls.find(call => call[0] === 'eq'), ['eq', 'user_id', 'user-a'])
})
test('request and response never supply requester or recipient identity', async () => {
  const { client, calls } = fixture()
  await requestMatch(client, 'candidate-b')
  await respondToMatch(client, 'match-id', 'accepted')
  assert.deepEqual(calls, [['rpc', 'request_match', { target: 'candidate-b' }], ['rpc', 'respond_to_match', { match_id: 'match-id', decision: 'accepted' }]])
})
test('updating a directory preference changes only the visibility column', async () => {
  const { client, calls } = fixture()
  await setDiscoverable(client, 'user-a', true)
  assert.deepEqual(calls, [['from', 'matching_preferences'], ['update', { discoverable: true }], ['eq', 'user_id', 'user-a'], ['select', 'user_id']])
})
test('a missing preference is inserted for the signed-in user', async () => {
  const { client, calls } = fixture({ updateResults: [{ data: null, error: null }] })
  await setDiscoverable(client, 'user-a', true)
  assert.deepEqual(calls.find(call => call[0] === 'insert'), ['insert', { user_id: 'user-a', discoverable: true }])
  assert.deepEqual(calls.find(call => call[0] === 'update'), ['update', { discoverable: true }])
})
test('a concurrent preference insert retries the scoped update once', async () => {
  const { client, calls } = fixture({ updateResults: [{ data: null, error: null }, { data: { user_id: 'user-a' }, error: null }], insertResults: [{ data: null, error: { code: '23505' } }] })
  await setDiscoverable(client, 'user-a', true)
  assert.equal(calls.filter(call => call[0] === 'update').length, 2)
  assert.deepEqual(calls.filter(call => call[0] === 'eq'), [['eq', 'user_id', 'user-a'], ['eq', 'user_id', 'user-a']])
})
test('denied actions and invisible updates fail closed', async () => {
  const denied = fixture({ denied: true }).client
  await assert.rejects(requestMatch(denied, 'candidate-b'))
  await assert.rejects(respondToMatch(denied, 'match-id', 'accepted'))
  await assert.rejects(setDiscoverable(denied, 'user-a', true))
  await assert.rejects(loadMatching(denied, 'user-a'))
  const hidden = fixture({ updateResults: [{ data: null, error: null }], insertResults: [{ data: null, error: { code: '42501' } }] }).client
  await assert.rejects(setDiscoverable(hidden, 'user-a', true))
})

test('cancel and disconnect use server-scoped lifecycle actions', async () => {
  const { endConnection } = await import('../src/matching/data.ts')
  const {client,calls} = fixture()
  await endConnection(client, 'match-id', 'cancel')
  await endConnection(client, 'match-id', 'disconnect')
  assert.deepEqual(calls, [
    ['rpc', 'end_connection', { match_id:'match-id', action:'cancel' }],
    ['rpc', 'end_connection', { match_id:'match-id', action:'disconnect' }],
  ])
  await assert.rejects(endConnection(client, '', 'cancel'))
  await assert.rejects(endConnection(fixture({denied:true}).client, 'match-id', 'disconnect'))
})
