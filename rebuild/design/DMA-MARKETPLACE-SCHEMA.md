# DMA marketplace: proposed schema and migration sequence

Status: **schema proposal only — not implemented or applied**. Prepared December 5, 2026 on `codex/dma-marketplace-foundation`.

This proposal follows Richard's consolidated master email supplied by Aaron on December 5 after the earlier fourteen-question answers. The master email is the authoritative business source, summarized in [PRODUCT-RULES.md](../PRODUCT-RULES.md). It confirms the same model and supersedes the earlier exclusive-ZIP, lender-only, mandatory-matching and bundled-HighLevel concepts. The attached decisions are requirements evidence; they are not authorization to activate providers, spend money, contact customers or change production. This document changes no database, service configuration or application behavior.

The parallel local foundation in `worker/marketplace/` now includes a pure allocation planner, market-local communication-hours functions and an offline synthetic demo. These are not wired into request handlers, Supabase, payments, phones or application screens. Their passing sequential tests do not establish database concurrency safety, RLS enforcement, durable idempotency or real provider dispatch behavior. The persistence and integration work below remains proposed and unapplied.

Richard states that Render has no current paying customers. Migration must verify that statement against records, retain legitimate history and flag discrepancies. A member record, old subscription status, territory grant or profile role is **not evidence of purchased credits**.

## 1. Product invariants

1. Registration is free. Lenders and Realtors can both purchase buyer leads using prepaid, nonexpiring, DMA-specific credits. A subscription is not required.
2. Each DMA has one round-robin pool containing both eligible paying roles. One delivery has one paying owner and consumes one credit. Both roles receive the same quality of buyer leads. Different role prices do not create separate pools, quality tiers, role priority, or weighted turns.
3. Eligibility requires a current approved professional role, appropriate verified active license coverage, available credits, an active enrollment and no customer pause or admin suspension. License checks happen before purchase and again before receipt.
4. ZIPs may help resolve a buying market. They confer no territory, ownership or exclusivity rights. Exclusive ZIP allocation must not remain an alternative path into the new marketplace.
5. A genuine prospective homebuyer with valid contact details, appropriate consent and an identified buying market can qualify. Do not require preapproval, immediate purchase readiness or a response to outreach. Nonresponse and a missed call do not invalidate a delivered lead.
6. Repeated inquiries across calls, texts and forms within the configured duplicate window return to the same owner without another charge. The default is 30 days from the original assignment, not a rolling window extended by each contact.
7. A new inquiry after that window may start another billable ownership episode. Expiration of duplicate protection does not erase prior leads, ownership, notes or communication history.
8. A lender can save and directly assign to a preferred Realtor without an accepted match. This is a free handoff: the lender remains the paying owner, retains visibility and is not charged again.
9. Credits are never automatically replenished. Every purchase needs explicit customer approval. Zero credits removes the customer from paid rotation; a successful approved purchase restores derived eligibility unless another blocker remains.
10. Forms are accepted 24/7. Market-local phone/text hours default to 09:00–19:00. No after-hours live call routing or outbound texts. Unknown buying markets must be resolved before allocation.
11. Twilio is independent of HighLevel. Render controls number mapping, buyer identity, ownership, credits and routing. HighLevel is a separate paid add-on, activated only after approval/payment.
12. Google Ads buyer campaigns are DMA-specific and use combined eligible funded capacity across both roles. Zero capacity pauses demand generation; resumed capacity never overrides budgets, limits, suspensions or explicit admin pauses. AI proposes; authorized approvals govern publication and spend.

## 2. Existing schema and compatibility boundary

The following local migrations were inspected. This is source evidence, not a fresh production inventory.

| Existing object | Current behavior | Proposed treatment |
| --- | --- | --- |
| `profiles`, `user_roles`, `organizations`, `organization_memberships` in `20261204192624_secure_workspace_foundation.sql` | Member identity and server-managed roles; organizations exist but do not establish marketplace billing ownership | Keep identities/IDs. Start purchases and enrollments at the explicit member level; do not infer company-wide credit sharing from membership. |
| `profiles.license_identifier` in `20261204193508_professional_profile_fields.sql` | User-entered, explicitly unverified profile text | Preserve display text. Never treat it as a verified credential or purchasing authorization. Add independent credential verification records. |
| `leads`, `lead_access` | Buyer/seller/refinance records and independently granted visibility | Keep historical IDs and non-buyer records. Associate new buyer leads with ownership episodes. Audit and migrate old broad grants rather than copying all grants into the exclusive paid model. |
| `consumer_inquiries`, `inquiry_lead_conversions` | Form-only inquiry, request-ID idempotency, one inquiry-to-lead conversion | Preserve source records. Add normalized multichannel ingress and a many-inquiries-to-one-episode association. Existing request-ID dedupe is not buyer dedupe. |
| `lead_workflow_owners` in `20261204195145_lead_workflow.sql` | One `lender_id` and optional `realtor_id` per lead | Replace as the active authority with mixed-role ownership episodes and independent free assignments. Keep a restricted legacy snapshot/crosswalk. Do not insert a paying Realtor into `lender_id`. |
| `lead_workflow_audit`, `lead_private_notes` | Ownership/status history; author-private notes | Preserve original actor/time/content and link through the lead crosswalk. Do not share prior owners' notes with a later episode's owner. |
| `lead_contact_permissions` and audit | Explicit per-lead, per-professional contact permission with evidence | Preserve restrictions/evidence. New delivery/handoff permission must have an approved consent/policy basis; payment or preference alone does not confer contact access. |
| `matches`, private match messages | Accepted matches currently gate assignment and conversations | Remove matches from new lead eligibility. Migrate useful lender-to-Realtor relationships to My Realtors with provenance. Preserve existing conversation participants/history; a preference does not grant blanket access to historic messages. |
| `member_contacts`, private invitations | Private address book and explicitly shared invitation tokens | Reuse identity-safe import/token primitives where appropriate. Add a free-registration/My Realtors invitation purpose independent of accepting a match. |
| `billing_subscriptions`, `billing_entitlements`, `billing_provider_events` | Subscription reconciliation and historical provider status | Preserve history. Do not use `stripe_subscription_current` to mint credits or permit rotation. New orders/payment events have their own authoritative state. |
| `highlevel_provisioning` and audit | Existing provider queue, one target user and uncertain-outcome controls | Retain reconciliation safeguards; require a paid approved add-on entitlement before a new provisioning claim. No registration-triggered provisioning. |
| `territories`, `territory_grants`, `territory_packages`, territory policy/routes/audit | ZIP rights and optional exclusive-owner routing | Freeze into restricted read-only history at cutover. Disable old routing entry points and remove the product UI. Do not translate grants into DMA rights or credits. |

