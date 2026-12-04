import test from 'node:test'
import assert from 'node:assert/strict'
import { createAuthActions } from '../src/auth/actions.ts'
import { recoveryAfterEvent } from '../src/auth/recovery.ts'
import { initialAuthMode } from '../src/auth/route.ts'

const mockClient = (overrides = {}) => ({ auth: {
  signInWithPassword: async () => ({ data: { session: { user: { id: 'test-user' } } }, error: null }),
  signUp: async () => ({ error: null }),
  resetPasswordForEmail: async () => ({ error: null }),
  updateUser: async () => ({ data: { user: { id: 'test-user' } }, error: null }),
  signOut: async () => ({ error: null }),
  ...overrides,
} })

test('reset callback opens the recovery screen with or without a trailing slash', () => {
  assert.equal(initialAuthMode('/app/auth/reset-password'), 'reset')
  assert.equal(initialAuthMode('/app/auth/reset-password/'), 'reset')
  assert.equal(initialAuthMode('/app/auth/confirm'), 'sign-in')
  assert.equal(initialAuthMode('/app/auth/reset-password/other'), 'sign-in')
})

test('sign-in requires an actual session and masks provider errors', async () => {
  const noSession = createAuthActions(mockClient({ signInWithPassword: async () => ({ data: { session: null }, error: null }) }), 'https://preview.example', false)
  assert.equal((await noSession.signIn(' person@example.com ', 'password')).ok, false)
  const failing = createAuthActions(mockClient({ signInWithPassword: async () => ({ data: { session: null }, error: { message: 'sensitive provider detail' } }) }), 'https://preview.example', false)
  const result = await failing.signIn('person@example.com', 'password')
  assert.equal(result.ok, false)
  assert.doesNotMatch(result.message, /sensitive provider detail|password/)
})

test('sign-up and password reset use explicit same-origin app callback paths', async () => {
  const requests = []
  const client = mockClient({
    signUp: async value => { requests.push(value); return { error: null } },
    resetPasswordForEmail: async (email, options) => { requests.push({ email, ...options }); return { error: null } },
  })
  const actions = createAuthActions(client, 'https://preview.example', false)
  assert.equal((await actions.signUp(' user@example.com ', 'password')).ok, true)
  assert.equal((await actions.requestPasswordReset(' user@example.com ')).ok, true)
  assert.equal(requests[0].email, 'user@example.com')
  assert.equal(requests[0].options.emailRedirectTo, 'https://preview.example/app/auth/confirm')
  assert.deepEqual(requests[1], { email: 'user@example.com', redirectTo: 'https://preview.example/app/auth/reset-password' })
})

test('a saved session or expired link cannot enable password recovery', async () => {
  assert.equal(recoveryAfterEvent('waiting', 'INITIAL_SESSION', true), 'waiting')
  assert.equal(recoveryAfterEvent('waiting', 'PASSWORD_RECOVERY', true), 'ready')
  assert.equal(recoveryAfterEvent('ready', 'SIGNED_OUT', false), 'unavailable')
  assert.equal(recoveryAfterEvent('waiting', 'PASSWORD_RECOVERY', false), 'unavailable')
  let called = false
  const client = mockClient({ updateUser: async () => { called = true; return { data: { user: {} }, error: null } } })
  assert.equal((await createAuthActions(client, 'https://preview.example', false).updatePassword('new-secret')).ok, false)
  assert.equal(called, false)
  assert.equal((await createAuthActions(client, 'https://preview.example', true).updatePassword('new-secret')).ok, true)
  assert.equal(called, true)
})

test('password updates require a returned user and network failures do not expose details', async () => {
  const client = mockClient({ updateUser: async () => ({ data: { user: null }, error: null }) })
  assert.equal((await createAuthActions(client, 'https://preview.example', true).updatePassword('new-secret')).ok, false)
  const failing = mockClient({ resetPasswordForEmail: async () => { throw new Error('private information') } })
  const result = await createAuthActions(failing, 'https://preview.example', false).requestPasswordReset('user@example.com')
  assert.equal(result.ok, false)
  assert.doesNotMatch(result.message, /private information|user@example.com/)
})

test('missing client fails closed and local sign-out does not revoke other sessions', async () => {
  assert.equal((await createAuthActions(null, 'https://preview.example', false).signIn('a@b.com', 'pw')).ok, false)
  let scope
  const client = mockClient({ signOut: async options => { scope = options.scope; return { error: null } } })
  assert.equal((await createAuthActions(client, 'https://preview.example', false).signOut()).ok, true)
  assert.equal(scope, 'local')
})
