export function initialAuthMode(pathname: string): 'reset' | 'sign-in' {
  const path = pathname.replace(/\/$/, '')
  return path === '/app/auth/reset-password' ? 'reset' : 'sign-in'
}
