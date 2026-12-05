# Supabase authorization model

Migrations target the new development project `xdunqjoddcoygamyuhbt`. Hosted tests use synthetic accounts and records; the legacy database remains separate.

## Boundaries

- Profiles are self-owned. The new marketplace migration adds audited self-reported lender/Realtor registration without routine manual verification; vendor requests retain their existing approval flow. A complete declaration grants only its specific professional role, never admin status, funds, leads or contact permissions. Editable JWT metadata grants no roles. This additive migration must be applied before the new registration path is available on a hosted project.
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

## DMA market and registration foundation

`20261205194028_marketplace_market_registration_foundation.sql` adds settings and registration only. It seeds no markets, does not alter existing users, and does not implement purchasing, credit conversion, routing, delivery or campaign activation. All underlying tables have RLS and no client table grants. Public RPCs are invoker wrappers around private implementations that enforce current membership, MFA and (for administration) current admin role.

- `marketplace_markets()` lists active, configured markets to authenticated members; `admin_marketplace_markets()` includes inactive markets. Active means selectable; it cannot spend advertising money. Boundaries currently use an administrator-supplied reference; no geographic catalog or ZIP-to-DMA lookup has been invented.
- `admin_save_marketplace_market(payload)` appends an immutable configuration version. Updates require `id` and `expectedVersion`. Prices are cents, initial LO/Realtor prices are 4900/3400, minimum is 50000, low balance threshold is 5000. The common acquisition target must be below the Realtor price and no more than its ceiling; effective ceiling is the smaller of the configured ceiling (maximum 3500) and Realtor price minus one cent. Any future LO-only advertising target requires separate approved campaign controls.
- `admin_marketplace_market_history(p_market_id)` reads immutable versions and change reasons. Future purchases and inquiry episodes must reference an approved version/snapshot; these records do not themselves create purchases or start protection windows.
- `save_marketplace_registration(payload)` accepts `role`, professional fields, `marketIds`, `attested: true` and `expectedVersion` on updates. Realtors provide license number/state. Lenders provide NMLS and `state_licensed` plus state, or `federally_registered` plus the federally chartered employer. No annual verification, expiry or legal finding is implied. No market selection is required to register for free; zero markets never establishes allocation eligibility.
- `my_marketplace_registrations()` returns only the caller's latest declarations, retaining selected market/version references even if a market is later deactivated. A declaration captures the boundary/settings version when attested; subsequent changes do not rewrite it. Future routing must evaluate applicable geographic authorization and any required review.
- `admin_set_marketplace_registration_block(p_user_id,p_blocked,p_reason)` prevents re-registration after an administrative restriction. It requires MFA/current admin and records append-only evidence. It does not revoke an existing role or implement the future allocation-suspension workflow.

Registration history and changes are append-only; corrections create a new version. Table deletion is restricted to preserve audit references; any future account/data-deletion workflow must explicitly reconcile required retention instead of bypassing these records.

Local verification: `sh tools/test-database.sh` includes `marketplace_market_registration.sql`. `python3 supabase/tests/marketplace_concurrency.py` checks concurrent admin edits and duplicate registration attempts against an isolated disposable PostgreSQL cluster. No hosted configuration is required.
