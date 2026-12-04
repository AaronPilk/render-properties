import test from 'node:test'
import assert from 'node:assert/strict'
import { changePassword, signOutOtherSessions } from '../src/account-security/data.ts'

function clients({ wrongPassword = false, differentUser = false, updateError = false } = {}) {
  const calls = []
  const client = { auth: {
    async getUser() { calls.push(['getUser']); return { data: { user: { id: 'one', email: 'fixture@example.com' } }, error: null } },
    async updateUser(v) { calls.push(['update', v]); return { error: updateError ? {} : null } },
  } }
  const verifier = { auth: {
    async signInWithPassword(v) { calls.push(['verify', v]); return { data: { user: { id: differentUser ? 'two' : 'one' } }, error: wrongPassword ? {} : null } },
    async signOut(v) { calls.push(['temporary-signout', v]); return { error: null } },
  } }
  return { calls, client, verifier }
}
test('verifies current password in separate client before updating', async () => {
  const { client, verifier, calls } = clients()
  await assert.rejects(changePassword(client, verifier, '', 'a-long-new-password'))
  await assert.rejects(changePassword(client, verifier, 'old-password', 'short'))
  assert.equal(calls.length, 0)
  await changePassword(client, verifier, 'old-password', 'a-long-new-password')
  assert.deepEqual(calls, [
    ['getUser'], ['verify', { email: 'fixture@example.com', password: 'old-password' }],
    ['temporary-signout', { scope: 'local' }], ['update', { current_password: 'old-password', password: 'a-long-new-password' }],
  ])
})
test('wrong password and different identity cannot update account', async () => {
  for (const condition of [{wrongPassword:true}, {differentUser:true}]) {
    const {client, verifier, calls} = clients(condition)
    await assert.rejects(changePassword(client, verifier, 'old-password', 'a-long-new-password'))
    assert.equal(calls.some(([operation]) => operation === 'update'), false)
  }
})
test('sign-out of other devices uses others scope and errors are not reported as success', async () => {
  const calls = []
  const client = { auth: { async signOut(options) { calls.push(options); return { error: null } } } }
  await signOutOtherSessions(client)
  assert.deepEqual(calls, [{ scope: 'others' }])
  await assert.rejects(signOutOtherSessions({ auth: { async signOut() { return { error: {} } } } }))
  const failed = clients({updateError:true})
  await assert.rejects(changePassword(failed.client, failed.verifier, 'old-password', 'a-long-new-password'))
})
