export type RecoveryState = 'waiting' | 'ready' | 'unavailable'

// Only the SDK's explicit recovery event establishes the recovery UI state.
// A saved session alone does not prove that a reset link was valid.
export function recoveryAfterEvent(previous: RecoveryState, event: string, hasSession: boolean): RecoveryState {
  if (event === 'PASSWORD_RECOVERY') return hasSession ? 'ready' : 'unavailable'
  if (event === 'SIGNED_OUT' || !hasSession) return 'unavailable'
  if (event === 'SIGNED_IN') return 'waiting'
  return previous
}
