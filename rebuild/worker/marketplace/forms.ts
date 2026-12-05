import { getCommunicationHours } from './hours.ts'
import { decideMarketplaceAllocation } from './policy.ts'
import type { AllocationInput, MarketplaceDecision } from './policy.ts'

export interface FormInquiryPlan {
  allocation: MarketplaceDecision
  notification: {
    status: 'ready_intent' | 'queued_intent' | 'held'
    recipientId: string | null
    availableAtMs: number | null
  }
}

/**
 * Forms are planned immediately, including overnight. The debit and ownership
 * intent must commit atomically with the notification outbox in the real adapter.
 * Nothing is persisted or sent here. Re-check hours, consent and permissions
 * before dispatch; neither a ready intent nor a past availableAt authorizes SMS.
 * Form notifications have a 9 AM local minimum, even if other communications
 * open earlier. A later configured opening still applies. An empty intersection
 * with configured hours holds the notification for configuration review.
 */
export function planFormInquiry(input: AllocationInput, communication: {
  timeZone: string; opensAt?: string; closesAt?: string
}): FormInquiryPlan {
  const allocation = decideMarketplaceAllocation(input)
  // Validate the original settings before clamping so malformed inputs cannot
  // become valid accidentally. The generic call/text hours remain unchanged.
  const configuredHours = getCommunicationHours({ nowMs: input.nowMs, ...communication })
  const hours = configuredHours.valid && (communication.opensAt ?? '09:00') < '09:00'
    ? getCommunicationHours({ nowMs: input.nowMs, ...communication, opensAt: '09:00' })
    : configuredHours
  if (allocation.delivery !== 'allowed' || !allocation.ownerId || !hours.valid) {
    return { allocation, notification: { status: 'held', recipientId: null, availableAtMs: null } }
  }
  return {
    allocation,
    notification: {
      status: hours.isOpen ? 'ready_intent' : 'queued_intent',
      recipientId: allocation.ownerId,
      availableAtMs: hours.isOpen ? input.nowMs : hours.nextOpensAtMs,
    },
  }
}
