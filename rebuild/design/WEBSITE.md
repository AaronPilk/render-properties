# Public website implementation

Updated December 4, 2026.

## Design and content

Round two (December 4, 2026): photo-led and editorial. One floating glass navigation bar with an unboxed logo, full-bleed connection imagery with white type, hairline rules instead of gray boxes, small radii (8 to 14px), orange as the action and accent color (`#b35600` for small orange text on white), and scroll motion that collapses to opacity under reduced motion. Numbered items are used only for real sequences (`sequence: true` on a section). It uses Render Properties' own product model and copy, not RendProp's imagery product, pricing or testimonials. The public website and authenticated member application remain separate.

There are 19 public content pages: home; two professional audiences; how it works; lead management; connections; territories; resource hub and three guides; about; contact; three consumer journeys; and three professional onboarding guides. An additional template provides an actual 404 response for missing public navigations. The homepage workspace illustration contains explicitly labeled sample data. It is not a screenshot of a real customer account.

## Authoring

- Edit page copy in `scripts/marketing-content.mjs`, guides in `scripts/marketing-guides.mjs`, and shared templates/homepage in `scripts/build-marketing.mjs`.
- Guides carry `category`, `published`, `author`, an answer-first `answer` summary, optional `sources`, and render an Article JSON-LD block. New guides are exported as `stagedPages`: generated and linked, but not served until their paths are added to `worker/seo.ts` `publicPaths` and moved into `pages`.
- `npm run site:build` generates the complete public HTML under `public/marketing`. Build and test scripts run the generator automatically.
- Keep generated HTML committed so the source snapshot can be inspected directly.
- Every content page has its own title, description and H1, crawlable links, visible Q&A with matching structured data, and social metadata. Canonical and business/breadcrumb schema are added only by the configured production Worker.
- The initial content was written on December 4, 2026. The fixed initial `render:last-modified` value is not a deployment date. Set a page's `lastModified` when its substantive content changes; do not update dates merely because the site is deployed.
- Sources can be included with the optional `sources` array. Refinancing education links to the CFPB's consumer guide. Product copy and financial copy still require business-owner/qualified review before public launch.
- `public/marketing/site.js` progressively enhances the mobile menu and labeled workspace example. Navigation and content remain available without JavaScript.
- Consumer forms retain the existing consent, challenge, rate-limit and server-controlled availability behavior. They do not collect financial account details.

## SEO and launch

See `worker/SEO.md` for the exact production opt-in settings and `design/SEO-MIGRATION.md` for old URL handling. The workers.dev preview intentionally remains noindex. The sitemap, curated-image entries and supplementary llms.txt are produced only on the approved canonical production origin with a reviewed route list. Native mobile-app availability, unconfigured provider automation, lead guarantees, pricing and unverified company claims are not advertised.

## Verification

- 183 Node tests passed after the website work, including metadata uniqueness, all local navigation targets, FAQ schema/content agreement, protected inquiry defaults, canonical host isolation, image sitemap verification, and real 404 behavior.
- TypeScript build and lint passed.
- The actual local Worker returned correct public/resource/404 responses and retained preview noindex.
- Responsive CSS, reduced motion/transparency/contrast fallbacks, focus states and touch targets were source-reviewed. Automated browser attachment failed with the Codex network-policy configuration error, so rendered desktop/mobile testing and measured Core Web Vitals remain outstanding. Do not report Lighthouse scores or browser testing as complete.
- The legacy production site, DNS, customer records and connected-provider settings were not changed by this work.
