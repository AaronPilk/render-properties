# Render UI/UX round two: handoff for Codex

Date: December 4, 2026
Branch: `codex/claude-uiux-round2` (from `codex/claude-uiux` at `a441863`). Local commits only. Nothing was pushed, merged or deployed.

| Commit | Scope |
| --- | --- |
| `5ecc26d` | Public site: generator, content, guides, CSS, JS, regenerated HTML, new media, tests, round-one report wording fix |
| `654c3d7` | Member workspace and admin presentation, logo mark swap, design docs |
| (this commit) | This report |

## Summary

1. **Confirmed bugs fixed**
   - **Mobile menu at 844×390.** The menu panel is anchored to the glass bar. It has `max-height: calc(100dvh - 92px)`, `overflow-y: auto` and `overscroll-behavior: contain`, so Create account and Sign in can always be reached by scrolling inside the menu (measured below).
   - **Header at 901–940px.** The compact header now starts at 1080px and below, so the brand never meets the links. Sign in appears only when the full bar fits; at 1081px it is one line, 45px tall.
   - **Notification wording.** No page claims that members choose update types any more.
     - The home feature reads "Turn device notifications on or off for each phone or computer you use, on supported browsers."
     - A home FAQ and a guide FAQ say plainly that choosing individual types is not available.
     - Item 3 of `CODEX-UIUX-REPORT.md` is corrected.
2. **Fewer bubbles, real glass**
   - Glass is used only for:
     - the floating nav bar
     - the hero proof strip
     - the install cards over the city photo
     - the floating chips beside the phone mockup
     - secondary buttons on photographs
   - Gray boxes became hairline rules.
   - Radii are now 8–14px. This covers the public `--r-*` tokens, the app `--rp-radius-*` tokens (24/18/12 became 14/10/8), and hardcoded 16–28px values across `src/**/*.css`.
   - The logo is unboxed, using new transparent marks: `render-mark-color.webp` and `render-mark-light.webp`.
3. **More orange**
   - Orange now marks:
     - primary actions
     - eyebrows, accent rules and step markers
     - FAQ toggles
     - the active nav underline and the sidebar indicator
     - focus rings and icons
     - directory avatars and distances
   - Small orange text on white uses `#b35600` (about 4.9:1 contrast).
4. **Scroll motion** (`public/marketing/site.js`)
   - Sections reveal with a staggered rise and fade: 70ms per item, `cubic-bezier(.23,1,.32,1)`, `transform` and `opacity` only.
   - Hero copy settles in on load.
   - Hero and masthead images have a gentle parallax.
   - The phone mockup tilts into place, and its chips float.
   - The header gains weight once the page scrolls.
   - Under reduced motion there are opacity fades only and no parallax (measured below). Reduced transparency and high contrast each have their own fallbacks.
5. **Content and SEO (PILK AI SEO SOP)**
   - 10 new guides, 13 in total. Topics:
     - referral network
     - new-lead response
     - evaluating lead programs
     - profile writing
     - contact consent
     - service professionals
     - preapproval
     - buying
     - selling
     - Render on your phone
   - Every guide has:
     - an answer-first "In short" summary
     - byline, dates and reading time
     - three or more internal links
     - sources where needed (CFPB, FCC, Apple)
     - Article JSON-LD
     - FAQPage data only for questions visible on the page
   - FAQs are expanded on every page; the homepage now has 8.
   - Titles and descriptions meet the SOP lengths.
   - The resources page is grouped by audience.
6. **Imagery**
   - 10 new Higgsfield images show agent and loan officer connections and lead work (see `rebuild/design/ASSETS.md`).
   - Home photos are kept only on the buy and sell pages.
   - The social share image is now the handshake, and `og:image:alt` is updated to match.
7. **Workspace and admin (presentation only)**
   - Visual changes:
     - smaller radii and lighter shadows
     - orange active and focus states
     - denser mobile directory cards (bio clamped to 2 lines)
     - a 44px mobile logo target
     - clearer loading spinner and error styling
   - Admin groups use two columns at 1180px and wider. Territories stays full width.
   - No logic, data, routing or auth files were changed. The only TSX edits are three `<img src>` swaps to the new logo marks, in `Workspace.tsx` and `AdminWorkspace.tsx`.

## Boundary exceptions

There are none. Details:

- **Refused worker edit.** I tried to add the 10 guide paths to `publicPaths` in `rebuild/worker/seo.ts`. The edit was refused because that file is protected, and I did not work around the refusal.
  - Instead the guides are **staged**. `marketing-content.mjs` exports them as `stagedPages`, the generator writes their HTML, and routed pages link to them.
  - `tests/marketing-pages.test.mjs` now also checks the staged pages for metadata uniqueness, noindex, breadcrumb, FAQ and schema match, and link validity.
- **Protected paths are unchanged:** `rebuild/supabase/**`, `rebuild/worker/**`, `**/data.ts`, package files, auth and routing. `git diff a441863 -- rebuild/supabase rebuild/worker '**/data.ts' rebuild/package*.json` is empty.
- **Behavior is unchanged:**
  - `AuthScreen`, the `?start=account` handling, the service worker and the PWA files are untouched.
  - Inquiry forms stay `<fieldset disabled>`.
  - Saved ZIP routing stays OFF.
  - Every page keeps `noindex, nofollow`.
- **Untracked items:** `CLAUDE-UIUX-HANDOFF.md`, `render-properties-logo-new.png` and `uiux-screens/` were read but not modified. New screenshots are in `uiux-screens-round2/`, which is untracked.

## Release dependencies for Codex (please action)

