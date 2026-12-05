# Render UI/UX round three: handoff for Codex

Date: December 5, 2026
Branch: `codex/claude-uiux-round3`, created from `main` at `35efeca`. Local commits only. Nothing was pushed, merged or deployed.

| Commit | Scope |
| --- | --- |
| `8deb63b` | Photography, logo, hero focal points and phone hero layout, scroll motion, regenerated HTML, asset provenance |
| (this commit) | This report |

Pilk's requests, in his priority order, and what changed:

## 1. Imagery looked AI-generated and reused the same person

- Round two reused one synthetic dark-haired woman in about eight of nine people photos, in matching navy blazers and glossy offices.
- **27 new photos** were generated with the Higgsfield connector, model `soul_2` (Soul 2.0, 2k). They use candid 35mm documentary styling, ordinary places (kitchens, small offices, driveways, cafes, a basement, a brewery, a car-side call) and natural light. Each photo has different people, aged from their twenties to their sixties, across many ethnicities. **No face repeats.**
- Four first attempts were discarded for garbled lettering or a car badge, then regenerated or cropped.
- **Every** people photo on the public site was replaced: the home hero, role cards, journey card and closing band, all 18 non-guide pages, and all 13 guides. Home photos stay only where homes are the subject (buy, sell, preapproval, buying and selling guides, plus the territories city aerial).
- Owner originals in `/Users/pilksclaes/higgsfieldimages/` were reviewed. That folder is mostly other projects (firefighters, Florida listings, screenshots), so none were used. The new originals are saved there in `render-properties-round3/`.
- Provenance, source indices and the edit for each image are in `rebuild/design/ASSETS.md`. All people are synthetic illustrations, and the footer still says "Imagery is illustrative."
- The social image keeps the filename `social-share.webp`, now a 1200×630 crop of `kitchen-showing`. Its `og:image:alt` and `twitter:image:alt` were updated.

## 2. Wrong aspect ratios

- New derivatives have exact intrinsic sizes: 16:9 hero photos at 1920×1080, 1280×720 and 640×360, and 3:2 card photos at 1280×853 and 640×427. `build-marketing.mjs` now emits the matching `width`/`height`/`srcset` for each, through a `wideNames` list. Nothing is stretched.
- Each photo has a focal point (`focus` map), emitted as `object-position`. Cover-cropped heroes and cards keep faces in frame instead of centre-cropping.

## 3. Hero images cut off heads under the top bar

- **Desktop:** focal points plus 16:9 sources keep heads below the floating bar on all 29 pages. Screenshots were checked at 1440×900. The overlay is lighter on the photo side and dark on the text side, which keeps headline contrast unchanged. Three images were mirrored so their subjects sit on the photo side; none of them contain text.
- **Phones (≤640px):** previously the photo sat entirely behind the headline and the bar, so faces disappeared. Now the hero photo is a rounded card just below the floating bar (`height: min(64vw, 300px)`), with the title on navy beneath it. This applies to the home hero and every page masthead. Parallax is disabled there.
- Landscape phones keep the compact round-two layout. The 844×390 menu fix is untouched.

## 4. Wrong logo

- Round two's ASSETS note said `render-mark-color/light.webp` were cut from the owner logo. **They are not.** They are the generated plain "R" monogram, the same as `render-mark.webp`.
- The owner file `render-properties-logo-new.png` is now used directly. Its navy background was keyed out with Sharp, and nothing was redrawn. The cuts are:
  - `render-logo-light`: navy lettering, for light surfaces
  - `render-logo-dark`: white lettering, for navy surfaces
  - `render-logo-full-*`: with the "Real estate + Lending = Deals" tagline
  - `render-logo-mark-*`: the square R mark alone
  - `render-logo-icon-64.png`: the favicon
- The logo is sized by height, so its proportions never change:

  | Location | File | Height |
  | --- | --- | --- |
  | Public header | lockup | 30px |
  | Footer | full lockup with tagline | 64px |
  | App sign-in | light lockup | 34px |
  | Member sidebar | dark lockup | 34px |
  | Admin header | dark lockup | 32px (26px on phones) |
  | Mobile workspace header | mark | — |
  | Phone mockup | mark | — |
  | Favicon | icon | 64px file |

- The TSX edits are only these `<img>` swaps, each replacing the old mark plus typed "Render Properties" text: `AuthScreen.tsx`, `Workspace.tsx` (2) and `AdminWorkspace.tsx`. No logic changed.
- The old `render-mark*` files stay in place.
- **Not changed:** the installable phone icons `/pwa/render-icon-192.png` and `/pwa/render-icon-512.png`. They are part of the install setup, so they are listed for Codex below.

## 5. No visible scroll motion

