import test from 'node:test'
import assert from 'node:assert/strict'
import { checkAssurance, decideAssurance } from '../src/auth/assurance.ts'

test('allows normal sessions and fully verified sessions', () => {
  assert.equal(decideAssurance('aal1', 'aal1'), 'allow')
  assert.equal(decideAssurance('aal2', 'aal2'), 'allow')
})
test('requires a challenge for sessions with a verified MFA factor', () => {
  assert.equal(decideAssurance('aal1', 'aal2'), 'challenge')
})
test('unexpected or missing assurance data fails closed', () => {
  for (const [current, next] of [[null, null], ['aal2', 'aal1'], ['aal1', null], ['unexpected', 'aal1']]) {
    assert.equal(decideAssurance(current, next), 'error')
  }
})
test('checks current factors through Auth with the session token', async () => {
  const calls=[]
  const client={auth:{mfa:{async getAuthenticatorAssuranceLevel(token){calls.push(token);return {data:{currentLevel:'aal1',nextLevel:'aal2'},error:null}}}}}
  assert.equal(await checkAssurance(client,'synthetic-token'), 'challenge')
  assert.deepEqual(calls,['synthetic-token'])
  assert.equal(await checkAssurance(client,''), 'error')
  assert.deepEqual(calls,['synthetic-token'])
})
test('Auth lookup failures fail closed', async () => {
  const client={auth:{mfa:{async getAuthenticatorAssuranceLevel(){throw new Error('offline')}}}}
  assert.equal(await checkAssurance(client,'synthetic-token'),'error')
})
