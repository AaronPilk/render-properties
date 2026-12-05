# Render buyer marketplace: confirmed product rules

Updated December 5, 2026 from Richard's **consolidated master email**, supplied by Aaron after the earlier fourteen-question answers. That single master email is now the authoritative business source. This document translates it into build requirements and supersedes conflicting earlier briefs, screenshots, proposals and legacy behavior. The original master email is retained privately in the local handoff; earlier messages remain historical evidence. These are requirements; implementation status is tracked separately in [BUILD-STATUS.md](BUILD-STATUS.md).

## Product and permissions

The public website design is approved. Development now focuses on the member application, administration and phone experience. Keep the public website separate from the signed-in workspace.

Both loan officers and Realtors can be paying buyer-lead customers. Registration is free. The application uses `lender` internally for a loan officer. Do not confuse a paying Realtor who owns a lead with a Realtor receiving a free handoff from a loan officer.

Render owns the authoritative records of purchases, credits, buyer ownership, routing and history. Provider dashboards and CRM copies cannot override these records.

## 1. Qualification and replacement

A billable buyer must be a genuine prospective homebuyer with valid contact information, appropriate consent and an identifiable buying market. Preapproval and immediate purchase intent are not required. Nonresponse alone does not make a lead invalid.

Restore a credit when a charged lead is verified as fraud, spam, invalid contact information or an incorrectly charged duplicate. Record the evidence, reviewer, reason and original debit; prevent repeated restoration for the same charge. A replacement credit and a monetary refund are different operations. The detailed review procedure remains to be configured.

Buyer-supplied fields are evidence, not permission for the public client to declare itself qualified. Trusted verification and a recorded qualification decision precede a debit.

## 2. Markets and exclusive ownership

- Use DMA markets. No territories, City Partner territorial rights or exclusive ZIP products.
- ZIP codes help identify a buying market; they confer no ownership rights.
- Identify the buyer's intended purchasing market before assignment. Caller area code, present GPS location and professional home address do not establish it.
- Maintain one shared, stable round-robin pool of eligible funded loan officers and Realtors in each DMA. Both roles receive the same lead quality. Purchase price changes neither rotation priority nor lead quality and does not create a separate pool.
- Sell each qualifying inquiry episode once to one paying owner. Never broadcast or simultaneously offer it to multiple customers.
- Hold inquiries securely when a market, identity or eligible funded recipient cannot be established. Advertising delay does not permit overselling.

## 3. Repeat inquiries and event retries

Repeat calls, texts and forms from the same buyer within 30 days of the original assignment stay with the original owner without another credit deduction or rotation advance. Repeated contact does not restart that window. Administrators can configure its length.

After the window, a **new inquiry** may qualify for another paid assignment and enter rotation. Preserve the original episode and its owner instead of overwriting history. Replaying the same provider event or inquiry is never a new purchase opportunity, including after the window has ended.

Use a trusted cross-channel buyer identity; a matching name or shared household phone is not sufficient proof. Ambiguous identities require resolution before new paid assignment. Changed buying markets inside the protection window need a safe review when the existing owner is not appropriately licensed; do not automatically expose the lead to another owner.

The initial local test model interprets 30 days as 30 × 24 hours and treats the exact expiry instant as outside the window. This is an implementation interpretation to confirm before activation, including how a later administrative window change affects existing episodes.

## 4. Purchases and balances

- Prepaid credits belong to a specific DMA and do not expire. No mandatory subscription.
- Administrators set prices and minimum purchase quantities by DMA and professional role. Realtor pricing must be lower than LO pricing for the comparable offer; exact values are unconfirmed.
- Snapshot the approved price, quantity, role, market and terms on each purchase. Later catalog changes must not rewrite purchased terms.
- Every purchase requires explicit customer approval. No automatic replenishment, saved-card background charges or automatic credit purchases.
- Fund a purchase only after trusted payment verification. A browser success page, payment initiation or a duplicate webhook cannot grant credits.
- Show purchased, used, restored, transferred and available credits with an auditable ledger. One qualifying unique assignment consumes one credit atomically with ownership and rotation.
- Transfers require an administrator's explicit approval and recorded reason. Purchases are nonrefundable subject to applicable law and verified bad-lead replacement.
- Low/zero-balance notices provide a link to approve another purchase; they cannot purchase on the customer's behalf.

