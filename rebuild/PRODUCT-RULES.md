# Render buyer marketplace: confirmed product rules

Updated December 5, 2026 from Richard's **consolidated master email and subsequent final eight answers**. The final eight answers supersede any conflict, including the earlier license-verification requirement, unset prices and unresolved overnight allocation. This document translates the combined decisions into build requirements and supersedes conflicting historical briefs, screenshots, proposals and legacy behavior. Both originals are retained privately in the local handoff; earlier messages remain historical evidence. These are requirements; implementation status is tracked separately in [BUILD-STATUS.md](BUILD-STATUS.md).

## Product and permissions

The public website design is approved. Development now focuses on the member application, administration and phone experience. Keep the public website separate from the signed-in workspace.

Both loan officers and Realtors can be paying buyer-lead customers. Registration is free. The application uses `lender` internally for a loan officer. Do not confuse a paying Realtor who owns a lead with a Realtor receiving a free handoff from a loan officer.

Render owns the authoritative records of purchases, credits, buyer ownership, routing and history. Provider dashboards and CRM copies cannot override these records.

## 1. Qualification and replacement

A billable buyer must be a genuine prospective homebuyer with valid contact information, appropriate consent and an identifiable buying market. Preapproval and immediate purchase intent are not required. Nonresponse alone does not make a lead invalid.

Customers have seven days to request a replacement with supporting evidence of fraud, spam, invalid contact information or an incorrectly billed duplicate. An administrator decides; no credit is restored automatically. Record the evidence, reviewer, decision, reason and original debit, and prevent repeated restoration for the same charge. Target resolution is two business days, not an automatic approval or denial deadline. Richard has final authority on appeals and credit-transfer exceptions. A replacement credit and a monetary refund are different operations. The precise request-clock anchor and business-day calendar are implementation details to document for approval before enforcing a cutoff.

Buyer-supplied fields are evidence, not permission for the public client to declare itself qualified. Trusted verification and a recorded qualification decision precede a debit.

## 2. Markets and exclusive ownership

- Launch nationwide wherever prepaid leads are sold in administrator-activated DMA markets. Do not restrict the product to Charlotte or Columbia. Administrators control boundaries, market activation and IANA time zones, including a chosen zone for cross-zone markets. Configuration and funded demand control actual activation; nationwide scope does not automatically enable every market or campaign.
- No territories, City Partner territorial rights or exclusive ZIP products.
- ZIP codes help identify a buying market; they confer no ownership rights.
- Identify the buyer's intended purchasing market before assignment. Caller area code, present GPS location and professional home address do not establish it.
- Maintain one shared, stable round-robin pool of eligible funded loan officers and Realtors in each DMA. Both roles receive the same lead quality. Purchase price changes neither rotation priority nor lead quality and does not create a separate pool.
- Sell each qualifying inquiry episode once to one paying owner. Never broadcast or simultaneously offer it to multiple customers.
- Hold inquiries securely when a market, identity or eligible funded recipient cannot be established. Advertising delay does not permit overselling.

## 3. Repeat inquiries and event retries

Repeat calls, texts and forms from the same buyer within 30 elapsed days of the original assignment stay with the original owner without another credit deduction or rotation advance. Repeated contact does not restart that window. Administrators can configure its length.

After the window, a **new inquiry** may qualify for another paid assignment and enter rotation. Preserve the original episode and its owner instead of overwriting history. Replaying the same provider event or inquiry is never a new purchase opportunity, including after the window has ended.

Use a trusted cross-channel buyer identity; a matching name or shared household phone is not sufficient proof. Ambiguous identities require resolution before new paid assignment. Changed buying markets inside the protection window need a safe review when the existing owner is not appropriately licensed; do not automatically expose the lead to another owner.

Thirty elapsed days means 30 × 24 hours. Snapshot the duration and expiry when the assignment is made; future administrator setting changes apply only to new assignments. At the exact expiry instant, a genuinely new inquiry may qualify for another episode. Admin reviews changed-market eligibility, shared phone numbers and other ambiguous identities; do not automatically resell a protected lead.

## 4. Purchases and balances

