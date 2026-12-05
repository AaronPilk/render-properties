# Codex review and integration of UI/UX round two

Reviewed Claude's commits through `9c3a4d3` on `codex/claude-uiux-round2`, relative to round one at `a441863`. This report supplements `CODEX-UIUX-ROUND2-REPORT.md`; its previously pending guide routing and image allowlist work is now implemented locally and tested.

## Changes integrated

- Registered the ten guide paths listed in Claude's handoff in `rebuild/worker/seo.ts` `publicPaths`.
- Moved the guides into the served page manifest, preserving the generator's previous page order. Removed the staged-page exception from the generator and tests.
- Added all 24 new curated WebP images/mark variants to `publicImages`. The replaced social-share image was already listed. This prepares sitemap imagery without changing indexing settings.
- Added two regression tests: each new guide serves its own HTML on GET/HEAD without automatic indexing; every current public page's visible hero can appear in a separately opted-in test sitemap while preview imagery stays noindex.
- Fixed a confirmed high-contrast keyboard-focus regression using six CSS lines. Directory controls and admin MFA controls regain a solid system-color outline in forced-colors mode; normal-mode appearance is unchanged. No MFA or directory behavior changed.

## Verification

| Check | Result |
| --- | --- |
| Claude branch before integration: `npm test` | 223 passed; 0 failed/skipped/cancelled; exit 0 |
| Claude branch before integration: lint/build | Both exit 0 |
| Final `npm test` | **225 passed; 0 failed/skipped/cancelled; exit 0** |
| Final `npm run lint` | **Exit 0, no findings** |
| Final `npm run build` | **Exit 0**, generated public HTML, TypeScript, client and Worker bundles |
| Local compiled Worker route check | All 10 guides returned their own HTML with GET and HEAD: 20 successful requests; all noindex |
| Local media check | All 24 new files returned HTTP 200 and image/webp; all noindex |
| Local indexing resources | `/sitemap.xml` and `/llms.txt` remain unavailable (404) with unchanged preview settings |
| Local public inquiry | `/api/inquiries/config` remains disabled (503) |
| Forced-colors keyboard focus | 8 Chromium checks passed: four controls regain outlines, and four normal-mode comparisons remain unchanged |
| Diff whitespace | `git diff --check` passed |

The local Worker was started with remote bindings disabled and then stopped. No scheduled jobs, account mutations, provider operations, customer imports, or live-server changes were needed. The sitemap production opt-in used in automated tests is an isolated configuration fixture, not a saved setting.

## Boundary audit

**Claude's round-two diff:** no changes to Supabase, Worker code, `data.ts`, authentication/MFA logic, account routes, configuration, dependencies, workflows, deployment settings or service-worker behavior. `site.js` changes are visual DOM/ARIA/animation behavior, with no API/provider/storage calls.

**Presentation changes around authentication:** `src/auth/auth.css` and `src/auth/sign-in.css` changed corner radii; `src/admin/admin.css` restyled MFA inputs/focus. These are CSS changes, not authentication logic changes. The prior round-one `?start=account` behavior is unchanged and remains a separate review item.

**Authorized Codex exception:** `worker/seo.ts` changed only its served-page and curated-image lists, exactly as requested. It does not alter the SEO opt-in gates, provider handlers, authorization, configuration or saved feature flags. The generator, tests and asset documentation were synchronized with those lists.

No unauthorized protected-logic boundary changes found. Saved ZIP policy was not modified. Public inquiry remains disabled. Preview/private noindex controls remain intact. No merge, manual deployment, production DNS change, or indexing activation was performed during this work.

## Remaining work

- The new guides still require the owner's content approval before any production indexing opt-in. Routing a page does not approve it for indexing.
- Claude's remaining UI follow-ups still apply: long mobile admin forms, always-expanded directory filters, and the mobile message composer layout.
- This review does not claim a fresh end-to-end test of every signed-in interaction or physical-device push delivery. Claude's mocked screen checks remain simulated checks.
- Consumer accounts, native app distribution, signup-route changes, message-selection persistence, provider activation and the prior automatic Cloudflare build issue remain separate tasks.

## Evidence and preservation

Command logs and local route results are in ignored `docs/private/uiux-review-round2/`. Keyboard focus evidence is in ignored `docs/private/uiux-review/round2-forced-colors-focus-fixed.json`.

The untracked original handoff, owner logo, `uiux-screens/`, and `uiux-screens-round2/` remain untouched and are not included in this integration commit. No private fixture, credential, TOTP seed, token or secret is included.
