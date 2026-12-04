import type { SupabaseClient } from '@supabase/supabase-js'

export type StripeLinkInput = { userId: string; customerId: string; subscriptionId: string; livemode: boolean }
export function validStripeLink(input: StripeLinkInput): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.userId) && /^cus_[A-Za-z0-9]{1,240}$/.test(input.customerId) && /^sub_[A-Za-z0-9]{1,240}$/.test(input.subscriptionId) && typeof input.livemode === 'boolean'
}
export async function linkStripeSubscription(client: SupabaseClient, input: StripeLinkInput): Promise<void> {
  if (!validStripeLink(input)) throw new Error('Invalid billing link.')
  const { data, error } = await client.rpc('admin_link_stripe_subscription', { p_user: input.userId, p_customer: input.customerId, p_subscription: input.subscriptionId, p_livemode: input.livemode })
  if (error || typeof data !== 'string' || !data) throw new Error('Unable to link billing record.')
}