All table names below are proposed. Prefer an unexposed `render_marketplace_private` schema for financial, identity and operational state, with narrow authenticated RPCs/read projections. Exposed schemas still require explicit grants and RLS; moving a table does not replace authorization.

## 3. Conventions

- UUID internal IDs; stable provider/source IDs are additional unique keys, not authorization credentials.
- All instants use `timestamptz`; local schedules use IANA time-zone names and local wall times. Store decision-time policy versions alongside outcomes.
- Monetary amounts use integer minor units plus currency. Credits use integer units. No floating-point money and no monetary value inferred from a credit count without its purchased lot terms.
- Financial/history records use restricted deletion and append-only event records. Corrections append compensating entries with reason and evidence. They are not cryptographically tamper-proof against database owners; backup/export and operational access controls remain necessary.
- Mutable summaries such as current balance, enrollment status or job state are projections with version counters; immutable events retain the evidence needed to rebuild them.
- Provider mode and account scope are explicit. Synthetic/test events cannot fund live accounts. No secrets, bearer tokens, complete raw webhook requests or private buyer details in application logs/audit descriptions.
- Existing role and MFA enforcement stays. A browser-provided role, price, balance, owner, payment result or license status is never trusted.

## 4. DMA catalog, policy and licensing

| Proposed table | Key fields and constraints |
| --- | --- |
| `dma_markets` | `id`, stable `dma_code`, name, lifecycle (`draft`, `active`, `paused`, `retired`), approved coverage version, approved hours-policy version. Unique code. No sample DMA becomes launch-active automatically. |
| `dma_coverage_versions` | Market, source/authority, dataset version, usage-rights evidence reference, effective dates, checksum, approved actor/time. Immutable published version. |
| `dma_coverage_areas` | Coverage version, jurisdiction identifier, geographic key/boundary reference and time-zone relationship. Authoritative resolution data; not the approximate directory centroid catalog. ZIP-to-DMA can be ambiguous and must support unresolved/multiple candidates. |
| `market_policy_versions` | Market, duplicate-window duration (default 30 days), allocation policy identifier, qualification rules version, license-scope policy, hours-policy reference, effective time and approver. Published versions immutable. |
| `market_hours_versions` | Market/time-zone scope, IANA zone, weekday local open/close intervals, exception dates, default answer timeout `30` seconds, approval/effective time. Default daily 09:00–19:00; launch calendars and any exceptions require confirmation. |
| `professional_credentials` | User, regulated role, credential type, authority, license identifier, jurisdiction/scope and submitted evidence reference. A submission cannot set verified status. |
| `credential_verification_events` | Credential, authoritative source/reference, observed status, observed/effective/expiry times, permitted activities/jurisdictions, reviewer or trusted verifier, evidence digest and verification validity deadline. Append-only; approved current projection derives from events. |
| `professional_eligibility_guards` | One row per user with version and security/suspension state; a synchronization point for license, role and suspension changes versus purchases/allocations. |
| `market_enrollments` | User, market, participating role (`lender` or `realtor`), chosen approved scope, joined time, customer-paused flag, admin-suspended flag/reason, version. **Unique `(user_id, market_id)`** gives a dual-role user one rotation slot, not two. |
| `enrollment_events` | Enrollment, actor, action, prior/new state, reason, timestamp and request ID. Pause, resume, suspension and role/scope revisions retain history. |
| `enrollment_license_scopes` | Enrollment, jurisdiction/activity scope, qualifying credential verification IDs and validity interval. Proposed evidence linkage; server still rechecks current role/license validity at purchase and receipt. |

### Eligibility checks

The eligibility predicate is evaluated from current database state: active market and enrollment, current professional role, applicable active verified credentials, approved scope, no pause/suspension, and at least one available credit usable under the enrolled role/terms. Zero credits is a derived condition; do not delete enrollment or clear the customer's pause preference.

Purchase authorization must bind the current credential evidence, market, role, scope, order terms and eligibility version. Receipt additionally validates the buyer's actual buying jurisdiction against that scope. A license number on a profile is insufficient. Verification freshness must be bounded; an expired/unknown attestation blocks new purchase/receipt until verified. Fetch external evidence before the short transaction, then recheck the recorded validity/version inside it.

For cross-state DMAs, Richard must choose whether purchase requires coverage of the entire DMA or clearly disclosed eligible subareas. **Do not assume that one state license covers an entire DMA.** Until the scope policy and authoritative mapping are approved, the affected purchase/allocation stays blocked. A DMA spanning time zones similarly needs an explicit local-time policy; do not guess from a browser time zone or telephone area code.

Pausing, zero balance or later license problems never sell an existing assigned buyer to someone else. License/security changes may restrict new communications or sensitive access while preserving ownership/history; the precise suspension/access policy requires review. Direct free Realtor receipt also needs appropriate active license verification.

## 5. Versioned offers, explicit purchases and nonexpiring credits