- Prepaid credits belong to a specific DMA and do not expire. No mandatory subscription.
- Initial prices are **$49 per LO lead** and **$34 per Realtor lead**, with a **$500 minimum purchase measured in dollars**. Administrators can edit prices, minimums and market-specific settings without code changes. Realtor pricing remains lower than LO pricing for comparable offers.
- Preserve every dollar of prepaid value, including amounts that do not buy a whole lead. Do not round a $500 purchase down and discard the remainder, round it up into an unapproved larger charge, or represent a fractional lead as deliverable. Dollar balance and deliverable lead capacity are distinct.
- Snapshot the approved price, quantity, role, market and terms on each purchase. Later catalog changes must not rewrite purchased terms.
- Every purchase requires explicit customer approval. No automatic replenishment, saved-card background charges or automatic credit purchases.
- Fund a purchase only after trusted payment verification. A browser success page, payment initiation or a duplicate webhook cannot grant credits.
- Show purchased, used, restored, transferred and remaining prepaid value, applicable purchased prices and deliverable lead capacity with an auditable ledger. One qualifying unique assignment consumes one lead at its purchased terms atomically with ownership and rotation. The durable accounting design below still needs approval before activation.
- Transfers require an administrator's explicit approval and recorded reason. Purchases are nonrefundable subject to applicable law and verified bad-lead replacement.
- Alert at a remaining dollar balance of **$50 or less**, and again at **zero**. Notices provide a link to approve another purchase; they cannot purchase on the customer's behalf. Deduplicate notice events and distinguish positive residual value from enough funds for another whole lead. A positive balance below the applicable lead price is preserved but cannot fund a new allocation.

### Accounting decision requiring approval

Richard expressly requires residual value preservation and approval of accounting implementation choices. The proposed approach is an immutable purchase lot holding cents, its purchased role/DMA/unit price and terms; each lead deducts that lot's preserved price. At the initial prices:

- A $500 LO purchase supports 10 leads at $49, leaving **$10**.
- A $500 Realtor purchase supports 14 leads at $34, leaving **$24**.

An alternative is whole-lead credits plus a separate residual-value ledger. Both designs must reconcile to the full purchase. We recommend the cent-based lot approach for one auditable balance, but Richard has not approved it yet. Combining residuals across later purchases at different prices, consumption order, role changes and approved transfers require an explicit preserved-terms rule. Do not silently reprice an old lot or promise its residual buys a fraction of a future lead. Implement pure previews/tests while the financial migration and activation remain gated on the accounting decision.

## 5. Professional registration and eligibility

Simplify onboarding using **self-reported information plus an attestation** that the professional is authorized to serve the selected markets. This supersedes routine manual license verification and annual rechecks.

- Realtors provide a license number and state.
- Mortgage professionals provide an NMLS ID and identify whether they are state-licensed or employed by a federally chartered bank and exempt from state licensing, as applicable. A federal-bank selection does not remove the NMLS-ID requirement.
- Preserve the attestation wording/version, acceptance time, selected markets and professional declarations. These are self-reports, not a verified-license badge or a legal determination of exemption.
- The same registration information and attestation requirements apply to Realtors receiving free handoffs.
- Professionals are responsible for their authorization and required advertising disclosures. Flag implementation-specific legally required verification before activation; do not invent a routine manual verification program or treat the attestation as overriding a known restriction.

New paid allocation requires an active market/enrollment, eligible professional role, complete required declarations and market attestation, sufficient usable prepaid value for a whole lead, and an unpaused, unsuspended account. No new allocation may overdraw a balance. An approved funded purchase restores financial eligibility unless paused, suspended or otherwise restricted. Customers can pause/resume; administrators can suspend for fraud, misconduct or compliance violations with a recorded reason.

Pausing or exhausting usable funds does not relinquish existing assignments or cause a second debit on a protected repeat. Admin reviews changed-market eligibility and known authorization/security restrictions, preserving ownership and holding unsafe delivery rather than silently rerouting it.

## 6. Calls, texts and forms

Offer forms, calls and texts; texting is an additional option. Forms accept inquiries 24/7. Phone/text operating hours default to 9:00 AM inclusive through 7:00 PM exclusive **in the market's IANA time zone**, with administrator-controlled hours subject to contact/consent requirements.

Outside those hours, direct website visitors to forms, capture incoming activity, queue notifications until the next opening, and perform no live transfer or outbound texting. Capture unresolved markets without assigning them. No manual call center or appointment scheduling is required.

