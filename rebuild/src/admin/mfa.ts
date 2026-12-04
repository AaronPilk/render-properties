import type { SupabaseClient } from '@supabase/supabase-js'

export type MfaFactor = { id: string; label: string }
export type MfaFactors = { verified: MfaFactor[]; pending: MfaFactor[]; otherVerified: boolean }
export type MfaEnrollment = { factorId: string; qrCode: string; secret: string }

/** All values returned here are kept in component memory, never logged or stored. */
export async function listAdminFactors(client: SupabaseClient): Promise<MfaFactors> {
  const result = await client.auth.mfa.listFactors()
  if (result.error || !result.data) throw new Error('Unable to check authenticator setup')
  const totp = result.data.all.filter(factor => factor.factor_type === 'totp')
  const map = (status: 'verified' | 'unverified') => totp.filter(factor => factor.status === status).map((factor, index) => ({ id: factor.id, label: factor.friendly_name || `Authenticator ${index + 1}` }))
  return {
    verified: map('verified'),
    pending: map('unverified'),
    otherVerified: result.data.all.some(factor => factor.status === 'verified' && factor.factor_type !== 'totp'),
  }
}

export async function beginTotpEnrollment(client: SupabaseClient): Promise<MfaEnrollment> {
  const result = await client.auth.mfa.enroll({ factorType: 'totp' })
  if (result.error || !result.data || !result.data.id || !result.data.totp?.secret ||
      !result.data.totp.qr_code.startsWith('data:image/svg+xml;utf-8,')) {
    throw new Error('Unable to begin authenticator setup')
  }
  return { factorId: result.data.id, qrCode: result.data.totp.qr_code, secret: result.data.totp.secret }
}

export async function verifyTotp(client: SupabaseClient, factorId: string, code: string): Promise<void> {
  if (!factorId || !/^\d{6}$/.test(code)) throw new Error('Enter a six-digit code')
  const result = await client.auth.mfa.challengeAndVerify({ factorId, code })
  if (result.error) throw new Error('Unable to verify the code')
}