| Proposed table | Key fields and constraints |
| --- | --- |
| `market_price_versions` | Market, role, version, currency, unit price in minor units, minimum purchase units, effective window, terms version, approval actor/time. Nonoverlapping published offer windows per market/role. Realtors' configurable lower pricing is validated when publishing the paired offers; exact prices remain unset. |
| `purchase_terms_versions` | Immutable terms text/document digest, nonexpiration, DMA restriction, replacement policy reference, nonrefundability subject to applicable law, no-auto-replenishment acknowledgement, disclosure versions. |
| `purchase_orders` | Customer, market, participating role snapshot, explicit approval time, terms/price IDs and immutable price/quantity/currency snapshots, total, license evidence/version, unique customer idempotency key, state and created time. Approval binds the displayed terms, not an open-ended permission to charge later. |
| `payment_attempts` | Order, provider/account/mode, attempt number, provider idempotency key, provider reference, approved amount/currency, outcome (`pending`, `confirmed`, `failed`, `uncertain`). Unique provider reference in its account/mode scope. |
| `payment_events` | Provider/account/mode/event identity, payload digest, selected nonsecret references, event time and received time. Exact replay does nothing; conflicting reuse is quarantined. Preserve events even if arrival order differs. |
| `credit_accounts` | One customer/DMA account, version and cached available units. Unique `(user_id, market_id)`. No expiration, recharge threshold, automatic payment authorization or stored card details. |
| `credit_lots` | Account, funded order line or explicitly approved correction source, purchased role/terms/price snapshots, original units, funded time. No expiry field. An order can fund its lot once. |
| `credit_ledger_entries` | Account/lot, signed integer units, kind, source order/delivery/replacement/transfer/exception ID, actor/system identity, reason/evidence reference, occurred time and unique operation key. Append-only. A delivery debit is exactly `-1`; purchase grants equal verified funded quantity. |
| `credit_transfers` | Source/destination accounts and lots, units, requested/approved actors, approved terms treatment, reason and state. Nothing executes without explicit admin approval; linked outgoing/incoming ledger entries commit together. |
| `balance_notification_events` | Account, low/zero threshold version, balance-transition identifier, queued notice ID and outcome. Notices link to explicit purchase; repeated balance reads do not repeatedly send them. |
| `replacement_cases`, `replacement_decisions` | Original delivery/debit, requested reason, evidence, review state, reviewer, decision and policy version. Approved fraud/spam/invalid-contact/incorrect duplicate decisions restore one original credit once. |
| `financial_exceptions` | Legally required refund, provider dispute or confirmed obligation; original order/payment/lot references, amount/units, review evidence, approved action and settlement state. Not a general customer cancellation/refund entitlement. |

### Credit and payment rules

- A submitted order, redirect to a success page or unverified webhook does not fund credits. Confirm the settled payment state and exact customer/order/amount/currency/mode with the provider. Bind one payment to one order and one lot grant.
- Check licensing before accepting the purchase and immediately before the approved charge/checkout attempt. If a delayed payment confirms after eligibility has lapsed, preserve paid value in its lot but keep receipt eligibility blocked; send the case to reviewed remediation. Never silently discard a paid balance or invent a second charge.
- Availability is reconciled from ledger entries. A cached balance is locked and updated in the same transaction as each entry; it must equal the ledger sum. Delivery and transfer cannot overdraw a lot/account.
- Credits do not expire when the market is paused, a license expires, a member pauses, or pricing changes. They remain unusable for allocation while the applicable eligibility blocker exists.
- Preserve each lot's purchase terms and role. Proposed consumption order is oldest usable funded lot first, with a deterministic tie-breaker. Confirm this operational choice. A dual-role user cannot buy cheaper Realtor credits and consume them as a lender through an unreviewed role change; retain lot role/terms and require an approved transition procedure.
- Replacement returns the consumed unit to the original DMA/lot terms. It does not create a cash refund, change the round-robin owner, retroactively remove history or sell the buyer again. Unique original-debit linkage prevents duplicate restorations; nonresponse/missed call alone is not an approved reason.
- Transfers require approved source/destination and treatment of existing purchased terms. Until the transfer procedure is approved, expose a review request only, not executable movement.
- Ordinary purchases are nonrefundable under Richard's stated policy, subject to applicable law. Handle a required refund/dispute through the exception workflow. Any reversal of unspent credits is bounded by available units; already-delivered value becomes a separately reviewed financial exposure, not a silent rewrite of deliveries or an automatic charge. Preserve the provider outcome and suspend further spending if needed.
- No scheduled debit, auto top-up, implicit card reuse or automatic credit renewal exists. A saved provider customer ID does not constitute customer approval of a new purchase.

## 6. Buyer identity, replay protection and ownership episodes

### Separate records for three different kinds of repetition

