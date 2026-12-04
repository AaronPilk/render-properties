# Authentication foundation

The browser auth provider is connected to the new development Supabase project on the exact preview hostname. Local development uses ignored public environment values. The four synthetic accounts have passed hosted API sign-in and MFA tests. For each new environment:

1. Keep the installed `@supabase/supabase-js` version locked by the package lockfile.
2. Copy `.env.example` to `.env.local` and set the URL and **publishable** key of an isolated development or staging Supabase project. Vite embeds both values in the browser bundle. Never add service-role keys, secret keys, passwords, or provider credentials to these variables.
3. Preserve `AuthProvider`, the protected workspace entry, `MemberMfaGate`, and the confirmation/recovery routes. Authenticated identities with a verified factor must complete MFA; a database pre-request hook and restrictive policies independently enforce the same requirement for API operations.
4. Allow `/app/auth/confirm` and `/app/auth/reset-password` as redirect URLs for each exact site origin in the isolated environment and configure email confirmation and delivery. Test registration, duplicate registration, reset, expired links, session refresh, sign-out and recovery on the intended devices. Configure session expiry and admin MFA before production use. Do not import or contact existing users during development.
5. Preserve server-side role checks and row-level security for every data operation. Browser state, editable metadata and hidden UI are not access controls. Test new permissions through direct API requests using multiple identities.

This browser client uses the SDK's default session persistence (browser storage). Minimize XSS risk with a restrictive Content Security Policy, dependency review and safe rendering. Reassess session storage, deep links and callbacks before packaging native applications. A restored browser session is useful for UI state but is not a server-side authorization check.

Password recovery requires the SDK's `PASSWORD_RECOVERY` event, so an expired link cannot silently use a prior account session. Recovery state is intentionally kept in memory: if the page is reloaded after the event, request a new link. A resumable recovery flow needs integration testing before implementation.

The React components do not provision admin roles or service secrets. Database migrations and the separate synthetic bootstrap process provision their respective resources. SMTP confirmation/recovery delivery and browser integration remain unverified; the test bootstrap endpoint is disabled.
