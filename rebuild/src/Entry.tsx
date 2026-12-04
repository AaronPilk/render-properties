import { lazy, Suspense } from 'react'
import App from './App'
import { AuthScreen } from './auth/AuthScreen'
import { useAuth } from './auth/useAuth'
import { MemberMfaGate } from './auth/MemberMfaGate'

const Workspace = lazy(() => import('./workspace/Workspace').then(module => ({ default: module.Workspace })))
const AdminWorkspace = lazy(() => import('./admin/AdminWorkspace').then(module => ({ default: module.AdminWorkspace })))

export function Entry() {
  const auth = useAuth()
  const path = window.location.pathname.replace(/\/$/, '')
  const authRoute = path === '/app/sign-in' || path === '/app/auth' || path.startsWith('/app/auth/')
  if (authRoute) return <AuthScreen onContinue={() => window.location.assign('/app/')} onBack={() => window.location.assign('/')} />
  // Reset all workspace state when the authenticated identity changes. This
  // prevents the previous user's records from flashing during the new load.
  if (auth.status === 'signed-in') return <MemberMfaGate key={auth.session.user.id}><Suspense fallback={<main className="workspace-loading" role="status">Loading your workspace…</main>}>
    {path === '/app/admin' ? <AdminWorkspace key={auth.session.user.id} /> : <Workspace key={auth.session.user.id} />}
  </Suspense></MemberMfaGate>
  if (auth.status === 'loading') return <main className="workspace-loading" role="status">Checking your session…</main>
  if (auth.status === 'signed-out') return <AuthScreen onContinue={() => window.location.assign('/app/')} onBack={() => window.location.assign('/')} />
  return <App /> // Explicitly labelled design preview; contains no customer data.
}
