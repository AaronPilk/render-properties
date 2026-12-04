import { useContext } from 'react'
import { AuthContext } from './auth-context'

// A session controls presentation, not access to protected data.
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
