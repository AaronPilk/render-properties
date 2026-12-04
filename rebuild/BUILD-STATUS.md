# Development build status

Updated December 4, 2026. Implemented behavior below is not a production-readiness declaration.

## Implemented

| Area | Available behavior |
| --- | --- |
| Accounts | Supabase sign-in/signup, confirmation/recovery handlers, own profile, professional role review, password change, other-session signout, TOTP MFA and server enforcement |
| Connections | Opt-in discovery, request/accept/decline/cancel/disconnect, current-role checks and private messaging |
| Leads | Protected intake adapter, admin inbox/conversion, lender allocation, accepted-realtor assignment, status, private notes, independent explicit access and contact permissions |
| Updates | Private in-app notifications for supported account, connection, message and lead events; refresh and marking read |
| Administration | MFA, counts, role review, audited lead operations, provider mapping, territories and provisioning recovery |
| Territories | US ZIP territories, fixed exclusive/nonexclusive choice, finite UTC grants, revocation and concurrent overlap protection; no automatic billing/routing |
| Billing | Signed Stripe subscription webhooks, deduplication, provider reconciliation, mode isolation, leases, expiring status and account mapping |
| HighLevel | Manual provisioning queue, conditional schedule, uncertain-outcome handling and admin reconciliation; no automatic retry of uncertain creation |
| Deployment | Cloudflare Worker, server secret template, security headers, health endpoint and conditional scheduled jobs |
| Website | Separate public HTML pages, preview noindex and explicit production SEO settings |
| Phone foundation | Responsive member shell, PWA manifest and generic offline page; authenticated data is network-only |

## Synthetic testing

Four development accounts exist: admin, lender, realtor and vendor. Credentials and admin TOTP secret are only in an ignored local private fixture. The bootstrap endpoint is disabled.

Hosted API tests cover sign-in, MFA, identity/role boundaries, connections, messages, notifications, lead workflows and contact revocation. Simulated billing event tests roll back and never call Stripe. SQL tests exercise concurrent territory claims and state transitions. Commands/scope are in `tools/HOSTED-SMOKE.md`.

## Disabled pending configuration

- Intake: server Supabase secret, Turnstile keys and activation.
- Stripe: isolated test credentials, endpoint and test-mode activation.
- HighLevel: agency credentials/company ID, approved account mapping and activation. Creating a subaccount does not yet deliver user login access or configure snapshots/workflows.
- SMTP: configuration and confirmation/recovery delivery verification. Synthetic users were created through the supported admin API without email.

Exact variables: `SERVER-CONFIG.md`. Checked-in provider execution flags remain false.

## Remaining product and release work

- Commercial rules, ZIP pricing, account/organization ownership, routing fallbacks and notification policy. Manual territories are not ZIP sales checkout.
- Checkout, pricing, cancellation/portal, HighLevel invitations/login access, snapshots, CRM synchronization and outreach ownership.
- Pagination throughout record lists, complete admin user lifecycle/support, spam controls and operational monitoring.
- Profile/media upload and historical media, customer, relationship, lead and subscription migration with reconciliation and rollback rehearsal.
- CMS/blog, public profile directories, final copy and complete SEO legacy route/redirect review.
- iOS/Android packaging, deep links, push and real-device/offline tests.
- Browser end-to-end tests: Codex Chrome attachment is currently blocked by an app network-policy requirement. API tests are not browser verification.
- Backup/restore, load tests, email delivery, actual provider tests, accessibility review and release rehearsal.

No legacy import, production DNS switch, real charge, campaign or customer notification has occurred.
