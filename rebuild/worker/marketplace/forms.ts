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
 */
export function planFormInquiry(input: AllocationInput, communication: {
  timeZone: string; opensAt?: string; closesAt?: string
}): FormInquiryPlan {
  const allocation = decideMarketplaceAllocation(input)
  const hours = getCommunicationHours({ nowMs: input.nowMs, ...communication })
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
