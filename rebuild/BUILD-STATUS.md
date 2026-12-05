# Development build status

Updated December 5, 2026. Implemented behavior below is not a production-readiness declaration.

## Current software direction: confirmed DMA marketplace

[PRODUCT-RULES.md](PRODUCT-RULES.md) supersedes conflicting earlier concepts. Both verified loan officers and Realtors buy nonexpiring DMA credits and share one rotation. No territories/exclusive ZIP rights, mandatory matching, automatic charges or included GoHighLevel. My Realtors supports a free direct handoff while the loan officer keeps ownership. GHL is an optional paid add-on; Twilio is direct.

Richard's subsequent consolidated master email is now the single business source. It confirms this model and makes previously used Realtor shortcuts, customer-owned missed-call follow-up, equal lead quality and funded-demand advertising explicit. These clarifications updated the requirements and screen/schema proposals only; they do not represent new deployed screens or integrations. The verification results below belong to the earlier local code checkpoint.

The first local foundation adds a pure allocation planner, market-local communication hours and an offline synthetic demo. See [marketplace scope and commands](worker/marketplace/README.md) and [proposed schema](design/DMA-MARKETPLACE-SCHEMA.md). These are not connected to request handlers or the database. The current app still has lender-only ownership, accepted-match handoff checks and legacy territory screens; those require an explicit migration and application update. The approved public design is unchanged.

Remaining marketplace work includes database transactions/RLS/concurrency, verified credit purchases, direct handoff permissions, member/admin screens, provider delivery, migration and activation review. No new marketplace workflow is deployed or enabled by this foundation.

Local verification on December 5: **246/246 automated tests passed**, including 21 new routing/hour tests; lint and build passed. The offline demo passed **9 synthetic scenarios**. Purchases, missed-call intents and direct handoff in that demo use an in-memory harness, not real payment, messaging or permission services. No database/concurrency, hosted-provider or browser checks of the new marketplace are claimed. Code review added protection against delayed events reaching a later owner and overlapping historical ownership windows.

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
| Legacy territories (retiring) | Time-bound ZIP grants/packages exist in the current code. Richard has ruled out territories and exclusive ZIP rights. Routing stays off; retire the surfaces/paths with a history-preserving migration. No checkout or automatic contact disclosure. |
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
- Automatic ZIP routing: off and superseded by the confirmed DMA model. Manual historical grants do not confer new marketplace rights or charge users.

Web push is enabled in the separate preview configuration with server keys configured. It still requires explicit device permission, and provider acceptance or actual phone delivery has not been demonstrated end to end.

Exact variables: `SERVER-CONFIG.md`. Intake, Stripe and HighLevel execution flags remain false; the preview push flag is true.

## Remaining product and release work

- Implement the confirmed DMA marketplace: both paying roles, versioned market/role offers, verified licenses, explicitly approved purchases, nonexpiring credits, atomic rotation and duplicate protection. Remaining launch settings are listed in PRODUCT-RULES.md. Retire territory and mandatory-match product features while preserving history.
- Checkout, purchase history, controlled replacement/refund review and optional paid HighLevel invitations/login access, snapshots and CRM synchronization. No automatic replenishment or standard-lead GHL entitlement.
- Pagination for remaining record lists beyond the directory, complete admin user lifecycle/support, spam controls and operational monitoring.
- Profile/media upload and historical media, customer, relationship, lead and subscription migration with reconciliation and rollback rehearsal.
- CMS/blog, public profile directories, final copy and complete SEO legacy route/redirect review.
- iOS/Android packaging, deep links, native push configuration and real-device web-push/offline tests.
- Broader browser end-to-end coverage outside the verified directory flows, cross-browser and physical-device checks. Hosted API tests do not replace browser verification.
- Backup/restore, load tests, email delivery, actual provider tests, accessibility review and release rehearsal.

No legacy import, production DNS switch, real charge, campaign or customer notification has occurred.
