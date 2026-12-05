# Marketplace foundation

Rules: [PRODUCT-RULES.md](../../PRODUCT-RULES.md). Proposed persistence design: [DMA-MARKETPLACE-SCHEMA.md](../../design/DMA-MARKETPLACE-SCHEMA.md).

## Scope

`policy.ts` is a deterministic, side-effect-free planner. It evaluates qualification, market-specific eligibility, mixed lender/Realtor rotation, repeat-inquiry retention and held delivery. It returns an **intent**, not a completed allocation. The calling server must supply trusted identity, market, qualification and verified-license evidence. Never accept these decisions from a public browser payload.

`hours.ts` determines whether a market's configured local communication window is open and the next permitted opening. It includes the 30-second call answer-window constant. It neither closes forms nor settles whether after-hours forms allocate immediately or at opening. Run it again when a delayed job dispatches; a previously computed time is not permanent permission.

Neither module is wired into Worker requests, Supabase, payments, phones or UI. They create no external effects. Existing runtime behavior, flags, credentials and deployments are unchanged. Territory/accepted-match behavior still exists in the old app implementation and is scheduled for retirement, not silently replaced by these helpers.

## Run the checks

From `rebuild/`:

```sh
node --test tests/marketplace-policy.test.mjs tests/marketplace-hours.test.mjs
node tools/marketplace/demo.mjs
npm test
npm run lint
npm run build
```

The demo uses fictional IDs, a synthetic market and in-memory purchases/ledger/handoffs. It does not contact a payment processor, send messages, create user accounts or modify a database. Passing the sequential demo does not establish concurrent safety or production handoff authorization. Its fake approved-payment evidence must never become a production payment endpoint.

## Required production adapter

1. Resolve buyer identity and intended market, record consent/qualification evidence, validate current role/license scope and read versioned rules from authoritative records.
2. Persist provider event identity separately from buyer identity and episode ownership. A transport retry must never be reinterpreted as a new inquiry after 30 days. Resolve delayed events against their original historical episode. Supply the immutable `duplicateWindowMs` snapshot on every assignment; changing an admin setting must not accidentally resell protected inquiries. The planner rejects overlapping protection intervals. Its missing-snapshot fallback exists for synthetic fixtures and cannot safely infer real historical policy.
3. In one database transaction, lock/revalidate buyer identity/episode, the shared DMA rotation cursor and the selected credit wallet/lot. Commit the owner, one debit, cursor movement, audit explanation and outbox event together. Use database constraints and idempotency keys, not this pure function alone, to prevent concurrent overselling.
4. Snapshot role, purchase terms, eligibility evidence and decision reason. Keep historical owners and free Realtor handoffs separate. License verification must cover the actual buying jurisdiction; a coarse DMA-only flag is sufficient here only when an authoritative verifier has established coverage for the relevant location.
5. Enforce buyer visibility and contact disclosure with authenticated RPCs/RLS. Preserve ownership on pause/zero balance; hold unsafe delivery without reassignment on suspension or expired licensing.
6. Dispatch an idempotent outbox only after checking current operating hours, consent, security/license status and provider permissions. A paused new-lead flow or zero remaining credits does not itself block communication for an existing owned lead. A missed call sends one queued text intent to the same paying owner; it creates no second debit or owner. Persist attempts and reconcile uncertain provider outcomes.
7. Verify concurrent allocations, repeated/delayed webhooks, failed transactions, zero-credit transitions, cross-role permissions, replacements and historical-episode access against the real database before activating the workflow.

## Choices still open

Launch DMA catalog/data rights, precise geography/license verification, time zones for multi-zone markets, prices/minima, number inventory and replacement procedures need configuration. Cross-market repeat inquiries and after-hours form allocation need final behavior. The initial policy uses elapsed 24-hour days, with exact expiry outside the window; confirm before activation.

No real purchases, automatic charges, provider activation, live ads or migration are authorized by this local model.