- **Cause, measured on the live preview:** motion did fire, but sections revealed as soon as about 6% entered the viewport, and only headings and cards animated. On inner pages about 1 element moved per screen, and it had usually finished before the reader got there. Paragraphs, list items, FAQs, related links and sources never animated.
- **Fix (`site.js`, `site.css`):**
  - Each block is revealed individually: headings, paragraphs, list items, steps, cards, FAQ questions, related links, sources, CTA copy and the guide aside.
  - A block rises 40px and fades in over 900ms when it crosses the lower 12% of the viewport.
  - Blocks arriving together are staggered 90ms each, top to bottom.
  - Card photos settle from a scale of 1.14 to 1 as they arrive.
  - Hero photos settle from 1.1 to 1 on load.
  - The home phone band and closing photo bands drift up to ±56px against the scroll, inside 56px of spare image.
  - Content already on screen at load is never hidden. After the reveal the classes are removed, so hover effects behave normally.
- **Measured locally (Chromium, 1440×900):** about 12 blocks animate per screen on How it works, compared with 1 before. A mouse-wheel filmstrip shows blocks mid-rise at about 60ms and settled by about 320ms.
- **Reduced motion:** opacity fades only (400ms), with no transform, scale or parallax. A full-page scroll left 0 elements stuck at opacity 0, and all parallax transforms were `none`.

## Codex dependencies (please action)

1. **Image allowlist (this blocks one test).** `tests/seo.test.mjs` → "current public hero images are available to an explicitly opted-in sitemap…" fails with `6 !== 29`, because 23 page heroes now use new filenames that are not in `publicImages` in `rebuild/worker/seo.ts`. That file is protected, so I did not edit it, and the test was not changed. Add the following entries:

```ts
'/media/kitchen-showing.webp', '/media/kitchen-showing-1280.webp', '/media/kitchen-showing-640.webp',
'/media/agents-walkup.webp', '/media/agents-walkup-1280.webp', '/media/agents-walkup-640.webp',
'/media/lender-office-laugh.webp', '/media/lender-office-laugh-1280.webp', '/media/lender-office-laugh-640.webp',
'/media/agent-vacant-home.webp', '/media/agent-vacant-home-1280.webp', '/media/agent-vacant-home-640.webp',
'/media/cafe-three-way.webp', '/media/cafe-three-way-1280.webp', '/media/cafe-three-way-640.webp',
'/media/mixer-handshake.webp', '/media/mixer-handshake-1280.webp', '/media/mixer-handshake-640.webp',
'/media/reading-tablet.webp', '/media/reading-tablet-1280.webp', '/media/reading-tablet-640.webp',
'/media/agent-car-call.webp', '/media/agent-car-call-1280.webp', '/media/agent-car-call-640.webp',
'/media/standing-desk-review.webp', '/media/standing-desk-review-1280.webp', '/media/standing-desk-review-640.webp',
'/media/kitchen-table-review.webp', '/media/kitchen-table-review-1280.webp', '/media/kitchen-table-review-640.webp',
'/media/team-standup.webp', '/media/team-standup-1280.webp', '/media/team-standup-640.webp',
'/media/front-desk-call.webp', '/media/front-desk-call-1280.webp', '/media/front-desk-call-640.webp',
'/media/open-house-sign.webp', '/media/open-house-sign-1280.webp', '/media/open-house-sign-640.webp',
'/media/lender-signing.webp', '/media/lender-signing-1280.webp', '/media/lender-signing-640.webp',
'/media/movers-boxes.webp', '/media/movers-boxes-1280.webp', '/media/movers-boxes-640.webp',
'/media/patio-coffee.webp', '/media/patio-coffee-1280.webp', '/media/patio-coffee-640.webp',
'/media/evening-reply.webp', '/media/evening-reply-1280.webp', '/media/evening-reply-640.webp',
'/media/report-review.webp', '/media/report-review-1280.webp', '/media/report-review-640.webp',
'/media/headshot-session.webp', '/media/headshot-session-1280.webp', '/media/headshot-session-640.webp',
'/media/phone-contacts.webp', '/media/phone-contacts-1280.webp', '/media/phone-contacts-640.webp',
'/media/inspector-roofline.webp', '/media/inspector-roofline-1280.webp', '/media/inspector-roofline-640.webp',
'/media/sidewalk-map.webp', '/media/sidewalk-map-1280.webp', '/media/sidewalk-map-640.webp',
'/media/lender-desk-call.webp', '/media/lender-desk-call-640.webp',
'/media/agent-lockbox.webp', '/media/agent-lockbox-640.webp',
'/media/inspector-basement.webp', '/media/inspector-basement-640.webp',
'/media/couple-paperwork.webp', '/media/couple-paperwork-640.webp',
'/media/desk-notes.webp', '/media/desk-notes-640.webp',
'/media/render-logo-light.webp', '/media/render-logo-dark.webp', '/media/render-logo-full-light.webp', '/media/render-logo-full-dark.webp',
'/media/render-logo-mark-light.webp', '/media/render-logo-mark-dark.webp', '/media/render-logo-icon-64.png',
```

   Only the 23 hero files (`<name>.webp` for the first 22 names plus `couple-paperwork.webp`) are needed for the test. The rest are optional, for the image sitemap. All of them are served as static assets either way.

   | Page | Hero |
   | --- | --- |
   | `/` | `kitchen-showing` |
   | `/for-loan-officers` | `lender-office-laugh` |
   | `/for-real-estate-agents` | `agent-vacant-home` |
   | `/how-it-works` | `cafe-three-way` |
   | `/lead-management` | `desk-notes` |
   | `/professional-connections` | `mixer-handshake` |
   | `/resources` | `reading-tablet` |
   | `/about` | `team-standup` |
   | `/contact` | `front-desk-call` |
   | `/refinance-quote` | `couple-paperwork` |
   | `/realtor-register` | `open-house-sign` |
   | `/lender-register` | `lender-signing` |
   | `/vendor-register` | `movers-boxes` |
   | `/resources/lead-follow-up` | `agent-car-call` |
   | `/resources/lender-agent-collaboration` | `standing-desk-review` |
   | `/resources/understanding-refinancing` | `kitchen-table-review` |
   | `/resources/building-an-agent-referral-network` | `patio-coffee` |
   | `/resources/responding-to-new-leads` | `evening-reply` |
   | `/resources/evaluating-lead-programs` | `report-review` |
   | `/resources/writing-a-professional-profile` | `headshot-session` |
   | `/resources/contact-consent-and-outreach` | `phone-contacts` |
   | `/resources/working-with-service-professionals` | `inspector-roofline` |
   | `/resources/using-render-on-your-phone` | `sidewalk-map` |

   These heroes are unchanged: `/territories` (city-aerial), `/buy-property` and `/sell-property`, and the preapproval, buy and sell guides.
