# Marketplace rules and synthetic demo

Rules: [PRODUCT-RULES.md](../../PRODUCT-RULES.md). Persistence design: [DMA-MARKETPLACE-SCHEMA.md](../../design/DMA-MARKETPLACE-SCHEMA.md).

Richard's final eight answers on December 5 override earlier verification, pricing and overnight-allocation proposals. These modules reflect those answers. They remain deterministic, side-effect-free helpers, not deployed purchases or phone routing.

## Modules and boundaries

- `policy.ts` plans qualification, one shared LO/Realtor DMA rotation, repeat ownership and held delivery. Professional eligibility uses the customer's self-reported registration and explicit market authorization attestation. Realtors supply a license number/state. Mortgage professionals supply an NMLS ID plus state-licensed or federally registered status; the latter includes the self-reported federally chartered employer. There is no routine manual-verification or annual-recheck gate. Suspended accounts and missing/withdrawn declarations cannot receive new paid allocations. Free Realtor handoffs use the same declaration requirement with no balance or mandatory-match prerequisite.
- `hours.ts` evaluates a market's configured local communication window and next opening, including time-zone changes. The call answer window remains 30 seconds.
- `forms.ts` combines allocation with notification planning: an eligible overnight form produces an immediate ownership/debit intent and a notification queued for 9 AM local time or a later approved opening. An earlier call/text opening never moves form notification ahead of 9 AM; other communications keep their own configured hours. Unknown settings or a configured window ending before 9 AM hold the form notification. Neither a ready intent nor a scheduled time authorizes a message; dispatch must recheck the form-specific minimum, current hours, consent and permissions.
- `commercial.ts` contains configurable initial values ($49 LO, $34 Realtor, $500 minimum purchase, $50 low-balance threshold and $25 CAC target), immutable **review-only** purchase snapshots and balance display helpers. All money is integer cents. The snapshot preserves the entire amount and returns `accountingApprovalRequired: true` and `executable: false`. It does not grant credits, convert/floor $500 into whole leads, discard residual value, choose cross-price lot consumption, or charge a card. Those accounting decisions still need Richard's approval. The advertising planner checks aggregate funded demand from both roles; when any funded Realtor is eligible, cost must remain below that role's configured selling price and at or below $35. Passing it is not authorization to spend.
- `replacements.ts` screens evidence-backed fraud, invalid-contact, spam and incorrectly billed duplicate requests for admin review. Nonresponse is not eligible. It always returns zero automatic credits. The local deadline interpretation is seven elapsed days from the original debit, including the exact deadline; late requests require exception review. The anchor and business-day calendar must be settled before activation. Two business days is a review target, not an automatic refund timer. Richard retains appeal and transfer-exception authority.

The allocation planner's `creditsByDma` and one-credit debit are still a **synthetic integer-credit contract**. Do not wire dollar purchases to that contract until residual handling and immutable purchase-term consumption are approved and implemented transactionally. These helpers do not perform identity verification, legal licensing verification, concurrent database enforcement, email/SMS delivery, billing or CRM access.

None of these modules is imported by running Worker request handlers. Separate database/application work must explicitly connect and test the workflows. Existing flags, secrets, providers and deployments are unchanged by these files; current legacy territory/accepted-match behavior is not silently replaced.

## Run the checks

From `rebuild/`:

```sh
node --test tests/marketplace-*.test.mjs
node tools/marketplace/demo.mjs
npm test
npm run lint
npm run build
```

The demo uses fictional IDs, a synthetic market and in-memory purchase/ledger/handoff operations. It does not contact a payment processor, send messages, create users or modify a database. Its approved-payment evidence is fake and must never become a production payment endpoint. The twelve sequential scenarios do not establish concurrent database safety or actual delivery.

## Required live adapter

1. Resolve trusted buyer identity and intended buying market; record consent/qualification evidence; validate current role, unsuspended status, registration and attested market scope. Do not interpret these declarations as a legal determination. Flag implementation-specific legal requirements before activation.
2. Keep provider-event identity separate from buyer identity and episode ownership. Replaying an old event never becomes a new sale after 30 days. Resolve delayed events against the historical episode at receipt time. Every assignment must supply its immutable `duplicateWindowMs` snapshot; missing snapshots hold instead of falling back to today's setting. Protection is 30 elapsed days by default, anchored to original assignment, with exact expiry outside the window. Changed-market or ambiguous-identity inquiries require review without resale.
3. In one real database transaction, lock/revalidate identity/episode, the shared market rotation and the approved funds/lot. Commit owner, debit, cursor, audit and outbox together. Overnight forms use the same immediate transaction; outgoing texts wait until opening. Use constraints/idempotency to prevent double deductions and concurrency overselling.
4. Snapshot purchase terms and registration/authorization evidence without rewriting older records. Preserve residual prepaid value. Approval of the accounting model precedes enabling purchases or money deductions. Low/zero-balance notices are purchase links, never automatic charges; deduplicate threshold notifications in persistent state.
5. Enforce visibility, direct-handoff permission and contact disclosure with authenticated RPCs/RLS. The paying owner and free handoff recipient are separate. A prior recipient must lose handoff access when replaced, unless separately authorized. Pause/zero balance do not sell existing assignments again; suspension/withdrawal holds unsafe delivery.
6. Dispatch an idempotent outbox only after rechecking current hours, consent and provider permissions. Missed calls retain their owner and original charge; queued notification goes to that owner. Persist attempts and reconcile uncertain provider outcomes without sending duplicates.
7. Record replacement evidence, original debit, reviewer/decision and any separately authorized adjustment. A request cannot credit itself; repeated approvals cannot restore the same charge twice. Distinguish credit replacement, transfer and cash refund.
8. Verify real transactions, RLS, concurrency, provider replay, rollback, dollar/residual accounting, cross-role access, replacement decisions and handoff revocation before activation. Admin market activation/geography/time zones, phone mapping, approved copy, funded campaign budgets and optional GHL terms are configuration, not hard-coded launch-city limits.

No automatic charges, provider activation, live advertising, production migration or external messages are authorized by this local model.