| Proposed table | Purpose and fields |
| --- | --- |
| `buyer_identities` | Private canonical buyer ID and status. No public cross-customer buyer search. |
| `buyer_identity_keys` | Buyer, normalized contact-key type, keyed digest/key version, verification/source confidence and first/last observation. Restricted lookup; do not expose enumerable plain hashes. Unique accepted identity key mapping, with explicit conflict review. |
| `buyer_contact_records` | Buyer, minimally necessary contact values, provenance, verification, retention/access classification and version. Restricted PII store; returned only through episode-specific permission checks. |
| `identity_resolution_events` | Inquiry, candidate/result, confidence/reason, source and reviewed merges/splits. A shared/recycled phone or conflicting email/phone pair must not silently merge unrelated people. |
| `inbound_events` | Provider/account/mode, channel, stable event key, digest, provider object reference, occurred/received times, processing state. Permanent transport replay defense while retained. |
| `buyer_inquiries` | Inbound event/form source, buyer resolution, buying market/jurisdiction resolution and evidence, contact/consent references, qualification state, hold reason and source time. One accepted inquiry per canonical source event. |
| `buyer_consents`, `consent_events` | Buyer/contact/channel, purpose, recipient/disclosure scope, exact wording version, evidence/source, granted/revoked times. Preserve withdrawal history; no inferred blanket permission. |
| `ownership_episodes` | Buyer, `lead_id`, DMA, buying jurisdiction, paying owner user, owner-role snapshot, original assignment time, duplicate protection end, market-policy/terms snapshots, delivery ID, origin (`paid`, `legacy_preserved`, `approved_correction`). Owner/terms are historical facts; normal workflow cannot rewrite them. |
| `episode_inquiries` | Inquiry-to-episode link, association reason (`initial_delivery`, `protected_repeat`, `legacy_mapping`) and timestamp. Multiple calls/texts/forms can belong to one episode. |
| `lead_deliveries` | Episode, allocated inquiry, owner/enrollment, qualifying license evidence, consumed lot/debit, qualification evidence, round-robin decision ID and status. Unique episode and original inquiry for a paid delivery; exactly one ledger debit. |
| `market_rotation_state`, `rotation_decisions` | Market sequence/cursor plus immutable decision record: candidate/selected enrollment, policy version, eligibility versions, skip/hold reason codes and resulting delivery. No buyer details in generic operator logs. |
| `allocation_holds` | Inquiry, reason, first/next review time, current resolution and actor history. Reasons include unknown DMA/jurisdiction, identity conflict, unverified consent/contact, closed hours, no funded eligible customer, provider uncertainty and retained-owner eligibility exception. |
| `ownership_correction_events` | Exceptional admin-only correction with old/new owner, reason, evidence, permitted financial effect, approver and operation key. Normal miss/pause/zero-balance events cannot enter this path. |

### Replay is not the 30-day duplicate window

An old webhook retried after 31 days is still the same transport event and must never become a new sale. Unique provider-event/request keys and digest checks handle that permanently while records are retained. A Twilio Call SID identifies a call, not every status callback: callback identity also includes event type/sequence or an approved canonical callback fingerprint. Store the call once, retain valid state transitions, reject conflicting replays and avoid regressing state on out-of-order callbacks.

Buyer identity handles genuinely different inquiries. Normalize phone numbers with explicit country context and email conservatively; do not remove meaningful email characters or assume a phone belongs to one person forever. Exact, adequately verified identity evidence can resolve automatically; conflicting candidates remain held. The identity merge transaction must inspect existing episodes and charged deliveries, preserving all owner records and opening a duplicate/replacement review where necessary.

For a resolved buyer within the original protection interval, attach the new inquiry to that episode, retain its owner and do not debit another credit or advance rotation. The proposed default protection scope is the canonical buyer across channels, not per provider or form. If a repeat names a different DMA or jurisdiction that the retained owner cannot serve, hold it for a scope/permission resolution rather than charging a second customer. Richard must confirm the cross-market duplicate procedure.

Use a half-open interval `[assigned_at, duplicate_protection_until)` and freeze the chosen duration/policy on the episode. Admin changes apply prospectively unless an explicitly reviewed migration says otherwise. At the exact boundary, a genuinely new inquiry can be assessed for a new episode. No timer automatically resells the buyer. Processing an old delayed callback cannot reset its first occurrence time or bypass replay checks.

An episode's prior owner continues to see that episode's authorized history after its protection interval ends. A later episode's new owner sees only the newly authorized episode data: never the prior owner's private notes, balance or historical conversation transcript. Buyer-level identity resolution is internal; member reads are episode-scoped.

### Allocation transaction

1. Accept/validate the source event once, resolve a genuine buyer, buying DMA/jurisdiction and contact/consent qualification. Hold non-buyer legacy inquiry types outside the buyer-credit pool.
2. Serialize identity resolution and the buyer's episode decision. Check permanent replay keys before considering the duplicate window.
3. If within protection, associate with the retained owner. Pause/zero credits cannot cause reassignment or another debit. A suspended/unlicensed retained owner produces a controlled hold for new communication/receipt, not a sale to another customer.
4. For a qualifying new paid episode, lock that DMA's rotation state. Select from a single deterministic order across lender and Realtor enrollments, rechecking role, license scope, pause/suspension and usable funded credits under lock.
5. Lock the selected enrollment/account/lot. Write episode, delivery, one debit, access provenance, rotation decision and communication/notification outbox atomically. Update account/rotation projections in that same commit. Commit before any provider request.
6. If no customer qualifies or credits run out, hold the inquiry securely. No negative credit, second owner or fallback sale outside the policy. A later funding event can make a held inquiry eligible for reviewed processing without bypassing qualification/hours/identity checks.

Proposed fairness uses a stable cyclic order and persistent cursor, matching the local planner, with one slot per customer/DMA. The exact insertion/rejoin behavior for new or resumed customers remains a product decision; role price and balance size must not silently weight the unified pool. Do not use `SKIP LOCKED` to skip otherwise eligible customers in a way that changes fairness; serialize the short allocation decision per DMA. Queue workers may use bounded job claims independently.

## 7. My Realtors and free handoffs

| Proposed table | Purpose and constraints |
| --- | --- |
| `preferred_realtors` | Lender owner, registered Realtor ID or unresolved contact/invitation reference, label/provenance, added/archived time. Unique active registered pair. Saving a preference grants no buyer data access. |
| `preferred_realtor_invitations` | Lender, target contact, token digest, free-registration purpose, expiry/revocation/acceptance state. Recipient identity must match verified acceptance rules. No required match record and no automatic outbound invitation. |
| `lead_realtor_assignments` | Episode, assigning lender, receiving Realtor, start/end times, license evidence, permission basis and assignment reason. One current free assignee per episode; history remains append-only with close/replacement events. |
| `lead_participant_permissions` | Episode, member, relationship (`paying_owner`, `free_realtor_assignee`, exceptional admin access), data/communication scopes, evidence, valid/revoked times and source operation. No permission inferred merely from preferred-list membership. |
| `lead_assignment_events` | Episode, actor, old/new assignee, reason, operation key and timestamp. No linked credit debit for a free handoff. |

