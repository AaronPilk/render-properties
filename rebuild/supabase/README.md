# Supabase authorization model

Migrations target the new development project `xdunqjoddcoygamyuhbt`. Hosted tests use synthetic accounts and records; the legacy database remains separate.

## Boundaries

- Profiles are self-owned. Professional roles require approved requests. Editable JWT metadata grants no roles.
- Matching requires current professional roles and opt-in discovery. Messages require an accepted connection with both roles still present. Disconnecting removes messaging and workflow assignment; reconnecting does not restore old assignment.
- Lead metadata requires current professional eligibility plus workflow ownership/assignment or an independent explicit grant. Private notes are author-only while relevant workflow access remains.
- Contact information additionally requires active permission for one lead/professional, recorded by an MFA administrator with evidence. Contact permissions and explicit lead grants have independent lifecycles; revoke both when corresponding rights end.
- Admin operations require current role and `aal2` and are audited. Integration RPCs are service-only. Privileged operations live in unexposed private schemas; public wrappers are invoker functions.
- Consumer inquiries, integration records and audits have RLS and no general browser grants.
- A PostgREST pre-request hook rejects AAL1 requests for identities with verified MFA. Restrictive policies add this check to browser-readable tables. Future tables/RPCs must preserve it. Storage and Realtime need separate policies; the hook does not cover them.
- Verified billing status and manual territories are separate. Subscription status grants no automatic ZIP rights or lead access.

## Verification and configuration

`sh tools/test-database.sh` applies all migrations to a disposable PostgreSQL cluster and runs SQL checks. Hosted tests use real Supabase Auth, TOTP and Data API for identity isolation, roles, matching, lead workflows, contact permissions and billing isolation. See `../tools/HOSTED-SMOKE.md`.

API checks do not establish browser usability, SMTP, native behavior, providers, backups or migration correctness. Enable leaked-password protection, verify SMTP/recovery, establish administrator recovery/session policies, and exercise backup/restore before real users. The security advisor flags disabled leaked-password protection; private audit tables intentionally lack browser policies.

Service keys never belong in the browser. Publishable keys identify the app; RLS and RPC checks authorize users. Local migration versions are reconciled to hosted history after application.
