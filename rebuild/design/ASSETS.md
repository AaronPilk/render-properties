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
