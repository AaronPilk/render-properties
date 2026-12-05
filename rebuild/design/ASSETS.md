# Public website asset sources

The source property images are supplied by the owner in `/Users/pilksclaes/higgsfieldimages`. The images are illustrative AI-generated imagery; do not present them as actual properties or identifiable locations. Originals remain in that folder. WebP derivatives are in `public/media`.

| Website image | Supplied source |
| --- | --- |
| `home-exterior.webp`, `home-exterior-1280.webp`, `home-exterior-640.webp` | `hf_20260630_194222_5ee75e25-4f05-4def-ae13-3ae89d9b3ed0.png` (contact sheet 057) |
| `neighborhood.webp`, `neighborhood-640.webp` | `hf_20260820_185100_8dbd64f8-3069-44e0-88cf-b8a0b7a13cb1.png` (182) |
| `interior.webp`, `interior-640.webp` | `hf_20260820_185100_dbb5f27c-c2e5-4bf6-9b88-a59196b7f42e.png` (186) |
| `house-detail.webp`, `house-detail-640.webp` | `hf_20260820_185100_d883eb1d-9eb0-4113-bda4-524facac8fc2.png` (185) |

## Render mark

- `design/render-mark-master.png`: original output from the built-in image generator. Prompt summary: a clean R monogram in deep blue (#174B86) and orange (#F79432), on a white background, with no extra ornaments. Generated colors can vary slightly from prompt values.
- `public/media/render-mark.webp`: center-cropped, 256 × 256 opaque white WebP derivative.
- `public/media/render-mark-64.png`: center-cropped, 64 × 64 opaque white PNG derivative.

Derivatives were made from the preserved master using Sharp for cropping, resizing and format conversion. No originals were overwritten.

- `public/media/render-mark-color.webp` and `render-mark-light.webp`: 128 × 128 transparent marks cut from the owner-supplied `render-properties-logo-new.png` (color for light surfaces; light for navy surfaces). They replace the white rounded square in the public header, footer, workspace sidebar, mobile workspace header and admin header.

## Round two connection imagery

Generated with the Higgsfield connector (model `gpt_image_2_6`) on 2026-12-04 to show agent and loan officer connections and lead work rather than homes for sale. All people are synthetic; no real people, brands or identifiable places. Originals were kept outside the repository; WebP derivatives were made with Sharp (quality 60 to 72). No text or overlays were added.

| Website image | Prompt summary | Sizes |
| --- | --- | --- |
| `connect-handshake` | Loan officer and agent shaking hands in a bright office lobby | 1920, 1280, 640 (16:9) |
| `city-aerial` | Dusk aerial of a mid-size city and neighborhoods | 1920, 1280, 640 (16:9) |
| `agent-phone` | Agent reading a message on her phone in a lobby | 1280, 640 (3:2) |
| `partners-review` | Two professionals reviewing a tablet in a café | 1280, 640 |
| `loan-officer-desk` | Loan officer at a laptop in a modern office | 1280, 640 |
| `phone-map` | Professional using a map search on a phone | 1280, 640 |
| `partners-walking` | Agent and loan officer walking outside an office | 1280, 640 |
| `homeowners-consult` | Lending professional meeting a couple at a kitchen table | 1280, 640 |
| `team-meeting` | Small team meeting in a conference room | 1280, 640 |
| `workspace-desk` | Desk with laptop and notebook in a bright office | 1280, 640 |

- `public/media/social-share.webp`: 1200 × 630 crop of `connect-handshake` (round two; replaces the earlier `home-exterior` crop). No text or overlays.

Codex integration: `worker/seo.ts` `publicImages` now includes all 24 new round-two image/mark files; the replaced social-share image was already listed. This prepares verified hero imagery for the image sitemap after a separately approved production indexing opt-in. Preview images and pages remain noindex; no deployment or indexing settings were changed.


## Professional photography pass (replaces round-three candid styling)

After review, Aaron asked for more professional imagery: polished, brightly lit, high-end brokerage quality, still with no repeated faces. Every round-three people photo was regenerated under the same 27 filenames. The focus map and generated image positioning were updated for the new framing; the Worker allowlist is unchanged. The agent-onboarding image description now reflects the agent holding keys outside a home.

- Higgsfield `soul_2` (2k), 2026-12-05. Eight samples were approved by Aaron before the full set was made. All people are synthetic, not customers, agents or lenders. No real people, brands or identifiable places.
- Style: corporate lifestyle photography, 85mm look, soft window light, clean neutral grade, business attire, subjects not looking at the camera.
- Ten attempts were discarded and regenerated for invented on-image text, laptop or uniform logos, lettering on signs and vests, or an unbuttoned shirt.
- `open-house-sign` now shows an agent holding keys on a front walk (no sign, to avoid lettering). `inspector-basement` is cropped 12% from the left to remove an appliance label. `open-house-sign` and `movers-boxes` are mirrored.
- Derivatives: 16:9 at 1920/1280/640 and 3:2 at 1280/640 WebP, as before. `social-share.webp` is re-cut from the new `kitchen-showing`.
- Originals (2048 px): `/Users/pilksclaes/higgsfieldimages/render-properties-pro/` (outside the repository).

## Round three photography (replaced by the professional pass above)

Round-two photos reused one synthetic woman in nearly every image and read as stock/AI. Round three replaces every people photo on the public site and in every guide with a varied set: different people in each image (ages from twenties to sixties; Black, white, Latino, East Asian, South Asian, Middle Eastern, Filipino and Pacific Islander), ordinary real-world settings (kitchens, small offices, driveways, cafes, cars, basements) and candid 35mm documentary styling. No face is repeated across images.

- Generated with the Higgsfield connector, model `soul_2` (Higgsfield Soul 2.0, 2k), on 2026-12-05. All people are synthetic illustrations, not customers, agents or lenders. No real people, brands or identifiable places.
- Four first attempts were discarded and regenerated because they contained garbled lettering (a yard sign, a water-heater label, wall lettering) or a car badge.
- Original PNGs (2048 px): `/Users/pilksclaes/higgsfieldimages/render-properties-round3/` (outside the repository; file prefix = index below).
- Derivatives: Sharp, WebP quality 64–68, exact intrinsic sizes. Three images were mirrored so subjects sit on the photo side of the hero gradient (no text in those frames). `agent-lockbox` drops the bottom 14% (a garbled lockbox sticker); `agent-car-call` keeps the top 80% and left side (removes a car badge and plate).
- Each image has a focal point in `scripts/build-marketing.mjs` (`focus`), emitted as `object-position`.

| Website image | Content | Source index | Sizes | Edits |
| --- | --- | --- | --- | --- |
| `kitchen-showing` | Agent and loan officer laughing at a kitchen island during a showing | `00` | 1920, 1280, 640 (16:9) | mirrored |
| `lender-desk-call` | Loan officer on a phone call at a cluttered office desk | `01` | 1280, 640 (3:2) | — |
| `agent-lockbox` | Agent opening a lockbox at a brick house | `02` | 1280, 640 (3:2) | cropped |
| `inspector-basement` | Home inspector taking notes in a basement utility room | `27` | 1280, 640 (3:2) | — |
| `agents-walkup` | Agent and loan officer walking up to a house at golden hour | `28` | 1920, 1280, 640 (16:9) | — |
| `couple-paperwork` | Couple in their sixties reviewing mortgage paperwork at home | `05` | 1280, 640 (3:2) | — |
| `lender-office-laugh` | Loan officer laughing on a phone call in a small office | `06` | 1920, 1280, 640 (16:9) | — |
| `agent-vacant-home` | Agent typing on her phone in an empty living room | `07` | 1920, 1280, 640 (16:9) | — |
| `cafe-three-way` | Three professionals comparing notes at a coffee shop | `08` | 1920, 1280, 640 (16:9) | mirrored |
| `desk-notes` | Working desk with laptop, notebook and sticky notes | `09` | 1280, 640 (3:2) | — |
| `mixer-handshake` | Handshake at a local real estate networking event | `10` | 1920, 1280, 640 (16:9) | — |
| `reading-tablet` | Professional reading on a tablet at home | `11` | 1920, 1280, 640 (16:9) | — |
| `agent-car-call` | Agent making a call beside his car on a residential street | `30` | 1920, 1280, 640 (16:9) | cropped |
| `standing-desk-review` | Loan officer and agent reviewing a printed sheet at a standing desk | `13` | 1920, 1280, 640 (16:9) | mirrored |
| `kitchen-table-review` | Couple reviewing paperwork and a calculator at the kitchen table | `14` | 1920, 1280, 640 (16:9) | — |
| `team-standup` | Small team laughing in an informal office meeting | `15` | 1920, 1280, 640 (16:9) | — |
| `front-desk-call` | Team member answering a call at a brokerage front desk | `29` | 1920, 1280, 640 (16:9) | — |
| `open-house-sign` | Agent placing an open house sign in a front lawn | `17` | 1920, 1280, 640 (16:9) | — |
| `lender-signing` | Loan officer sliding a document to a young couple | `18` | 1920, 1280, 640 (16:9) | — |
| `movers-boxes` | Two movers carrying boxes up front steps | `19` | 1920, 1280, 640 (16:9) | — |
| `patio-coffee` | Two agents talking over coffee at a sidewalk cafe | `20` | 1920, 1280, 640 (16:9) | mirrored |
| `evening-reply` | Agent replying to a message at a home office desk | `21` | 1920, 1280, 640 (16:9) | — |
| `report-review` | Loan officer reading reports with a highlighter | `22` | 1920, 1280, 640 (16:9) | — |
| `headshot-session` | Photographer taking an agent headshot | `23` | 1920, 1280, 640 (16:9) | — |
| `phone-contacts` | Hands holding a phone above a printed contact list | `24` | 1920, 1280, 640 (16:9) | — |
| `inspector-roofline` | Home inspector pointing out a gutter to an agent | `25` | 1920, 1280, 640 (16:9) | — |
| `sidewalk-map` | Professional checking a phone map on a sidewalk | `26` | 1920, 1280, 640 (16:9) | — |

- `public/media/social-share.webp` is now a 1200 × 630 crop of `kitchen-showing` (same filename, so no allowlist change); `og:image:alt` and `twitter:image:alt` updated to match.
- Round-two files (`connect-handshake`, `agent-phone`, `loan-officer-desk`, etc.) are no longer referenced by any page but remain in `public/media` and in the Worker allowlist.

## Round three logo

The round-two note above is inaccurate: `render-mark-color.webp`, `render-mark-light.webp` and `render-mark.webp` are all the generated plain "R" monogram, not cuts of the owner logo. Round three uses the owner-supplied `render-properties-logo-new.png` (367 × 126, opaque navy #184586) directly:

- Background keyed to transparency with Sharp (distance-from-background alpha with colour decontamination). No redrawing or recolouring of the orange.
- `render-logo-light.webp` (367 × 94): mark + "Render" with the white lettering recoloured to site navy #102f54, for light surfaces (public header, app sign-in).
- `render-logo-dark.webp` (367 × 94): original white and orange, for navy surfaces (member sidebar, admin header).
- `render-logo-full-dark.webp` / `render-logo-full-light.webp` (367 × 126): full lockup with the "Real estate + Lending = Deals" tagline (footer uses the dark one).
- `render-logo-mark-light.webp` / `render-logo-mark-dark.webp` (128 × 128): the square R mark alone (mobile workspace header, phone mockup).
- `render-logo-icon-64.png`: the mark on its original navy tile, used as the public favicon.
- The old `render-mark*` files are kept in place (still in the Worker allowlist; the PWA manifest is untouched).

## Round three Codex integration

- Added all 83 photo variants and logo files listed in `CODEX-UIUX-ROUND3-REPORT.md` to the curated Worker image allowlist. This does not enable indexing; the production opt-in gates are unchanged.
- Replaced `public/pwa/render-icon-192.png`, `render-icon-512.png`, and `apple-touch-icon.png` (180 px) with the owner's white/orange mark on its original `#184586` navy background. Existing manifest, Apple touch icon link, notification icon path and service-worker behavior remain unchanged.
- Icons are deterministic resized derivatives of the original owner's raster file: a 94 × 94 crop at (0, 0), centered at 54% of each square output's width. No generated reinterpretation or redrawing was used. The original source file is unchanged. It is a small raster source, so the 512 px derivative is upscaled; a vector master would improve large-size sharpness.
- All three PNGs are opaque and dimension-checked. Their visible logo pixels remain inside the centered 40%-radius maskable safe circle; measured maximum radius is below 33.5% at each output size. The operating system applies the final icon shape.
- Photo selection remains subject to Aaron's approval before merge or publication to the shared testing site.
