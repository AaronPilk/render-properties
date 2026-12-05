# Render UI/UX pass: report for Codex

Branch: `codex/claude-uiux`. Nothing is pushed, merged or deployed.
Scope: presentation only, across the public site, the member workspace and the admin dashboard. No backend, schema, RLS, worker, auth logic, MFA, `data.ts`, config, secrets, flags or customer data were changed.

## What to do

1. Pull the branch, run `npm ci && npm test && npm run lint && npm run build` in `rebuild/`, and check that you get the same results as below.
2. Review the diff in the order below. Most of it is CSS.
3. Decide on the open items under "Decisions needed" and "Backend dependencies". Build none of them as working features until the owner signs off.
4. Merge through your normal PR review. Do not deploy as part of this work.

## Results on this branch

- `npm test`: 223 tests, 223 pass, 0 fail.
- `npm run lint` (oxlint): exit 0, no findings.
- `npm run build`: succeeds for both the client and the worker bundle.
- Screenshots of 17 screens at 1440px and 390px: no page errors and no horizontal overflow. The signed-in screens used a local Supabase stub with synthetic "Sample" data. No real accounts, passwords, TOTP codes or invite tokens were used.

## Changed files

### Public site

`scripts/build-marketing.mjs` (templates), `scripts/marketing-content.mjs` (CTA copy only), `public/marketing/site.css` (rewritten), `public/marketing/site.js`, and the generated HTML in `public/marketing/`. Regenerate the HTML with `node scripts/build-marketing.mjs`; never edit it by hand.

**Navigation.** The header is now three floating pills: the logo, the page links, and the actions (Sign in, plus a primary "Create account" button). On phones it shows a "Join" button and a menu.

**Home page.** The page is built to move a visitor toward an account:

1. Full-bleed hero photo with a frosted card. It opens with one plain sentence on what Render is. The primary button is "Create your account", the secondary is "Put it on your phone", and there is a sign-in link for existing members.
2. A phone mockup of the workspace. It keeps the `data-role-preview` and `data-role-panel` toggle hooks and the "Illustrative workspace with sample data" caption.
3. Three numbered steps: create an account, build your profile and request a role, then connect.
4. Role cards for loan officers, agents and service professionals.
5. A feature grid covering location-first search, connections, messages, shared leads and notifications.
6. "Add Render to your Home Screen", with install steps for iPhone and Android.
7. Homeowner guides, resources, FAQ and a closing call to action.

**Inner pages.** Each page has a photo masthead with a glass card. Professional pages get "Create your account" plus "Explore the details". Consumer pages keep "Start an inquiry" only. Steps are numbered, the call to action sits in a dark card, and the FAQ is restyled.

**Every account link goes to `/app/sign-in?start=account`.**

**Kept, and still covered by tests:**

- one H1 per page, `noindex, nofollow`, and the footer line "Preview of the new Render website";
- the breadcrumb markup the SEO transform depends on;
- visible FAQ markup that matches the FAQPage JSON-LD exactly;
- all 18 page paths and the homepage links to the six original pages;
- the inquiry form stays disabled: `<fieldset disabled>`, required consent, `data-inquiry-form`, `data-inquiry-status`, `data-challenge` and `inquiry.js`.

**Performance.** Google Fonts are removed from the public site and the app; both now use the system font stack. Images keep their srcset and sizes, the hero image keeps `fetchpriority`, and everything below the fold stays lazy-loaded.

**Motion.** Sections reveal once as you scroll to them, and buttons give a 160ms press response. Everything stays visible without JavaScript, and reduced motion turns the reveals off. Glass surfaces have opaque fallbacks for reduced transparency, high contrast and forced colors.

### Sign-in screen

`src/auth/AuthScreen.tsx` and `src/auth/auth.css`.

- **Codex, please review this one.** The only logic touched is the initial `useState` value. When the path is the sign-in path and the URL has `?start=account`, the screen opens on the sign-up form instead of the sign-in form. `route.ts`, the auth calls, sessions and MFA are untouched.
- Added a one-line explanation under each title, an "Already have an account? Sign in" link on the sign-up form, the real Render mark, and a photo background.

### Member workspace

`src/index.css` (shared tokens), `src/workspace/Workspace.tsx`, `src/workspace/workspace.css`, and the feature stylesheets.

