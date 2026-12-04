import test from 'node:test'
import assert from 'node:assert/strict'
import { loadMessageConnections, loadMessages, sendMessage } from '../src/messages/data.ts'

function makeClient({ rpcData = [], rows = [], fail = false } = {}) {
  const calls = []
  const chain = {
    select(value) { calls.push(['select', value]); return chain },
    eq(field, value) { calls.push(['eq', field, value]); return chain },
    order(field, options) { calls.push(['order', field, options]); return chain },
    async limit(value) { calls.push(['limit', value]); return { data: rows, error: fail ? {} : null } },
    insert(value) { calls.push(['insert', value]); return chain },
    async single() { return { data: fail ? null : { id: 'new' }, error: fail ? {} : null } },
  }
  return { calls, client: { from(name) { calls.push(['from', name]); return chain }, async rpc(name) { calls.push(['rpc', name]); return { data: rpcData, error: fail ? {} : null } } } }
}
test('inbox includes only accepted connections', async () => {
  const { client } = makeClient({ rpcData: [{ id: 'yes', counterpart_name: 'A', status: 'accepted' }, { id: 'no', counterpart_name: 'B', status: 'pending' }] })
  assert.deepEqual(await loadMessageConnections(client), [{ id: 'yes', counterpart_name: 'A' }])
})
test('thread fetch is scoped to match and presents latest records in order', async () => {
  const { client, calls } = makeClient({ rows: [{ id: 'new' }, { id: 'old' }] })
  assert.deepEqual(await loadMessages(client, 'match-a'), [{ id: 'old' }, { id: 'new' }])
  assert.ok(calls.some(call => call[0] === 'eq' && call[1] === 'match_id' && call[2] === 'match-a'))
  assert.ok(calls.some(call => call[0] === 'limit' && call[1] === 100))
})
test('sender identity and timestamp are never supplied by the client', async () => {
  const { client, calls } = makeClient()
  await sendMessage(client, 'match-a', ' hello ')
  assert.deepEqual(calls.find(call => call[0] === 'insert'), ['insert', { match_id: 'match-a', content: 'hello' }])
})
test('empty and overlong content never reach database', async () => {
  const { client, calls } = makeClient()
  await assert.rejects(sendMessage(client, 'match-a', ' \n '))
  await assert.rejects(sendMessage(client, 'match-a', 'x'.repeat(4001)))
  assert.equal(calls.length, 0)
})
test('unconfirmed sends and failed reads fail without retrying', async () => {
  const { client, calls } = makeClient({ fail: true })
  await assert.rejects(sendMessage(client, 'match-a', 'hello'))
  assert.equal(calls.filter(call => call[0] === 'insert').length, 1)
  await assert.rejects(loadMessages(client, 'match-a'))
  await assert.rejects(loadMessageConnections(client))
})