## 5. Eligibility

Verify the appropriate active professional license for the purchase/receipt geography before allowing a purchase or new lead receipt. A self-reported license number is not verification; a DMA can span licensing jurisdictions.

New paid allocation requires available credits in that DMA, an eligible professional role, active verified licensing and an unpaused, unsuspended account. A zero balance immediately removes new-lead eligibility. An approved funded purchase restores eligibility unless paused, suspended or otherwise ineligible. Customers can pause/resume; administrators can suspend for fraud, misconduct or compliance violations, with a recorded reason.

Pausing or exhausting credits does not relinquish existing assignments or cause a second debit on a protected repeat inquiry. If an existing owner's license becomes invalid or the account is suspended, preserve ownership and hold unsafe delivery for review. Do not silently reroute it.

## 6. Calls, texts and forms

Offer forms, calls and texts; texting is an additional option. Forms accept inquiries 24/7. Phone/text operating hours default to 9:00 AM inclusive through 7:00 PM exclusive **in the market's IANA time zone**, with administrator-controlled hours subject to contact/consent requirements.

Outside those hours, direct website visitors to forms, capture incoming activity, queue notifications until the next opening, and perform no live transfer or outbound texting. Capture unresolved markets without assigning them. No manual call center or appointment scheduling is required.

Integrate Richard's Twilio account directly, independently of GHL. Use Render-controlled local market numbers. Transfer exclusively to the assigned customer with a 30-second answer window, then automated voicemail/missed-call handling.

A missed call remains billable and exclusive. Text the assigned paying customer the buyer's phone number and name when available, as soon as permitted by operating hours and consent. **That customer is responsible for follow-up.** Never move a lead to a second paying customer merely because the call was missed. Persist communication history and delivery failures without reassigning or duplicating a charge. Technical delivery failures can enter an operational review queue; an ordinary missed call does not create a manual call-center obligation for Render.

Whether after-hours forms allocate/debit immediately while communication waits, or allocate when the market reopens, remains an implementation choice. Do not imply that forms are closed overnight.

## 7. My Realtors and direct handoff

Remove mandatory matching from lead assignment. A loan officer can save preferred agents under **My Realtors**, search the professional directory, invite free registration and directly choose a Realtor. Previously used agents must be easy to find and select again. Reuse assignment history for that shortcut without implying an active match, granting access or automatically assigning the agent.

The loan officer remains the paying owner and retains visibility. The selected Realtor receives the handoff for free, with no second debit even if that Realtor also buys leads independently. Preserve handoff history and enforce access/contact permissions. A change of assigned Realtor revokes the prior handoff's access unless independently authorized; it does not rewrite the paying owner.

Do not loosen private messaging or contact-disclosure permissions merely to remove the old accepted-match prerequisite. Define a specific handoff permission and valid recipient checks. Inviting an unregistered Realtor must not leak buyer information in the invitation.

## 8. GoHighLevel and communication ownership

GHL is not included with free registration or standard lead purchases. It is an optional paid add-on with administrator-configured pricing, activated only after approval/payment. Provisioning, access, synchronization, cancellation and uncertain provider outcomes need their own recorded states.

Render's native dashboard provides lead management, credit balances and Realtor assignments and remains usable without GHL. Twilio standard communications are included in lead pricing. Do not duplicate follow-up from both Render and a CRM workflow. Keep credentials in server-side secret storage.

## 9. Advertising and AI marketing

Separate Google Ads campaigns by DMA. Compute capacity from combined available credits of all currently eligible loan officers **and** Realtors, accounting for reservations, pending allocation and freshness. Pause acquisition at zero capacity and resume when funded demand returns, subject to administrator budgets, acquisition-cost targets, spending limits and overrides.

Buyer acquisition follows existing funded demand; do not generate paid buyer traffic speculatively in an unfunded market. An administrator's budget approval does not itself create available credits or allow overselling. Nationwide professional recruitment is a separate marketing objective.