- **Shared tokens** in `src/index.css`: `--rp-blue`, `--rp-navy`, `--rp-orange`, `--rp-sand`, the radii, the layered shadows, `--rp-ease-out`, `--font-display` and `--font-text`.
- **Feature stylesheets:** I replaced Manrope and DM Sans with the token fonts and folded six near-duplicate blues into Render blue (#174B86). The focus ring is now Render orange everywhere.
- **Sidebar:** grouped into Discover, Your work and Account. The current item is shown as a white pill. The footer now shows the account's name instead of "Connected workspace". Leads now uses an inbox icon instead of the shield.
- **Overview:** the welcome card is navy with orange buttons. I removed the decorative drifting circle. The "Counts show up to 50 records" disclaimer is kept.
- **Phone tab bar:** now a floating pill. The same four destinations plus More are still there.
- **Messages:** your own messages now show in a navy bubble.
- **Unchanged:** every section, route, permission state and API call.

### Admin dashboard

`src/admin/AdminWorkspace.tsx` and `src/admin/admin.css`.

- **Grouping:** the panels are now in four sections, with a sticky bar that links to each:
  - Overview: totals and recent leads;
  - People and access: role review and the sub-account queue;
  - Leads: inquiry inbox, lead access, lead ownership and contact sharing;
  - Billing and territories: billing records, the Stripe link, and territories with ZIP routing.
- **Every panel, gate and state is still there.** ProvisioningQueue moved up into "People and access". The forbidden, MFA and error states are unchanged.
- **ZIP routing still shows "Off".** It stays configurable and is unchanged.
- **Header:** now a floating navy pill with the Render mark.

## Decisions needed (owner or Richard)

1. **Consumer accounts.** Pilk wants visitors who are buying or selling to sign up as well, but the app only has professional roles (agent, lender, vendor). Today consumer pages lead to the disabled inquiry form. No consumer sign-up was invented.
2. **App stores.** "Download the app" is presented as adding Render to the Home Screen, because native apps don't exist. The FAQ still says so. Store badges should be added only once the store listings are real.
3. **SEO titles.** Several titles are short, around 30 to 40 characters, against the SOP's target of 50 to 60. One example is "Territories | Render Properties". Copy and titles were left as they were apart from the call-to-action text.

## Backend dependencies (describe only, do not fake)

1. **Sign-up entry route.** The `?start=account` read in `AuthScreen` is a UI shortcut. If you'd rather have a dedicated `/app/sign-up` route, add it in `src/auth/route.ts` with tests, then point the public links at it. The links live in the `signUp` constant in `build-marketing.mjs`.
2. **Home Screen install from the public site.** The web manifest is linked only from the app's `index.html`, scoped to `/app/`. The install steps on the home page send people to `/app/` first, which is correct today. A real "Install" prompt would need a `beforeinstallprompt` handler in the app, plus a decision on whether to show it before sign-in.
3. **Push from the marketing copy.** The copy says notifications work "on supported devices" and that members can turn device notifications on or off for each device. Members cannot choose individual update types; that claim was removed in round two. Check this wording again if the push scope changes.
4. **Media.** No new images were added; every image is already in `/public/media/`. If you add hero assets later, put them in the sitemap's image allowlist.

## Remaining UI issues

- The feature panels inside admin and member profile (billing, territories, contact permissions, provisioning) only got the token colors and fonts. Their internal layouts are still long forms and would benefit from their own pass.
- Inner-page section items are now shown as numbered cards, even where the items aren't a sequence, such as "Questions to ask". If you want, render unnumbered cards for sections that are not steps.
- On phones, the Overview stat cards and the directory filter panel are tall. Collapsing the filters behind a "Filters" button would help.
- The mobile hero pushes the phone mockup below the fold. That is deliberate, so the call to action stays first.

## Checklist for Codex before merge

- [ ] Same test, lint and build results as above.
- [ ] `git diff --stat` shows no files under `supabase/`, `worker/`, `**/data.ts`, `.env*`, wrangler config or the service worker.
- [ ] Spot check `/`, `/for-loan-officers`, `/buy-property` (form still disabled), `/app/sign-in?start=account` (opens on sign-up), `/app/` and `/app/admin`, at desktop width and at 390px.