Integrate Richard's existing Twilio account directly, independently of GHL. Select numbers from his existing inventory as markets activate. Admin approves market-number mappings and call, voicemail, text and consent wording; Richard retains final approval. Arrange access securely and separately. Exact inventory and mappings are deferred until needed, not blockers to development. Transfer exclusively to the assigned customer with a 30-second answer window, then automated voicemail/missed-call handling.

A missed call remains billable and exclusive. Text the assigned paying customer the buyer's phone number and name when available, as soon as permitted by operating hours and consent. **That customer is responsible for follow-up.** Never move a lead to a second paying customer merely because the call was missed. Persist communication history and delivery failures without reassigning or duplicating a charge. Technical delivery failures can enter an operational review queue; an ordinary missed call does not create a manual call-center obligation for Render.

Qualifying overnight forms **assign immediately and deduct the applicable purchased lead value** under the same ownership, identity, eligibility and balance checks. Hold outgoing text notifications until **9 AM in the configured market time zone** (or a later approved opening/consent restriction). Do not delay allocation merely because it is after hours. Unknown market/identity, insufficient funds or other unresolved eligibility still cause a hold. Protected repeats never create another debit.

## 7. My Realtors and direct handoff

Remove mandatory matching from lead assignment. A loan officer can save preferred agents under **My Realtors**, search the professional directory, invite free registration and directly choose a Realtor. Previously used agents must be easy to find and select again. Reuse assignment history for that shortcut without implying an active match, granting access or automatically assigning the agent.

The loan officer remains the paying owner and retains visibility. The selected Realtor receives the handoff for free, with no second debit even if that Realtor also buys leads independently. Preserve handoff history and enforce access/contact permissions. A change of assigned Realtor revokes the prior handoff's access unless independently authorized; it does not rewrite the paying owner.

Do not loosen private messaging or contact-disclosure permissions merely to remove the old accepted-match prerequisite. Define a specific handoff permission and valid recipient checks. Inviting an unregistered Realtor must not leak buyer information in the invitation.

## 8. GoHighLevel and communication ownership

GHL is not included with free registration or standard lead purchases. It is an optional paid add-on. Build integration capability without delaying launch; package, price and cancellation terms are deliberately deferred for admin approval. No activation or charge without explicit customer approval. Provisioning, access, synchronization, cancellation and uncertain provider outcomes need recorded states. Canceling GHL preserves Render access, leads, balances, ownership and lead history. GHL-specific retention, export and cancellation effects require later approval; do not infer provider-side deletion or retention.

Render's native dashboard provides lead management, credit balances and Realtor assignments and remains usable without GHL. Twilio standard communications are included in lead pricing. Do not duplicate follow-up from both Render and a CRM workflow. Keep credentials in server-side secret storage.

## 9. Advertising and AI marketing

Richard already controls Google Ads. Separate buyer campaigns by DMA, nationwide wherever markets are activated and prepaid demand exists; no fixed Charlotte/Columbia launch-city restriction. Compute capacity from combined available credits of all currently eligible loan officers **and** Realtors, accounting for reservations, pending allocation and freshness. Pause acquisition at zero capacity and resume when funded demand returns, subject to administrator budgets, acquisition-cost targets, spending limits and overrides.

The initial acquisition-cost target is **$25 per lead**, adjustable by admin when needed. Realtor acquisition cost must remain **strictly below the applicable Realtor selling price** ($34 initially) and must not exceed the separately stated **$35 ceiling**. The $35 ceiling is not permission to spend $35 against a $34 sale. With mixed-role capacity, conservatively use applicable purchased terms until an approved allocation of acquisition costs resolves differing price lots. Budgets are admin-controlled and driven by funded demand, not fixed launch-city budgets.

Buyer acquisition follows existing funded demand; do not generate paid buyer traffic speculatively in an unfunded market. An administrator's budget approval does not itself create available credits or allow overselling. Nationwide professional recruitment is a separate marketing objective.

Late-arriving leads and failed/slow advertising API calls must never force a debit beyond authorized credits. Hold excess inquiries securely; flag failures. AI monitors and recommends improvements.

The AI marketing center supports Facebook, Instagram, TikTok, YouTube and Google Ads: content, graphics, advertisements, short videos, professional recruitment, buyer acquisition and performance/market analysis. Administrators approve campaigns, content and spend limits before routine automation. Platform permissions and supported API capabilities must be verified before integration.

