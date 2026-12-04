# Authentication foundation

The browser auth provider is connected to the sign-in screen but remains unconfigured until an isolated development project is supplied. Before enabling it:

1. Keep the installed `@supabase/supabase-js` version locked by the package lockfile.
2. Copy `.env.example` to `.env.local` and set the URL and **publishable** key of an isolated development or staging Supabase project. Vite embeds both values in the browser bundle. Never add service-role keys, secret keys, passwords, or provider credentials to these variables.
3. Wrap the app in `AuthProvider` and render `AuthScreen` on `/app/auth`, `/app/auth/confirm`, and `/app/auth/reset-password`, providing `onContinue` and `onBack` navigation callbacks. Replace the sample workspace with a protected application before using real customer data.
4. Allow `/app/auth/confirm` and `/app/auth/reset-password` as redirect URLs for each exact site origin in the isolated environment and configure email confirmation and delivery. Test registration, duplicate registration, reset, expired links, session refresh, sign-out and recovery on the intended devices. Configure session expiry and admin MFA before production use. Do not import or contact existing users during development.
5. Implement trusted server-side authorization and database row-level security for every user-facing data operation. Browser state, user-editable metadata, a role selector and hidden UI are not access controls. Verify permissions for multiple roles and accounts, including direct API requests.

This browser client uses the SDK's default session persistence (browser storage). Minimize XSS risk with a restrictive Content Security Policy, dependency review and safe rendering. Reassess session storage, deep links and callbacks before packaging native applications. A restored browser session is useful for UI state but is not a server-side authorization check.

Password recovery requires the SDK's `PASSWORD_RECOVERY` event, so an expired link cannot silently use a prior account session. Recovery state is intentionally kept in memory: if the page is reloaded after the event, request a new link. A resumable recovery flow needs integration testing before implementation.

No tables, policies, accounts, secrets, emails, or other backend resources are created by this code.
