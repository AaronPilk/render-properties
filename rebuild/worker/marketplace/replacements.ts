export const REPLACEMENT_REQUEST_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
export const REPLACEMENT_REVIEW_TARGET_BUSINESS_DAYS = 2
export type ReplacementReason = 'fraud' | 'invalid_contact' | 'spam' | 'incorrect_duplicate'
const acceptedReasons: readonly string[] = ['fraud', 'invalid_contact', 'spam', 'incorrect_duplicate']

/** Evidence refs must be resolved/authorized by the server, never blindly trusted. */
export interface ReplacementRequestInput {
  debitId: string
  ownerId: string
  requesterId: string
  billedAtMs: number
  requestedAtMs: number
  reason: string
  evidenceRefs: readonly string[]
  existingRequestId: string | null
}

/**
 * Submission screening only. Every accepted request still requires admin review;
 * Richard retains appeal/transfer authority. No automatic credit/refund is issued.
 * Conservative deadline interpretation: seven elapsed days from the debit,
 * including the exact deadline. Late claims require an explicit exception review.
 * Confirm this deadline anchor and business-day calendar before activation.
 */
export function screenReplacementRequest(input: ReplacementRequestInput) {
  const result = (status: 'admin_review' | 'exception_review' | 'rejected' | 'existing_request', reason: string) => ({
    status, reason, automaticCredit: false as const, creditDelta: 0 as const,
    existingRequestId: status === 'existing_request' ? input.existingRequestId : null,
  })
  const identifier = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value === value.trim()
  const instant = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
  if (!input || !identifier(input.debitId) || !identifier(input.ownerId) || !identifier(input.requesterId)
    || !instant(input.billedAtMs) || !instant(input.requestedAtMs) || input.requestedAtMs < input.billedAtMs
    || (input.existingRequestId !== null && !identifier(input.existingRequestId))) return result('rejected', 'invalid_request')
  if (input.ownerId !== input.requesterId) return result('rejected', 'not_owner')
  if (input.existingRequestId !== null) return result('existing_request', 'request_already_exists')
  if (!acceptedReasons.includes(input.reason)) return result('rejected', 'reason_not_eligible')
  if (!Array.isArray(input.evidenceRefs) || !input.evidenceRefs.length || !input.evidenceRefs.every(identifier)) return result('rejected', 'evidence_required')
  if (input.requestedAtMs - input.billedAtMs > REPLACEMENT_REQUEST_WINDOW_MS) return result('exception_review', 'outside_request_window')
  return result('admin_review', 'evidence_requires_review')
}
