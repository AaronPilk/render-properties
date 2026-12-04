# Authentication foundation

The browser auth provider is connected to the sign-in screen but remains unconfigured until an isolated development project is supplied. Before enabling it:

1. Keep the installed `@supabase/supabase-js` version locked by the package lockfile.
2. Copy `.env.example` to `.env.local` and set the URL and **publishable** key of an isolated development or staging Supabase project. Vite embeds both values in the browser bundle. Never add service-role keys, secret keys, passwords, or provider credentials to these variables.
3. The sign-in screen uses `AuthProvider` to show loading, unconfigured, signed-out, or signed-in states. Replace the sample workspace with a protected application before using real customer data.
4. Configure and test authentication providers, redirect URLs, email delivery, password reset, session expiry and admin MFA for each environment before use. Do not import or contact existing users during development.
5. Implement trusted server-side authorization and database row-level security for every user-facing data operation. Browser state, user-editable metadata, a role selector and hidden UI are not access controls. Verify permissions for multiple roles and accounts, including direct API requests.

This browser client uses the SDK's default session persistence (browser storage). Minimize XSS risk with a restrictive Content Security Policy, dependency review and safe rendering. Reassess session storage, deep links and callbacks before packaging native applications. A restored browser session is useful for UI state but is not a server-side authorization check.

No tables, policies, accounts, secrets, emails, or other backend resources are created by this code.
