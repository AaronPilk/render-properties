# Public website URL migration plan

Working plan for the eventual Render Properties cutover. The live site review from December 4, 2026 and the supplied Laravel `routes/web.php` are evidence, not a complete crawl or proof the handoff exactly matches today's deployment. The replacement's existing route definitions are in `scripts/marketing-content.mjs`, `scripts/build-marketing.mjs`, and `worker/index.ts`. Proposed mappings below are planning decisions, not redirects already deployed. No production DNS or website change is authorized by this document.

## Public URLs with matching replacement paths

These six observed public paths exist in the replacement. Keep their paths when the corresponding new experience is ready; test each as a direct request before cutover. Same path does not by itself establish feature or content parity.

| Old path | Replacement path | Migration check |
| --- | --- | --- |
| `/buy-property` | `/buy-property` | Reconcile the legacy questionnaire, consent and lead handling with the approved replacement. |
| `/sell-property` | `/sell-property` | Reconcile questionnaire, consent and lead handling. |
| `/refinance-quote` | `/refinance-quote` | Reconcile the sensitive legacy questionnaire, disclosures and approved data handling. |
| `/realtor-register` | `/realtor-register` | Confirm registration and onboarding behavior; the new public page alone is not account migration. |
| `/lender-register` | `/lender-register` | Confirm onboarding, eligibility, service promises and approved pricing. |
| `/vendor-register` | `/vendor-register` | Confirm whether vendor enrollment and benefits will be supported before claiming parity. |

The home path `/` is also retained. `/about` and `/contact` appear in the supplied routes and have replacement pages; verify current public behavior and content before launch. The source says `/home` redirects to `/`, but live behavior needs verification and the equivalent redirect needs explicit implementation if retained.

## Candidate mappings requiring decisions or migration

| Old path or route pattern | Candidate / disposition | What must happen first |
| --- | --- | --- |
| `/login` | `/app/sign-in` | Verify live login URL and a safe GET-only redirect; migrate users and reset/activation flow before launch. Confirm old links and session behavior; redirect does not migrate a session. |
| `/profile`, `/profile/detail`, `/profile/matches`, `/message-center`, `/profile/notification-settings`, `/profile/subscriptions` | Authenticated `/app/` workspace or exact new sections where supported | Map each screen only after a functioning equivalent and access rules are verified; avoid exposing private paths or redirecting to unrelated screens. |
| `/cpldashrbcs`, `/cpldashrbcs/login` | `/app/admin` | Proposed admin entry only after secure admin enrollment, MFA and permission checks are verified. Never make admin content indexable. |
| `/password/request-new-password`, `/password/set-new-password/{token}` | New password recovery workflow | Old reset tokens cannot be assumed compatible. Design a safe expired-link experience and test new recovery before directing people there. Do not carry old sensitive tokens in redirect queries. |
| `/exclusive-area-program` | `/territories` is a related page, **not yet an approved equivalent** | Confirm offers, entitlement and exclusivity terms with Richard; preserve or migrate the page only after approval. |
| `/search-profiles`, `/search-realtor-profiles`, `/search-lender-profiles`, `/search-vendor-profiles`, `/vendor-category/{slug}` | No verified public directory equivalent yet | Decide whether to rebuild public directories, migrate category content and preserve links. A signed-in professional search is not automatically an equivalent public destination. |
| `/user/{user_id}` | No verified public profile equivalent yet | Determine which profiles may be published, migrate approved profile content and images, reconcile identifiers and create exact per-profile mappings where appropriate. Do not list real users in this document. |
| `/mortgage-blog`, `/real-estate-blog`, `/blog` | No equivalent category/archive pages verified yet | Inventory both categories and archive content, retain their URLs or redirect each only to a substantively equivalent approved archive. `/resources` is not automatically equivalent. |
| `/mortgage-blog/{title}`, `/real-estate-blog/{title}` | No verified article equivalents yet | Inventory every article, exact slug, assets, authorship, dates, metadata and internal links; migrate and review each before creating exact redirects. Review stale financial claims. |
| `/privacy-policy`, `/terms-and-conditions` | No approved replacement policies yet | Obtain reviewed, accurate policies and publish equivalent accessible pages before launch; preserve required disclosures and links. |
| `/faq` | No verified equivalent standalone FAQ page yet | Audit its questions and traffic; retain content or map to a genuinely equivalent page after review. |
| `/r/{short_url}`, `/l/{short_url}` | No verified equivalent | Inventory current destinations and uses, then preserve individually or establish safe validated mappings. Do not blanket redirect. |
| `/unsubscribe`, `/notifications/unsubscribe/{token}` | No verified equivalent | Preserve compliant opt-out behavior and validate token handling before switching any domain or communications. |

