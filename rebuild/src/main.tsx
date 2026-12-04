import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './auth/AuthProvider'
import { SignIn } from './auth/SignIn'

const isSignIn = window.location.pathname.replace(/\/$/, '') === '/app/sign-in'
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>{isSignIn ? <SignIn /> : <App />}</AuthProvider>
  </StrictMode>,
)
