# Hosted development smoke test

Run from `rebuild/` with `node tools/hosted-smoke.mjs --execute`. The command is pinned to the new Render development Supabase project and requires `../docs/private/development-test-accounts.json`, containing four synthetic users, and `.env.local` with the project's public URL and publishable key. Both files are ignored by Git. Keep the account fixture mode `600` and never copy it to a public repository. It contains test passwords and the synthetic admin authenticator secret.

The script signs in as each fixture, creates or updates synthetic profile details and matching preferences, creates or reuses a test connection, and adds a synthetic message. It checks role escalation, profile and message isolation, admin MFA, and that the temporary fixture bootstrap function is disabled. It does not send emails, texts, or provider messages. Synthetic messages persist in the development database and accumulate between runs.

After the server-side MFA enforcement migration is deployed, add `--expect-mfa-enforcement` to assert direct AAL1 table and RPC requests are refused for an account with a verified factor and that the same operations work after MFA. The app's UI gate alone does not enforce security against direct API calls.

Only synthetic accounts in this development project are supported. Do not repoint this script at a live project or use existing customer accounts. Do not log tokens, passwords, MFA secrets, or raw auth responses.

After the notifications migration is deployed, add `--expect-notifications` to check synthetic message notification delivery, isolation, and marking read by its recipient.

After the lead workflow migration is deployed and a tagged synthetic lead is recorded as syntheticLeadId in the ignored fixture, add --expect-lead-workflow to test admin allocation, matched assignment, lead and note isolation, status changes, and removal and restoration of the test assignment. These operations leave synthetic audit and note records. The flag fails closed if the synthetic lead ID is missing.

After the connection lifecycle migration is deployed, add --expect-connection-lifecycle to verify participant restrictions, cancellation, disconnect, loss of conversation and assigned-lead access, and reconnection without silently restoring previous assignments. The fixture assignment is explicitly restored at the end for future tests.

After the billing migration is deployed, add --expect-billing to create or reuse an explicitly test-mode synthetic vendor mapping and verify default entitlement and role isolation. No provider calls are made.

After the contact permission migration is deployed and an inquiry marked with the synthetic lead is recorded in the ignored fixture, add --expect-contact-share to test denied access, admin-granted access for one professional, isolation, and revocation. If a previous run was interrupted after a grant, the harness revokes that synthetic grant before checking denial. The synthetic permission is left revoked.

The harness performs backend/API checks. It does not validate the browser, mail delivery, SMS delivery, native apps, payment processing, or actual provider integrations. The role-revocation and rollback-only billing replay checks were performed separately with synthetic fixtures, not by these flags.

After the admin professional search migration is deployed, add --expect-professional-search to check admin MFA authorization, current role filters, literal query handling and nonprofessional exclusion. After the territory migration is deployed, add --expect-territories to create or reuse the marked synthetic ZIP 00000 territory, grant it temporarily to the synthetic lender, verify isolation and audit, and revoke the synthetic grant even if an assertion fails. If the process is terminated mid-test, the short grant expires after five minutes; the next run revokes any remaining unrevoked grants for that synthetic lender and marked test ZIP.
