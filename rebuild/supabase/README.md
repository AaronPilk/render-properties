# Supabase workspace foundation

These migrations define the initial Render rebuild database. They have been applied to the newly created Render Properties Supabase project (`xdunqjoddcoygamyuhbt`); no legacy customer data or user accounts were imported. The current live Laravel system and database are separate. Treat the new project as development while access, security and migration workflows are verified.

## Security model

- Authenticated users may create and update only their own limited profile fields. Roles, lead grants and organization memberships cannot be self-assigned through the base schema.
- Members may read only explicitly granted leads and matches in which they participate. Opt-in directory discovery and match actions require authenticated, server-verified professional roles; the matching workflow is provisional pending Richard's business-rule confirmation.
- Admin reads and supported administrative actions require both a current database-backed admin role and a session with MFA assurance `aal2`. Role reviews, lead access changes, inquiry conversion, and provisioning requests are recorded. Browser checks only determine what to display; database policies are authoritative.
- Consumer inquiry storage is protected with RLS and has no browser-access policies. Its service-only RPC has not been wired to live submission. The security advisor reports this intentionally deny-all table, and the server-owned role-request, audit, and provisioning tables, as informational (`rls_enabled_no_policy`).
- No agency token or Supabase secret is present in browser code. The ignored `.env.local` contains only the project URL and publishable browser key for local development. The exact standalone rebuild preview hostname also uses this new project's public URL and publishable key; other hosts require their own configuration. These public values do not grant access beyond database policies.
- Inquiry contact disclosure to professionals is disabled in the database until a reviewed sharing-consent model exists. The present inquiry consent covers contact by Render about the inquiry; it does not establish permission to share the person's details with an independent professional.

## Verification

The migration and synthetic isolation, admin, matching and inquiry tests were exercised against a disposable PostgreSQL server with a minimal Auth stub. The actual hosted project has been inspected for RLS and reviewed with the security advisor. A rollback-only table creation check confirmed its automatic RLS event trigger still works after API execute access was removed.

Tests using a stub do not establish actual Supabase Auth, MFA, email delivery, Data API settings, storage security, rate limiting or deployment readiness. Verify complete flows with synthetic accounts in an isolated test environment before inviting or importing anyone.

## Remaining work

Role onboarding, private messaging, and audited lead-access controls have initial implementations that still require real Supabase integration tests and confirmed product rules. Production-grade inquiry protection, full user and lead administration, billing, migration, media storage, service integrations and cutover are still being built. Avoid sending outreach, invoking real payments or importing customer data until their workflows, permissions and final cutover are verified.
