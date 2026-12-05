# Development build status

Updated December 4, 2026. Implemented behavior below is not a production-readiness declaration.

## Implemented

| Area | Available behavior |
| --- | --- |
| Accounts | Supabase sign-in/signup, confirmation/recovery handlers, own profile, professional role review, password change, other-session signout, TOTP MFA and server enforcement |
| Connections | Opt-in discovery, request/accept/decline/cancel/disconnect, current-role checks and private messaging |
| Professional directory | Member-only name/company, role, city/state/ZIP and approximate ZIP-radius search, server pagination, full profile views and retained search filters. City/state/ZIP suggestions and an optional permission-based coarse device location help choose a search area. |
| Vendors and profiles | Vendor category filtering, multiple category assignments, biography, specialties, services and service area; separate explicit listing publication and business-contact disclosure controls |
| Leads | Protected intake adapter, admin inbox/conversion, lender allocation, accepted-realtor assignment, status, private notes, independent explicit access and contact permissions |
| Updates | Private in-app notifications and opt-in per-device web push with generic text, session-bound subscriptions and bounded retries. Push is configured on the rebuild preview; physical-device delivery has not been verified. |
| Contacts | Private reviewed import from selected contacts where the browser supports its OS picker, manual entry or CSV; users explicitly share invitation links. No server email or SMS is sent. |
| Administration | MFA, counts, role review, audited lead operations, provider mapping, territories and provisioning recovery |
| Territories | Time-bound ZIP grants and atomic exclusive ZIP packages, revocation and overlap protection. Admins can configure optional routing by source; it defaults off pending Richard’s rules. No checkout or automatic contact disclosure. |
| Billing | Signed Stripe subscription webhooks, deduplication, provider reconciliation, mode isolation, leases, expiring status and account mapping |
| HighLevel | Manual provisioning queue, conditional schedule, uncertain-outcome handling and admin reconciliation; no automatic retry of uncertain creation |
| Deployment | Cloudflare Worker, server secret template, security headers, health endpoint and conditional scheduled jobs |
| Website | Separate public HTML pages, preview noindex and explicit production SEO settings |
| Phone foundation | Responsive member shell, PWA manifest and generic offline page; authenticated data is network-only |

## Synthetic testing

Four development accounts exist: admin, lender, realtor and vendor. Credentials and admin TOTP secret are only in an ignored local private fixture. The bootstrap endpoint is disabled.

Hosted API tests cover sign-in, MFA, identity/role boundaries, connections, messages, notifications, lead workflows and contact revocation. Simulated billing event tests roll back and never call Stripe. SQL tests exercise concurrent territory claims and state transitions. Commands/scope are in `tools/HOSTED-SMOKE.md`.

The geographic discovery, contacts/invitations, web-push and ZIP-package update passed 223 Node tests, lint, TypeScript/build and the complete disposable database suite. Concurrent invitation acceptance and quota checks passed. Hosted synthetic SQL checks passed for contacts, push and territory routing, with rollback confirmed; six hosted geography checks passed. Cloudflare preview version: `235e693f-3f69-4c88-8bd6-b86dfef39aff`.

The hosted directory harness passed name/company, role, city/state/ZIP, multiple vendor categories, pagination, approximate radius distances, widening from 10 to 100 miles without losing nearby matches, and unsupported-ZIP handling. It also verified profile details, current connection state, private contact fields, listing withdrawal and anonymous-access denial. Only synthetic profiles were updated; no legacy users or profile images were migrated.

Separate browser checks verified desktop directory filters, profile viewing and back-navigation filter persistence, vendor category browsing, mobile More navigation and empty-result recovery. The latest browser pass also verified the first-entry location modal, St. Petersburg city selection, Texas statewide selection, reviewed synthetic contact import, invitation preparation/revocation and notification controls on desktop and 390px layouts. These checks cover the inspected flows, not every application workflow or physical device.

## Disabled pending configuration

- Intake: Turnstile keys and activation; the development server Supabase secret is configured.
- Stripe: isolated test credentials, endpoint and test-mode activation.
- HighLevel: agency credentials/company ID, approved account mapping and activation. Creating a subaccount does not yet deliver user login access or configure snapshots/workflows.
- SMTP: configuration and confirmation/recovery delivery verification. Synthetic users were created through the supported admin API without email.
- Automatic ZIP routing: default off until the source scope and ownership rules are confirmed. Manual package and grant records do not charge users.

Web push is enabled in the separate preview configuration with server keys configured. It still requires explicit device permission, and provider acceptance or actual phone delivery has not been demonstrated end to end.

Exact variables: `SERVER-CONFIG.md`. Intake, Stripe and HighLevel execution flags remain false; the preview push flag is true.

## Remaining product and release work

- Commercial rules, ZIP pricing, account/organization ownership, routing scope/fallbacks and notification policy. Configurable ZIP routing is off by default; territory packages are not ZIP sales checkout.
- Checkout, pricing, cancellation/portal, HighLevel invitations/login access, snapshots, CRM synchronization and outreach ownership.
- Pagination for remaining record lists beyond the directory, complete admin user lifecycle/support, spam controls and operational monitoring.
- Profile/media upload and historical media, customer, relationship, lead and subscription migration with reconciliation and rollback rehearsal.
- CMS/blog, public profile directories, final copy and complete SEO legacy route/redirect review.
- iOS/Android packaging, deep links, native push configuration and real-device web-push/offline tests.
- Broader browser end-to-end coverage outside the verified directory flows, cross-browser and physical-device checks. Hosted API tests do not replace browser verification.
- Backup/restore, load tests, email delivery, actual provider tests, accessibility review and release rehearsal.

No legacy import, production DNS switch, real charge, campaign or customer notification has occurred.
