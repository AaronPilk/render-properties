import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// These values are embedded into the public browser bundle at build time.
// Authorization must be enforced by database policies and server-side checks.
const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

function isSafeUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return (
      !parsed.username && !parsed.password &&
      (parsed.protocol === 'https:' ||
        (parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)))
    )
  } catch {
    return false
  }
}

// A secret key must never be sent to a browser, even in a development build.
export const supabase: SupabaseClient | null =
  url && publishableKey?.startsWith('sb_publishable_') && isSafeUrl(url)
    ? createClient(url, publishableKey)
    : null