2. **Optional cleanup.** The round-two people photos (`connect-handshake`, `agent-phone`, `loan-officer-desk`, `partners-*`, `homeowners-consult`, `team-meeting`, `workspace-desk`, `phone-map`) are no longer referenced. They remain in `public/media` and in the allowlist. Remove them only if you want to.
3. **Phone install icon.** If Pilk wants the Home Screen icon to match, regenerate `/pwa/render-icon-192.png` and `/pwa/render-icon-512.png` from `render-logo-icon-64.png`'s source mark on navy, at full resolution from `render-properties-logo-new.png`. Check maskable safe zones. I did not touch install or service-worker files.

## Test and interaction results

### Automated (from `rebuild/`)

| Command | Result |
| --- | --- |
| `npm test` | **224 passed, 1 failed.** The failure is dependency 1 above. |
| `npm run lint` (oxlint) | passed, no findings |
| `npm run build` | passed |

Protected paths are unchanged: `git diff main -- rebuild/supabase rebuild/worker rebuild/package*.json '**/data.ts'` is empty.

### Real browser (Playwright Chromium against the local Vite + Worker dev server)

- **Screenshots:** all 29 public pages at 1440×900 and 390×844, plus app sign-in, the home page full length and the footer, are in `uiux-screens-round3/` (untracked; `d-` is desktop, `m-` is phone).
- **Live preview diagnosis:** the motion probe was run against the published preview (`render-properties-rebuild.aaron-9c3.workers.dev`) before changes. The served `site.js` matched `main`. The new build itself is **not** on the preview, because nothing was deployed. Codex should re-run the scroll check there after publishing.
- **Header at 901, 940, 1080, 1081, 1200 and 1280px:** bar 60px, no logo and link overlap, no horizontal overflow.
- **Mobile menu:** Escape closes it, and focus returns to the menu button.
- **Overflow:** none on the home page at 1440 or 390.
- **Reduced motion:** see section 5.

### Not covered

- The member workspace and admin logo swaps were checked by build and type-check only. They were not screenshotted with a signed-in session, because no synthetic sign-in was needed for this round.
- No physical iPhone or Android device was tested. Safari and Firefox were not run. Reduced transparency and high contrast fallbacks were not changed in this round, so they keep their round-two behaviour.
- Pilk should review the new images. Each is a synthetic illustration, and some use deliberately casual film styling.

## Boundary exceptions

None.

- No edits to the Worker, Supabase, `data.ts`, auth logic, configuration, dependencies, service worker or PWA files.
- Generated HTML comes only from `npm run site:build`.
- Inquiry forms stay disabled. ZIP routing stays off. Pages stay noindex.
- The untracked root files (`render-properties-logo-new.png`, `CLAUDE-UIUX-HANDOFF.md`, `uiux-screens/`, `uiux-screens-round2/`) were read but not modified.

## Follow-up: professional photography pass

Aaron reviewed round three and asked for more professional photos. All 27 people photos were regenerated in a polished brokerage style, under the same filenames. Aaron approved 8 samples first.

- No new filenames, so the Worker image allowlist Codex added in `ce45180` already covers every variant. No Worker change is needed.
- `rebuild/scripts/build-marketing.mjs`: only the `focus` (object-position) map changed, to keep heads clear of the top bar with the new framing.
- Generated HTML was regenerated with `npm run site:build`. The 29 pages were screenshotted at 1440 and 390, and no heads are hidden under the header.
- `npm test` 225/225, `npm run lint` clean, `npm run build` passes.
- Still not deployed, pushed or merged.