The caller must be the current lender owner of the episode. The recipient must be a registered appropriately verified Realtor, but need not have credits, a paid enrollment or an accepted `matches` row. Unregistered invitees receive no private lead payload before verified account/role/license resolution. Realtor paying owners manage their own purchased episodes; do not assume an additional delegation product for them without a decision.

Direct assignment preserves the lender's owner ID, ownership protection clock, delivery debit and access. Replacing/removing the assignee revokes that assignment's permissions on the next authorized read, while retaining audit history. Removing someone from My Realtors should not silently unassign an existing lead; use a separate explicit assignment action. Preserve other lawful grants only after reconciliation rather than deleting them indiscriminately.

Expose an owner-scoped projection of previously used Realtors from assignment history so the LO can select them easily alongside saved preferences. A historical selection shortcut does not recreate a match or restore old permissions; recheck current role, license, publication/contact visibility and assignment authorization before displaying or assigning a recipient. No duplicate relationship authority is needed just for a recent-agents list.

## 8. Twilio, market hours and communication queues

| Proposed table | Purpose and fields |
| --- | --- |
| `market_phone_numbers` | Render-controlled provider number reference, E.164 number, DMA, purpose/capabilities, provisioned/retired interval and verified mapping. Number identifies the campaign market, not conclusive evidence of the buyer's buying market. |
| `communication_threads` | Episode, channel and scoped contact endpoints. Threads retain an explicit episode association; never join a new episode to old private history solely because the phone matches. |
| `call_sessions`, `call_events` | Unique provider/account/mode Call SID, incoming number, buyer inquiry, episode/owner when resolved, routing attempt, 30-second timeout policy, answer/voicemail/missed outcome and event history. |
| `text_messages`, `communication_events` | Provider message identity, thread/episode, direction, permitted minimal body/attachment reference, status transitions and relevant consent evidence. Member history is role/episode scoped. |
| `communication_outbox` | Unique operation key, episode/current permitted recipient, channel/purpose/template version, market/time-zone policy, earliest send time, state, attempt/lease/version, provider reference and outcome. Payload generated using the current permission context, not blindly replayed stale PII. |
| `communication_suppressions` | Buyer/contact/professional endpoint, channel/purpose, reason, effective time and source such as opt-out or invalid destination. Rechecked at dispatch. |
| `communication_exceptions` | Unknown market, failed/uncertain delivery, invalid endpoint or retained-owner suspension cases and resolution history. An operational exception queue, not a manual call-center/appointment product. |

During open hours, a uniquely assigned live call routes only to that owner with the approved 30-second answer window and automated voicemail/missed-call handling. A missed call keeps its billable owner. Queue the required owner SMS with buyer name when available and phone number exactly once, checking the verified owner destination and permission to disclose. During open hours it is immediate; closed-hour SMS waits until reopening. Generic browser push remains free of buyer names/contact data.

The assigned customer is responsible for missed-call follow-up. Ordinary missed calls are not staff follow-up assignments or a manual call-center workflow. Keep technical communication exceptions separate from that customer responsibility. Administrative suspensions record fraud, misconduct or compliance reasons and supporting audit evidence.

All outbound call/text attempts recheck market-local open hours, exceptions, consent/suppression, recipient permission, retained assignment, current applicable license status and security restrictions immediately before dispatch. New-lead purchase/rotation eligibility is a separate check: zero credits after a delivery debit, or pausing new leads, must not block permitted communications or missed-call notifications for an existing owned lead. A license/security restriction can hold unsafe dispatch while preserving that owner. If closed, reschedule to the next allowed local opening using IANA time-zone rules, including daylight-saving changes. Do not store a fixed UTC offset. An unknown buying market must be identified before assignment; if its lawful hours cannot be determined, hold outbound communication rather than infer location from area code.

**After-hours form allocation is unresolved.** Richard requires 24/7 form capture and no after-hours live routing/texting; that does not clearly decide whether a new form may debit a credit and allocate silently overnight. Persist the inquiry regardless. Proposed policy field `after_hours_form_allocation` starts `unresolved`; no new overnight paid allocation is enabled until Aaron/Richard chooses `allocate_without_outreach` or `defer_until_open`. Protected-repeat association and history capture may happen without creating a new charge or outbound contact.

Twilio webhook authentication and number/account mapping are validated by the server before recording trusted events. Provider calls happen outside database locks using an outbox. Timeout/unknown provider acceptance is not equivalent to failure; reconcile before retrying an operation that could duplicate a text/call. Retain only approved recording/voicemail/transcript data, with explicit storage access and retention rules. Recording policy and precise contact rules require review before activation.

## 9. Optional paid HighLevel and approved marketing

### HighLevel add-on

Propose `addon_offer_versions`, `addon_orders`, `addon_entitlements` and `addon_activation_events`. An immutable offer records the price and service terms; an approved paid order enables only its add-on entitlement. One-time versus recurring commercial terms are still a decision, not a reason to silently activate recurring billing.

An activation request references both admin approval and confirmed payment/entitlement. Extend the existing provisioning claim to require that entitlement and bind its version. Preserve uncertain-outcome/reconciliation controls and existing location mappings. Provisioning or a CRM synchronization event never creates Render credits, changes paid ownership, joins the round-robin pool or owns Twilio routing. No free-registration/standard-lead path queues HighLevel.

### Capacity and marketing approvals

| Proposed table | Purpose and constraints |
| --- | --- |
| `market_capacity_snapshots` | DMA, computed time, enrollment/license/balance/policy versions, funded eligible credit count, coverage scope and stale-after time. Derived from both roles with each credit counted once. No PII in campaign-facing aggregate. |
| `marketing_campaigns` | Channel/platform, objective (`buyer_dma` or `professional_acquisition`), DMA where applicable, provider/account/mode reference, desired/observed state and explicit admin override. Nationwide professional acquisition is distinct from buyer-delivery campaigns. |
| `marketing_plan_versions` | Targeting, acquisition-cost targets, budget/time window, maximum spend, per-platform limits, permitted content/creative references and policy version. Immutable approved revision. |
| `marketing_approvals` | Actor, exact plan/content revision digest, scope, amount/window limits, approved/revoked time and reason. Approval does not extend to later AI edits or another platform/account. |
| `marketing_content_versions` | Facebook/Instagram/TikTok/YouTube/Google asset/copy variants, generation provenance, review state and approved publication scope. |
| `marketing_execution_jobs`, `marketing_spend_events` | Approved revision, idempotency key, limit reservations, provider request/outcome/reconciliation, observed spend and audit. Unknown publish/create outcomes require reconciliation, not blind duplicate execution. |