The legacy source defines many additional application routes, forms, webhooks, verification links, payment callbacks and admin endpoints. Treat them as operational dependencies, not as ordinary SEO redirects. Inventory their actual use and plan provider changes separately. Never redirect a POST or webhook to an unrelated GET page, forward credentials or private tokens, or perform state changes while testing a GET redirect. Query parameters should be retained only when needed and safe; document exceptions for credentials, tokens and personal data.

## Before any cutover

1. Obtain a current, read-only URL and content inventory: site crawl and existing sitemap; both blog categories and articles; directory and profile routes; Search Console performance and coverage exports; analytics landing pages; backlink data; and existing indexed variants. Record status codes, canonical URLs, metadata, structured data, internal links, media and significant query variants. Search Console and backlink access are still needed for a complete inventory.
2. Produce a reviewed exact URL-by-URL map, including content owners, approved destinations, disposition and tests. Retain existing URLs where useful; redirect moved pages to the closest genuinely equivalent content using a tested permanent redirect. Preserve non-equivalent pages until migrated or make an explicit retirement decision. Unmapped or genuinely removed paths must return a real 404 or 410 as appropriate, never a blanket redirect to the home page.
3. Migrate and review article bodies, public profiles with permitted images, directory content, policies, legal disclosures and consent language; preserve SEO-relevant metadata and link equity where accurate. Confirm intended canonical hostname, organization details, service areas and approved product claims with the owner. Resolve missing profile media and obtain a fresh database export before rehearsing data migration.
4. Validate the replacement's direct server responses, status codes, page-specific canonical/title/description and social metadata, meaningful initial HTML, internal links, mobile usability, accessibility, relevant structured data and an accurate canonical-only sitemap. Verify robots directives and noindex for staging and authenticated routes. Test representative old-to-new redirects for methods, query safety, loops and real 404s before changing production.
5. Rehearse DNS change, certificate, rollback and TTL with the owner; protect unrelated DNS and email records. Prepare analytics and search ownership verification. Perform the production switch only after testing and explicit launch authorization, with current production available for rollback.
6. After launch, verify live HTTP responses and crawlability, submit the actual production sitemap to verified search tools, monitor search coverage, traffic, 404s, broken links and performance, and repair any mapping issues. Verify current crawler and Search Console guidance at launch time. AI search visibility and indexing are not guaranteed; `llms.txt` is supplementary.

## Current blockers

- No complete current inventory, approved redirect map, verified canonical host or Search Console/backlink data.
- Blog content, public directories and individual profile content/images have not been reconciled with replacement pages.
- Legacy account sessions, password-reset tokens, active integrations and external links need a migration plan; redirects do not transfer data.
- Approved terms, privacy, marketing claims, pricing and exact lead workflows are outstanding.
- No redirect map has been activated and the existing production website and DNS remain separate from this plan.

This checklist implements the migration-oriented parts of the user-supplied PILK AI SEO SOP, summarized in `docs/website-seo-requirements.md`; track remaining content, technical SEO, accessibility and monitoring work there as well.