Late-arriving leads and failed/slow advertising API calls must never force a debit beyond authorized credits. Hold excess inquiries securely; flag failures. AI monitors and recommends improvements.

The AI marketing center supports Facebook, Instagram, TikTok, YouTube and Google Ads: content, graphics, advertisements, short videos, professional recruitment, buyer acquisition and performance/market analysis. Administrators approve campaigns, content and spend limits before routine automation. Platform permissions and supported API capabilities must be verified before integration.

## 10. Migration and launch

Preserve member accounts, buyer leads, contact information, legitimate ownership/history, useful Realtor relationships (mapped to My Realtors), marketing accounts, phone numbers, domains and integrations.

Richard reports no current paying customers. Verify that against the source records and provider evidence. Flag unexpected balances, obligations or agreements for review; never manufacture credits or subscriptions from a member's existence. Retire territory and mandatory-match product features while retaining legitimate historical records.

Require a complete backup, migration reconciliation report, testing and Richard's final launch approval. Review mortgage/real-estate referral arrangements, lead pricing, privacy and communications requirements before activation with the appropriate qualified reviewers. This document makes no legal-compliance determination.

No production changes, external-developer contact, live publishing or spending is authorized by this specification. Existing activation controls and preview indexing restrictions remain in place.

## Remaining setup and implementation decisions

1. First launch DMAs, authoritative geographic mapping/data rights, and the time zone to use for any DMA spanning time zones.
2. Exact role-specific prices, minimum quantities, low-balance thresholds and paid GHL offers.
3. License verification source, geographic scope and review/refresh procedure, including direct handoff recipients.
4. Existing Twilio number inventory, market-to-number mapping, approved consent/voicemail/SMS wording and number registration requirements.
5. Replacement request deadline, evidence, reviewers, service timing, appeals, transfers and exceptions required by law.
6. Buyer identity resolution, households/shared contacts, changed markets, duplicate-window changes and after-hours form allocation timing.
7. Campaign IDs/budgets/CAC limits, platform permissions and administrator approval roles; consent/privacy/compliance reviewers and migration sign-off.

These are concrete launch settings and unresolved edge cases. They do not reopen the confirmed decisions above or justify restoring territory sales, automatic charges or bundled GHL.

The master email's Charlotte example illustrates one mixed rotation; it does not select Charlotte as a launch market or approve prices or phone numbers. The master resolves none of the setup items above.

## Member and admin screen requirements

These are planned application requirements, not completed screens.

| User | Required experience |
| --- | --- |
| Both paying roles | Their owned leads and communication history, DMA credit balances, market selection, explicit purchase approval/history, low-balance purchase links and pause/resume. Display the same buyer-lead product with the applicable role price. |
| Loan officer | My Realtors with preferred and previously used agents, directory search, free-registration invitations and direct assignment from an owned lead. Keep ownership and free handoff visibly distinct. |
| Realtor | Clearly distinguish leads they purchased and own from leads an LO assigned to them for free. Show permitted actions and the owning professional; never imply a second charge for a free handoff. |
| Administrator | Market/role pricing, license review, suspensions with reasons, credit and assignment audit, replacement review, communication exceptions, funded campaign capacity and content/spend approvals. Keep routine missed-call follow-up with the assigned customer. |

Retire territory sales and mandatory matching screens through the planned migration. Preserve useful directory, profile, private-message and historical-data access features under their proper permissions.

## Delivery sequence

1. Confirmed rules, proposed schema, pure allocation/hour rules and a synthetic executable demo.
2. Database migrations: market/license verification, price versions, approved orders, immutable credits, buyer identities/episodes, transactional allocation and audit. Test real transactions, RLS, concurrency and replay.
3. Member/admin interfaces: both paying roles, markets/credits/purchases, allocation history, My Realtors and free direct handoff. Retire obsolete territory/matching surfaces.
4. Verified test payments and direct Twilio sandbox flows, hours/voicemail/SMS history, then paid GHL lifecycle and advertising controls. Activation remains separately gated.
5. Phone/PWA/native behavior, device testing, migration rehearsal, provider/compliance review and final approval.

The first sequence item is a foundation, not a claim that payments, routing, UI or native apps are complete.