Buyer campaign capacity is the sum of usable funded credits belonging to eligible, unpaused, unsuspended, appropriately licensed enrollments across both roles. Exclude unfunded orders, suspended/expired-scope accounts and credits unusable under their lot terms. If a market permits partial licensed coverage, campaign targeting and capacity must reflect that coverage; do not count one credit twice across jurisdictions or advertise uncovered segments.

Do not start buyer acquisition speculatively in an unfunded DMA. Approved budgets and content are necessary controls, not substitutes for paid demand. Nationwide professional recruitment is a separate objective and must not be mistaken for funded buyer-market capacity.

A zero-capacity transition requests campaign pause. Positive capacity requests resume only if current content/campaign approval, budget, acquisition-cost limits and spending ceilings still allow it and no admin override forbids it. Stale/failed capacity or spending reconciliation defaults to no new automated activation. Provider pause is eventually observed, not a guarantee that no more ad clicks/leads will arrive. Late inquiries enter the secured hold queue and are not oversold.

AI analysis can write recommendations/drafts, not approvals. Routine execution can operate inside an explicit approved envelope; changed targeting, content, limits or expired/revoked approval requires renewed approval as defined by policy. Per-provider spend limitations must be verified before activation; the internal ledger cannot guarantee an external ad platform's instantaneous spend cutoff.

## 10. Transaction, concurrency and idempotency requirements

### Lock discipline

Use short database transactions, stable lock ordering and unique constraints as independent backstops. No provider network request, AI generation or user interaction while holding database locks. PostgreSQL documents both row/advisory locks and deadlock risks; the implementation must test competing operations rather than assume a lock statement alone is sufficient. [PostgreSQL locking](https://www.postgresql.org/docs/current/explicit-locking.html)

Proposed global ordering for multi-entity commands: identity-key/buyer guards (sorted when several), DMA policy/rotation guards (sorted), affected professional eligibility guards (sorted), enrollments, credit accounts/lots, then episode/order/job rows. Commands can skip unused levels but cannot later acquire an earlier level. License/role/pause/admin-suspension writers use the same relevant guards so an allocation cannot commit using a concurrently revoked permission. Review and adjust this ordering against actual SQL before implementation.

| Operation | Atomic outcome and idempotency boundary |
| --- | --- |
| Approve purchase | Validate current license/scope and versioned offer; snapshot immutable terms/quantity/amount and explicit customer approval once per customer request key. Same key with changed payload fails. |
| Fund order | Acquire all relevant guards in the global order above, including credit account/lot guards before the order row; verify payment reference/amount/mode; insert one lot/grant and payment outcome; update balance; enqueue a capacity/notice event. Unique funding reference prevents doubled credits. |
| New buyer delivery | Lock identity/episode decision and DMA rotation, recheck selected enrollment/license/credit, create episode + delivery + `-1` entry + permissions + outbox + cursor advance in one commit. Failure rolls back all. |
| Protected repeat | Lock buyer/episode, associate new inquiry once; keep owner/debit/cursor unchanged. Replay keys remain effective even after the duplicate window. |
| Free Realtor assignment | Acquire relevant eligibility guards before the episode row, following the global order above; confirm lender owner and verified recipient, close previous assignment permissions and create new ones + audit. No ledger write. |
| Replacement | Lock original debit/case/account/lot under the common ordering; approve supported reason; insert one linked `+1` entry and audit. Unique replacement-per-original-debit enforces exactly one restoration. |
| Transfer | Require approved decision; lock both DMA/account/lot sets in sorted order; debit source and credit destination with preserved approved terms in one transaction. No partial movement. |
| Pause or suspension | Update state/version and outbox/capacity invalidation atomically; never change existing buyer ownership or refund credits merely because of the state change. |
| Dispatch | Claim bounded job with lease/version; recheck current hours, permission and approval before provider call; record provider outcome with the same operation identity. Ambiguous results become uncertain/reconciliation states. |

Constraint plan: unique enrollment per member/DMA; unique source event; unique order funding; unique delivery debit/episode; unique replacement of an original debit; scoped provider reference uniqueness; one active free assignee; nonoverlapping protected ownership intervals for a canonical buyer where the approved duplicate-scope policy requires it. Use foreign keys for source relationships and row checks for local numeric/state validity. Cross-row balance, license and fairness predicates belong in locked transactional logic, not a `CHECK` that queries other rows. [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)

An exclusion constraint on buyer protection intervals can provide a second defense against overlapping active windows after the duplicate-scope rule is confirmed. Identity merges must resolve or explicitly flag historical conflicts before enforcing it; do not delete conflicting history to make migration pass.

## 11. Access control and API boundary

| Actor | Allowed data/actions |
| --- | --- |
| Anonymous visitor | Approved public content and protected form submission through the server. No direct buyer, ledger, enrollment or provider-table access. |
| Registered unverified member | Own profile/onboarding and credential submission status; free registration. Cannot approve their own role/license, buy or receive leads. |
| Eligible paying customer | Own enrollments, orders, DMA balances/ledger and authorized owned episodes; explicit purchase/pause/resume and allowed workflow actions. No other customer's balances, turns, contacts or license evidence. |
| Free Realtor assignee | Only currently assigned episodes and explicitly authorized data/actions. No owner's credit/payment data and no paid-owner mutation rights. |
| Lender | Same paying-customer rights plus own My Realtors and direct free assignment of lender-owned episodes. A preferred agent record alone grants no lead access. |
| MFA administrator | Scoped review/operations with current database role checks, actor/reason/evidence and append-only audit. No blanket private-note/message access inferred from being admin. |
| Integration worker | Narrow service-only operations for verified event intake, payment settlement, allocation/outbox execution and reconciliation. Browser tokens cannot invoke them. Each job binds its target/context; workers cannot accept arbitrary browser owner/amount claims. |
| AI marketing process | Minimized aggregate analytics and draft/recommendation writes. No buyer export, arbitrary spending, approval or ownership/balance authority. |

Enable RLS on exposed tables and use explicit privileges; RLS and grants solve different access layers. Restrict private schemas as defense in depth and return only needed fields through authorized projections. Member authorization uses `auth.uid()` plus current role/ownership/permission evidence, not user-editable metadata. If a view is exposed, use invoker semantics where supported and test it under actual caller roles. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)

