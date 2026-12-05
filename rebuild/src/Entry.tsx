import { lazy, Suspense, useEffect } from 'react'
import App from './App'
import { AuthScreen } from './auth/AuthScreen'
import { useAuth } from './auth/useAuth'
import { MemberMfaGate } from './auth/MemberMfaGate'
import { rememberInvite, pendingInvitePath } from './contacts/invite-route'

const Workspace = lazy(() => import('./workspace/Workspace').then(module => ({ default: module.Workspace })))
const AdminWorkspace = lazy(() => import('./admin/AdminWorkspace').then(module => ({ default: module.AdminWorkspace })))

export function Entry() {
  const auth = useAuth()
  const path = window.location.pathname.replace(/\/$/, '')
  useEffect(() => {
    if (path === '/app/invite') {
      try { rememberInvite(window.sessionStorage, window.location.hash) } catch { /* The original link remains usable without storage. */ }
    }
  }, [path])
  const continueToWorkspace = () => {
    let destination = '/app/'
    try { destination = pendingInvitePath(window.sessionStorage) || destination } catch { /* Storage can be disabled. */ }
    window.location.assign(destination)
  }
  const authRoute = path === '/app/sign-in' || path === '/app/auth' || path.startsWith('/app/auth/')
  if (authRoute) return <AuthScreen onContinue={continueToWorkspace} onBack={() => window.location.assign('/')} />
  // Reset all workspace state when the authenticated identity changes. This
  // prevents the previous user's records from flashing during the new load.
  if (auth.status === 'signed-in') return <MemberMfaGate key={auth.session.user.id}><Suspense fallback={<main className="workspace-loading" role="status">Loading your workspace…</main>}>
    {path === '/app/admin' ? <AdminWorkspace key={auth.session.user.id} /> : <Workspace key={auth.session.user.id} />}
  </Suspense></MemberMfaGate>
  if (auth.status === 'loading') return <main className="workspace-loading" role="status">Checking your session…</main>
  if (auth.status === 'signed-out') return <AuthScreen onContinue={continueToWorkspace} onBack={() => window.location.assign('/')} />
  return <App /> // Explicitly labelled design preview; contains no customer data.
}
