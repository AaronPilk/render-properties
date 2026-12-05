# ZIP territories and routing

An administrator can record a territory for a five-digit ZIP with a fixed exclusive or nonexclusive mode, grant it to an eligible lender for a finite UTC interval, inspect the audit trail, and revoke the grant. Members see only their own current grants while they retain the lender role. ZIP strings preserve leading zeros. Admin ZIP search returns up to 100 results; member grant lists also have a 100-result cap.

The exclusive package action records up to 200 existing exclusive ZIPs for one lender and period in a single transaction. If any ZIP is invalid or unavailable, the package is rejected. Packages are administrative records: they do not charge a payment or establish a completed purchase.

Database exclusion constraints prevent overlapping effective windows for different lenders on an exclusive ZIP and prevent duplicate overlapping windows for the same lender. Windows are half-open, so adjacent grants are allowed. Revocation truncates the effective period, preserving history; a revoked future grant has an empty period. Concurrent grant operations are checked by PostgreSQL.

## Optional routing

Routing is **off by default**. An MFA-assured administrator can choose whether the source scope is reviewed Render inquiries only or all new unowned leads. When enabled, an admin can preview and apply routing for an eligible unowned lead, and a reviewed inquiry may be routed as it is converted. Routing requires an exclusive grant valid both when the inquiry arrived and when routing is applied, plus a current lender role. Uncovered, ambiguous or ineligible cases remain for manual review. Existing ownership is never automatically reassigned.

The policy is configurable because Richard still needs to confirm source scope, eligibility, routing fallbacks and commercial terms. Routing does not make a payment, expose consumer contact information, or imply that a territory has been purchased. Consumer contact disclosure remains governed by its own permission and consent workflow.

## Verification

`./tools/test-database.sh`, `python3 supabase/tests/territory_concurrency.py`, `node --test tests/territories.test.mjs tests/territory-programs.test.mjs`, and `supabase/tests/territory_routing.sql` cover synthetic fixtures; the SQL test runs as part of the database suite. They do not demonstrate real subscriptions, charges, live users or production routing. Review actual time-zone handling, permission behavior, product rules and release procedures before enabling routing for customers.