Prefer invoker functions. Where a tightly scoped private `SECURITY DEFINER` helper is required, set a fixed empty search path, fully qualify objects, explicitly validate the actor or service-only entry path, revoke default `PUBLIC` execution, and grant only intended callers. Reuse the existing MFA assurance boundary; do not weaken it to make new APIs convenient. Update both function grants and RLS together, and test RPCs directly rather than relying on hidden UI controls. [Supabase database functions](https://supabase.com/docs/guides/database/functions)

Broad legacy `lead_access` grants require particular care: preserving a row unchanged can accidentally grant another professional a supposedly exclusive paid buyer. Classify each historic grant by purpose. Preserve legitimate historic access in the legacy episode, but future paid-episode access must derive from its paying owner, current free assignment or an explicitly reviewed exceptional permission. Never grant all previous owners access to a new episode through the canonical buyer ID.

## 12. Proposed migration sequence

These are migration **stages**, not files already created. At implementation time inspect the installed Supabase CLI help and create migration files with the supported migration command; do not rewrite applied migration history. No remote SQL, provider activation or production cutover is authorized by this proposal.

| Stage | Additive change and exit condition |
| --- | --- |
| 0. Inventory and recovery baseline | Authorized backup of source DB/auth mapping/files and the rebuild DB, protected provider mappings/number inventory, schema/version manifest, row counts/checksums, documented restoration and a successful disposable restore rehearsal. Capture a consistent snapshot and plan final delta reconciliation; never put customer exports or credentials into Git. |
| 1. Catalog and policy foundations | Add draft DMA/coverage/policy/credential/enrollment tables, guards, audit and denied-by-default access. No invented market boundaries, verified licenses or prices. New marketplace feature/dispatch switches remain off. |
| 2. Orders and credit accounting | Add versioned offers/terms, explicit approval, orders, payment-event reconciliation, lots, immutable ledger, balance projection and replacement/transfer exceptions. Start with zero real credits; seed only clearly isolated synthetic fixtures. |
| 3. Buyer identity and episode model | Add private identity/consent/ingress, episodes, inquiry associations, delivery and rotation/hold records. Implement/test mixed-role transactions, permanent replays and duplicate-window behavior before exposing live purchase/allocation. |
| 4. Direct Realtor workflow | Add My Realtors and independent free assignments/permissions. Replace assignment/read checks that require `matches.status='accepted'`; retain historical conversation participants and original notes. Test a registered licensed free Realtor with no match and no credits. |
| 5. Communication and add-on adapters | Add Twilio number mapping, call/text history, schedule/outbox/uncertain handling, and paid GHL entitlement gates. Existing live numbers are inventoried, not transferred or repointed by this stage. Use synthetic/sandbox execution only. |
| 6. Capacity and approved marketing | Add aggregate funded-eligible capacity, campaign/content approval revisions, limits, execution and reconciliation. AI has draft-only authority. All live spend/posting switches remain off. |
| 7. Dry-run legacy mapping | Build immutable source-to-target crosswalks. Map each existing lender owner to a `legacy_preserved` episode with its original lead ID/owner, zero new debit and best-supported original time. Map existing Realtor assignee separately; carry useful relationships into My Realtors with provenance. Quarantine uncertain identities, timestamps, consent, licenses and payment obligations for review. |
| 8. Compatibility and reconciliation | Move app/RPC consumers to mixed-role names and episode authorization; compare old/new owner/access/history counts and financial totals. Replace notification/deep-link payloads with episode-scoped references. Remove active territory/matching purchase paths; archive their history without deleting it. Ensure old callable ZIP routes cannot create new marketplace ownership. |
| 9. Controlled cutover preparation | Rehearse final backup, write quiescence/delta capture, idempotent backfill and rollback in isolation. Reconcile again; obtain Richard's final approval, compliant operational rules and explicit activation authorization. DNS/provider changes and live release remain separate actions. |

### Migration reconciliation rules

- `migration_runs`, `migration_crosswalks` and `migration_exceptions` should record source system/table/key, source digest, target IDs, transform version, counts and exception dispositions. Rerunning a transform with the same key/digest is idempotent; changed source records are a reviewed delta, not a duplicate insert.
- Preserve accounts/profile contacts and legitimate buyer/ownership/history records without fabricating license verification, paid status, subscriptions or credits. Original assignment timestamps can be reconstructed from reliable audit evidence; missing/contradictory dates stay flagged. Do not restart every migrated buyer's protection clock on launch day.
- Existing seller/refinance records remain accessible under their approved historical rules; they are not relabeled as paid buyer deliveries.
- Compare counts and distinct IDs for users, leads, source inquiries, owner mappings, assignees, notes, contact permissions, conversations, number/provider mappings and relationship provenance. Compare ledger sums to verified payment evidence. Record unresolved records separately so totals do not hide exclusions.
- Richard's no-paying-customer statement predicts zero opening purchased credits. Any conflicting active subscription, prior payment, promised territory or balance requires a documented disposition. No blanket zeroing of verified obligations and no blanket credit grant from old member/territory counts.
- Archive territory/package/routing history read-only and disable associated writes at cutover. Preserve legacy audit references and legitimate obligations for review; never translate exclusive ZIP coverage into an exclusive DMA.
- A rollback must account for new acknowledged payments and ownership events. Once live financial activity exists, blindly restoring an old snapshot would lose obligations; pause processing, reconcile and use a reviewed forward repair/replay plan. Before any live activity, validate restore plus feature-switch rollback in the rehearsal.

## 13. Synthetic acceptance requirements

1. **Mixed pool:** licensed funded lender A, Realtor B and lender C receive qualifying buyers A/B/C/A in deterministic order; role price differences do not weight the pool. A dual-role user receives one slot.
2. **Purchase permission:** free/verified registration alone grants no credits. Unverified, expired, suspended or out-of-scope licenses fail purchase and receipt. A license revoked concurrently with purchase/allocation cannot slip through a stale projection.
3. **Explicit funding:** one approved test order produces one payment confirmation/lot/grant. Repeated or conflicting provider events cannot double it. Price changes do not alter old terms. No action or scheduler auto-charges at low/zero balance.
4. **Exhaustion/concurrency:** two simultaneous deliveries with one remaining credit create one paid owner/debit and one held inquiry. Funding restores eligibility only when not paused/suspended and license scope is valid. Balances reconcile to immutable entries.
5. **Duplicate versus replay:** fresh form/call/text inquiries within the 30-day period associate to the original episode with one total debit. A replay of an old event after day 30 is still ignored. A truly new eligible inquiry after the boundary may start a new owner/charge; prior private history is not disclosed.
6. **Pause and missed call:** a paused or exhausted owner retains protected-repeat ownership. Missing the 30-second call answer window creates voicemail/missed state and one permitted owner notification, with no reroute or refund solely for nonresponse.
7. **Time zones:** different DMA zones, daylight-saving transitions, exact 09:00/19:00 boundaries and admin exceptions yield correct dispatch times. After-hours texts wait; forms persist. Unknown DMA remains unassigned. Unresolved after-hours form-allocation policy does not debit overnight.
8. **Free handoff:** lender assigns a licensed registered Realtor without a match or credits; lender stays owner, recipient sees only authorized episode data, ledger is unchanged, and replacement/removal preserves history and revokes current assignee access correctly.
9. **Replacement/exception:** supported verified invalid/duplicate delivery restores exactly one original-lot DMA credit. Repeated approvals cannot add more; nonresponse alone is rejected. Any lawful cash exception has separate approved financial evidence.
10. **Permissions:** anonymous/other-member/old-owner/free-assignee requests cannot read unrelated identity, contact, ledger, license evidence or episode history. Direct RPC calls obey the same rules. Admin action requires current role/MFA and reasons.
11. **Optional GHL:** signup, funded leads and standard communications never provision GHL. Only a confirmed approved paid add-on can claim provisioning; uncertain results require reconciliation. GHL events cannot change Render owner/balance.
12. **Marketing:** combined eligible funded credits include both roles, exclude paused/suspended/expired/unfunded accounts, and cannot be double-counted across scope. Zero capacity pauses; returned capacity does not override manual pause, stale approvals or spend limits. Late inquiries are held without overselling.
13. **Migration:** repeated synthetic backfills preserve IDs/owners/history and mint no credits. Deliberate source conflicts and unexpected paid obligations appear in the reconciliation report. Restore rehearsal succeeds before release approval.

## 14. Decisions and verified inputs still required

- Launch DMAs and approved authoritative coverage/data-use source; rules for ZIP ambiguity, buyers naming several markets, cross-state license scope and DMAs spanning time zones. The existing approximate postal centroid table is for directory search, not authority for DMA rights or license coverage.
- License types, authoritative verification sources, jurisdiction/activity mapping, evidence freshness, review procedure and behavior for later suspension/expiration. Do not fabricate a verified badge from profile text.
- Exact market/role prices, minimum quantities, tax/currency treatment, approved purchase/consent wording, pricing publication rules, role-change handling and any approved transfers. Nonexpiration and no auto recharge are already decided.
- Duplicate identity confidence/merge review, cross-market protected repeats, exact new-versus-late inquiry timing, and application of future admin duplicate-window changes. Default is original-assignment-based 30 days, not permanent lifetime exclusivity or sliding renewal.
- After-hours form allocation: silently allocate/debit while suppressing communications, or wait until opening. Form capture remains 24/7 either way.
- Twilio number inventory, DMA number mapping, verified professional destinations, voicemail/recording/transcript policies, opt-out handling, exact schedules and provider-failure procedures. Standard communications are included in lead price; GHL is not required.
- Replacement evidence/reviewer/appeal procedure, administrative financial exceptions, account closure/unspent credit obligations and retention/export/deletion policies. Review applicable pricing/referral, privacy and communications requirements before activation; this schema is not a legal determination.
- Paid GHL offer/service scope, billing period if any, approved activation/cancellation handling and existing location reconciliation.
- Approved ad accounts/target markets, platform content, spending envelopes, acquisition-cost targets, override policy and provider pause/reconciliation behavior. No actual spending or posting is authorized here.
- Final backup inventory, reconciliation sign-off, launch rehearsal and Richard's final approval. No production, legacy-developer contact, DNS, campaign or payment activation follows automatically from adopting this proposal.

## Reference checks

Supabase's changelog was checked for relevant database/API changes while preparing this proposal; no SDK/CLI upgrade is proposed. Verify the installed project PostgreSQL/CLI versions and current documentation again when implementing. [Supabase changelog](https://supabase.com/changelog.md)

The referenced RLS/function/locking/constraint documentation informs implementation safeguards only. Richard's decisions and the inspected repository define the product model; table names, lock ordering, rejoin behavior and migration stages above remain reviewable engineering proposals.
