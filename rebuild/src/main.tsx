import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AuthProvider } from './auth/AuthProvider'
import { Entry } from './Entry'
import { registerMemberServiceWorker } from './pwa/register'

registerMemberServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode><AuthProvider><Entry /></AuthProvider></StrictMode>,
)