1. **Serve the new guides.** Add these 10 paths to `publicPaths` in `rebuild/worker/seo.ts`:
   - `/resources/building-an-agent-referral-network`
   - `/resources/responding-to-new-leads`
   - `/resources/evaluating-lead-programs`
   - `/resources/writing-a-professional-profile`
   - `/resources/contact-consent-and-outreach`
   - `/resources/working-with-service-professionals`
   - `/resources/mortgage-preapproval-basics`
   - `/resources/preparing-to-buy-a-home`
   - `/resources/preparing-to-sell-a-home`
   - `/resources/using-render-on-your-phone`

   Then move `stagedPages` into `pages` in `rebuild/scripts/marketing-content.mjs`, or spread them in. `seo.test` compares `publicPaths` with `pages`, and `expectedPaths` needs the 10 paths added. Until this is done, preview links to these guides return 404 from the worker.
2. **Indexing.** Pilk wants the new pages indexed. That needs the production `SEO_INDEXABLE_PATHS` opt-in (`worker/SEO.md`). I did not activate it.
3. **Image indexing (optional).** Add the round-two images to `publicImages` in `worker/seo.ts`, the backend media allowlist, if they should appear in the image sitemap. They are served as static assets either way.
4. **Content review.** The guides are general education with sources. A business owner or qualified reviewer should check them before indexing, especially the preapproval, buying, selling and consent guides.

## Test and interaction results

### Automated (from `rebuild/`)

| Command | Result |
| --- | --- |
| `npm test` | **223 passed, 0 failed** |
| `npm run lint` (oxlint) | passed, no findings |
| `npm run build` (site build + `tsc -b` + vite build) | passed |

### Real browser checks

These ran in Playwright Chromium against the local Vite and Worker dev server.

- **Mobile menu:**

  | Viewport | Menu bottom (viewport height) | Scrolls inside | Action buttons' bottom after scroll |
  | --- | --- | --- | --- |
  | 844×390 | 377 (390) | yes | 364 |
  | 667×375 | 362 (375) | yes | 349 |
  | 390×844 | 547 (844) | no, fits | n/a |

  At every size, Escape closes the menu and focus returns to the menu button.
- **Header:**
  - 901, 920, 940, 1024 and 1080px: compact bar, no overlap, no overflow.
  - 1081, 1200 and 1280px: full bar, no brand and link overlap, Sign in on one line.
- **Keyboard:** tab order is Skip to content, logo, How it works, Loan officers, Agents, Resources, Sign in, Create account. The focus outline is solid orange.
- **Zoom:** at 720px CSS width (the same layout as 200% zoom at 1440px), the home, loan officers and resources pages have no horizontal overflow.
- **Reduced motion:** the parallax transform is `none`, and no in-view item stays transparent after reveal.
- **Screenshot pass:** full-page captures at 1440×900 and 390×844 covered the public pages, 12 member screens and admin. There were no page errors and no horizontal overflow.

### Simulated checks

These are real Chromium runs, but the member app used mocked Supabase responses with synthetic data (`ui-mock.mjs`). They are not end-to-end checks against a backend.

- **More dialog (390px):** opens, Escape closes it, and focus returns to "More".
- **Directory return:** after opening a profile and going back, the full query string is kept (radius select = 25). Forward returns to the profile.
- **Location search:** typing shows the suggestions popover, and Escape closes it. The "Use my location" dialog did not open because the mock has no geolocation, so its Escape behavior was **not** rechecked this round.
- **Contacts:** these sections render:
  - Your contact list
  - Add your contacts
  - Your contacts
  - Recent invitation links

  The "Prepare invitations" and "Revoke link" actions are present.
- **Notifications:** with permission at default and with permission granted, the page shows "Device notifications are not configured yet" and a disabled "Enable notifications" button. That is expected locally, because push is not configured. The denied, enabled and unsupported states need a configured environment.
- **Messages (390px):** the thread scrolls with the page, not inside its own pane. The composer is below the fold and reachable by scrolling. This layout is unchanged from round one.
- **Mobile inputs:** directory, profile and contacts all use 16px or larger, so iOS does not zoom on focus.
- **Touch targets under 44px:**
  - inline name links in the directory cards (each card's 44px "View profile" button is the main target)
  - the skip link, at 42px
  - checkbox inputs, which sit inside larger label rows
  - the file input on contacts

## Remaining issues

- **Long admin forms on phones.** Contact permissions, the Stripe link and territories are still long. Two columns help on desktop. Collapsing sub-panels into disclosures needs component markup changes, so I left that as a follow-up to keep admin behavior untouched.
- **Mobile directory filters** are always visible. A collapsible "Filters" control needs state in `Directory.tsx`; I recommend it as a small follow-up.
- **Messages on mobile.** An internal scroll pane with a pinned composer would feel more native. That is a layout change in `Messages.tsx` and its CSS, and it needs care with on-screen keyboard insets.
- **Notification states.** Denied, enabled and unsupported were not visually rechecked.
- **Directory card name links** are under 44px tall. The full-size "View profile" button sits beside them.
- **Workspace overview** still feels sparse on desktop. It could show recent activity once the backend exposes it.

## Backend requests

- The worker allowlist and indexing steps above.
- Optional media allowlist entries for the new images.
- Push configuration on a test environment, so the notification permission states can be checked visually.
- A recent activity feed for the overview (new connection requests, assigned leads, unread messages) to replace the static counts.

## Screenshots

All files are in `uiux-screens-round2/` (untracked, synthetic data only).

| File names | Shows |
| --- | --- |
| `before-*` | Round-one state |
| `public-*`, `member-*`, `admin-*` | Round two, desktop and mobile |
| `check-*` | Focused checks: menu at 844×390, 667×375 and 390×844; header at 901, 920, 940 and 1081px; guide body; resource library |

The screenshots contain no credentials, TOTP seeds, invite tokens or private data.
