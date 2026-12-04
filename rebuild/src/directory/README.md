# Professional directory

Authenticated member discovery restores the legacy name/company, location, profile-detail and vendor-category workflows with explicit publication controls. The supplied legacy sources are `Pub/ConnectController.php`, `Profile/DetailController.php`, and the nonpersonal `category` catalog.

## Access and publication

- A current realtor, lender, vendor, or administrator role and satisfied MFA are required to search. Targets must have a current professional role and explicitly publish their profile. Admin-only and roleless accounts are excluded.
- Existing name-only `matching_preferences.discoverable` consent does not publish richer profiles. `save_directory_settings` is an owner-derived RPC that atomically publishes/withdraws the profile and sets connection discovery for eligible roles. Withdrawal hides detail and prevents new connection requests without deleting existing history.
- Business phone, website and user-entered license are separately opt-in; Auth email, private name fields, addresses, billing and lead data are never included. License identifiers are not verification badges.
- The normal `profiles` table remains self-only. Public RPC wrappers call authorized implementations in a non-exposed schema; clients cannot call the raw profile projection helper. Vendors can choose multiple catalog categories. No vendor-to-professional matching rule is invented.
- Connection eligibility and state come from the server. Pending/accepted connections surface their current direction and identity; requesting still uses the existing trusted connection workflow.

## Search

`searchDirectory` uses a bounded page (12 by default, 50 maximum), stable name/UUID ordering, a count independent of page emptiness, and server filters. Name/company uses literal case-insensitive substring matching, including `%` and `_`; city is case-insensitive exact matching, state is normalized, and a five-digit ZIP includes ZIP+4 profiles. Categories and role filters combine with AND.

Radius mode takes a center ZIP and 10–500 miles. The ZIP becomes the center rather than an exact postal filter. City/state remain additional filters at the RPC level; the UI clears/disables them in radius mode. Results sort by distance, name, UUID. Missing-coordinate profiles remain available outside radius mode. Unknown center ZIPs produce an explicit actionable error. Radius and detail pages do not call the legacy system or a geocoder.

Distances are **approximate straight-line city-center distances**, not address-level or driving distances. Reference data comes from the handoff's `us_cities` table; each ZIP maps deterministically to its most-populated listed city's centroid. The same city's ZIPs can therefore share a center and show zero distance. This tradeoff is disclosed in the UI. A future address/geography pipeline can replace the reference source without changing profile publication or authorization.

## Verification

`supabase/tests/professional_directory.sql`, `professional_directory_adversarial.sql` and `directory_radius.sql` exercise real PostgreSQL security, filtering, pagination, role revocation, contact opt-in, publication withdrawal, MFA, and radius monotonicity. `tests/directory-data.test.mjs` covers transport validation and bounded query mapping. Provider/account migration is separate; demo profiles are synthetic and explicitly published.

Still distinct from this directory slice: migrated photos, public SEO profile pages, service-area geometry/secondary-city matching, ratings/social reviews, vendor subscription placement, and production import reconciliation.