## 10. Migration and launch

Preserve member accounts, buyer leads, contact information, legitimate ownership/history, useful Realtor relationships (mapped to My Realtors), marketing accounts, phone numbers, domains and integrations.

Richard reports no current paying customers. Verify that against the source records and provider evidence. Flag unexpected balances, obligations or agreements for review; never manufacture credits or subscriptions from a member's existence. Retire territory and mandatory-match product features while retaining legitimate historical records.

Require a complete backup, migration reconciliation report, testing and Richard's final launch approval. Aaron prepares reconciliation/testing for Richard's review. Richard reports that the business model has already received compliance review and retains approval of ads, content, spending, legal/privacy/communications decisions and launch readiness. Flag specific implementation issues and any legally required verification before activation; do not assume review of the business model approves every new feature. This document makes no legal-compliance determination.

No production changes, external-developer contact, live publishing or spending is authorized by this specification. Existing activation controls and preview indexing restrictions remain in place.

## Deferred configuration and remaining implementation decisions

All eight follow-up business questions are answered. Do not ask again for launch-city selection, initial prices, routine license-verification policy, replacement window, overnight allocation or duplicate-window behavior.

- **Approval needed for financial implementation:** cent-based immutable purchase lots versus whole-lead credits plus residual ledger; residual combination across prices, consumption order, role changes and transfer treatment. Preserve full dollar value and purchased terms whichever model is approved.
- **Admin configuration when markets activate:** authoritative DMA boundaries/data rights, market activation and selected time zone; existing Twilio inventory/mapping and approved communication wording; campaign mappings, budgets and spend approvals. Nationwide scope is confirmed; do not fabricate geographical data or activate campaigns automatically.
- **Operational details to document:** replacement clock anchor and business-day calendar; identity-review tooling and allowed resolution actions; retention/deletion, legal exceptions and specific implementation compliance findings. Richard has final appeal/transfer authority; admin handles cases.
- **Deferred optional GHL:** offer/package/price, explicit approval/payment terms and provider-specific cancellation/retention. Keep Render independent and accessible after cancellation.

Phone inventory, market mappings, campaign budgets and optional GHL terms are deliberately deferred, **not development blockers**. They become required inputs only for the relevant external activation. These requirements do not authorize production changes or live spending.

## Member and admin screen requirements

These are planned application requirements, not completed screens.

| User | Required experience |
| --- | --- |
| Both paying roles | Their owned leads and communication history, DMA dollar balances, remaining lead capacity, market selection, explicit purchase approval/history, low-balance purchase links and pause/resume. Display the same buyer-lead product with the applicable role price. |
| Loan officer | My Realtors with preferred and previously used agents, directory search, free-registration invitations and direct assignment from an owned lead. Keep ownership and free handoff visibly distinct. |
| Realtor | Clearly distinguish leads they purchased and own from leads an LO assigned to them for free. Show permitted actions and the owning professional; never imply a second charge for a free handoff. |
| Administrator | Market/boundary/time-zone activation, editable market/role prices and minimums, attestation records and specific authorization exceptions, suspensions with reasons, credit and assignment audit, replacement review, communication exceptions, funded campaign capacity and content/spend approvals. Keep routine missed-call follow-up with the assigned customer. |

Retire territory sales and mandatory matching screens through the planned migration. Preserve useful directory, profile, private-message and historical-data access features under their proper permissions.

## Delivery sequence

1. Confirmed rules, proposed schema, pure allocation/hour rules and a synthetic executable demo.
2. Database migrations: market/professional declarations and attestations, price versions, approved orders, residual-preserving immutable prepaid value, buyer identities/episodes, transactional allocation and audit. Test real transactions, RLS, concurrency and replay.
3. Member/admin interfaces: both paying roles, markets/credits/purchases, allocation history, My Realtors and free direct handoff. Retire obsolete territory/matching surfaces.
4. Verified test payments and direct Twilio sandbox flows, hours/voicemail/SMS history, then paid GHL lifecycle and advertising controls. Activation remains separately gated.
5. Phone/PWA/native behavior, device testing, migration rehearsal, provider/compliance review and final approval.

The first sequence item is a foundation, not a claim that payments, routing, UI or native apps are complete.
