# Development build status

Updated December 5, 2026. Implemented behavior below is not a production-readiness declaration.

## Current software direction: confirmed DMA marketplace

[PRODUCT-RULES.md](PRODUCT-RULES.md) follows Richard's consolidated master email and final eight answers, with the final answers controlling conflicts. Both loan officers and Realtors share one DMA rotation. Nationwide admin-activated markets start at $49 per LO lead, $34 per Realtor lead and a $500 dollar minimum. Professional setup uses self-reported declarations and market-authorization attestation; routine manual license verification and annual rechecks are not required. No territories, mandatory matching, automatic charges or included GHL. GHL remains an optional paid add-on; Twilio is direct.

Residual prepaid value must be preserved, but the accounting implementation is **not approved**. Aaron explicitly wants the proposal asked of Richard. The examples are 10 LO leads plus $10, or 14 Realtor leads plus $24, from $500. Whether/how residual value rolls into later purchases while preserving prior prices remains pending. Do not implement a presumed approved financial model or activate purchases.

### New local work — not applied or published

- Member Markets screen: current market offers and professional registration for both roles, NMLS/state/federal-bank declarations, market selection and authorization attestation. Purchasing is visibly closed.
- Admin Markets screen: versioned market name/code, boundary reference, availability, IANA time zone, prices/minimums/alerts, hours and duplicate period; immutable saved-version history. Saving these settings does not enable campaigns, calls or payment processing.
- New additive SQL migration and RPCs for market configuration, immutable registration/attestation versions, membership checks, admin MFA, stale-version protection and registration restrictions. Tested in a disposable local database only.
- Local navigation exposes Markets and professional setup and removes active territory UI. Historical territory records and legacy backend paths remain; ZIP routing remains off. The approved public design is unchanged.
- Pure rules now cover self-reported eligibility, preserved duplicate windows, overnight form allocation with delayed outgoing texts, approval-only replacement decisions, dollar quote/residual previews and advertising safeguards. See [scope and commands](worker/marketplace/README.md).

The new registration/configuration components are connected to their proposed RPC contract locally. **No hosted migration was applied, no hosted app was deployed, and no external provider was activated this turn.** The existing testing site still shows the previous checkpoint. Paid ownership remains lender-only in the existing runtime, with accepted-match handoff checks; the new shared-pool allocation and financial/provider flows are not yet connected to live request handlers.

### Latest verification

- **268/268 automated tests passed; lint and build passed**, including keyboard-focus adjustments and the minimum 9 AM form-notification rule. An earlier admin opening cannot release an overnight form text before 9 AM; a later opening still applies.
- Complete disposable SQL suite passed, including the new registration/market checks and **four concurrent-race scenarios**. These exercise configuration/registration consistency and access boundaries, not a finished financial ledger or live paid-lead allocation transaction.
- Offline demo passed **12 synthetic scenarios**. Its purchases, handoffs and communication intents remain simulated.
- Browser checks used synthetic component fixtures: LO/federal-bank and Realtor saves, invalid-price rejection, preserved settings history, keyboard completion/focus and phone-width overflow. They verify these inspected component behaviors, **not hosted end-to-end authentication, real provider delivery or physical-device behavior**.

Remaining work includes an approved residual-accounting design, actual verified purchases and durable balances, atomic shared-pool ownership/rotation, free direct-handoff permissions, customer/admin lead and replacement workflows, provider delivery, migration and activation review. The new local code is a development checkpoint, not release-ready marketplace behavior.

## Existing application capabilities

The table below describes the established rebuild foundation. The new local marketplace work and its publication limits are listed above.

| Area | Available behavior |
| --- | --- |
| Accounts | Supabase sign-in/signup, confirmation/recovery handlers, own profile, historical professional role review, password change, other-session signout, TOTP MFA and server enforcement. New self-reported LO/Realtor registration is local-only pending migration/publication. |
| Connections | Opt-in discovery, request/accept/decline/cancel/disconnect, current-role checks and private messaging |
| Professional directory | Member-only name/company, role, city/state/ZIP and approximate ZIP-radius search, server pagination, full profile views and retained search filters. City/state/ZIP suggestions and an optional permission-based coarse device location help choose a search area. |
| Vendors and profiles | Vendor category filtering, multiple category assignments, biography, specialties, services and service area; separate explicit listing publication and business-contact disclosure controls |
| Leads | Protected intake adapter, admin inbox/conversion, lender allocation, accepted-realtor assignment, status, private notes, independent explicit access and contact permissions |
| Updates | Private in-app notifications and opt-in per-device web push with generic text, session-bound subscriptions and bounded retries. Push is configured on the rebuild preview; physical-device delivery has not been verified. |
| Contacts | Private reviewed import from selected contacts where the browser supports its OS picker, manual entry or CSV; users explicitly share invitation links. No server email or SMS is sent. |
| Administration | MFA, counts, historical role review, audited lead operations, provider mapping and provisioning recovery; new market settings are local-only. |
| Legacy territories (retiring) | Time-bound ZIP grants/packages exist in the current code. Richard has ruled out territories and exclusive ZIP rights. Routing stays off. This local update removes the active UI surfaces; backend retirement and history-preserving migration remain. No checkout or automatic contact disclosure. |
| Billing | Signed Stripe subscription webhooks, deduplication, provider reconciliation, mode isolation, leases, expiring status and account mapping |
| HighLevel | Manual provisioning queue, conditional schedule, uncertain-outcome handling and admin reconciliation; no automatic retry of uncertain creation |
| Deployment | Cloudflare Worker, server secret template, security headers, health endpoint and conditional scheduled jobs |
| Website | Separate public HTML pages, preview noindex and explicit production SEO settings |
| Phone foundation | Responsive member shell, PWA manifest and generic offline page; authenticated data is network-only |

## Earlier synthetic testing of the existing application

These historical results do not establish completion of the new DMA financial/routing workflows. Latest local marketplace results are above.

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

- Complete the confirmed DMA marketplace: apply and verify the local market/registration foundation when authorized; add explicitly approved purchases, residual-preserving prepaid balances, atomic shared rotation and duplicate protection. Use declarations and market attestation, not routine manual license verification. Obtain Richard's accounting decision before activating financial behavior. Retire legacy territory/match backend requirements while preserving history; deferred configuration is listed in PRODUCT-RULES.md.
- Checkout, purchase history, controlled replacement/refund review and optional paid HighLevel invitations/login access, snapshots and CRM synchronization. No automatic replenishment or standard-lead GHL entitlement.
- Pagination for remaining record lists beyond the directory, complete admin user lifecycle/support, spam controls and operational monitoring.
- Profile/media upload and historical media, customer, relationship, lead and subscription migration with reconciliation and rollback rehearsal.
- CMS/blog, public profile directories, final copy and complete SEO legacy route/redirect review.
- iOS/Android packaging, deep links, native push configuration and real-device web-push/offline tests.
- Broader browser end-to-end coverage outside the verified directory flows, cross-browser and physical-device checks. Hosted API tests do not replace browser verification.
- Backup/restore, load tests, email delivery, actual provider tests, accessibility review and release rehearsal.

No hosted marketplace migration or deployment occurred this turn. No legacy import, production DNS switch, real charge, campaign or customer notification has occurred.
