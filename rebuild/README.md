# Render Properties rebuild

Separate development foundation for the public Render website and member workspace. This is an early preview; it is not a replacement for the existing service.

## Local development

Install dependencies with `npm ci`, run `npm run dev`, and use `npm run build`, `npm run lint`, and `npm test` for checks. The Cloudflare Worker serves the public homepage at `/`, the workspace preview at `/app/`, and sign-in at `/app/sign-in`. Public routes not yet implemented return 404. Production-like routing should be checked using the built Worker with Wrangler, since Vite's development server may handle asset routes differently.

The public homepage is initial HTML rather than a JavaScript-rendered empty shell. It is marked `noindex` while under development. Worker preview hostnames and workspace routes also return an `X-Robots-Tag` noindex header. Indexing directives are not access controls. Before a future launch, review the `noindex` setting, canonicals, robots and sitemap, old-to-new URL redirects, and all page content. The current site is not ready to be indexed or used for lead intake.

## Supabase configuration

The sign-in foundation is unconfigured by default. Copy `.env.example` to `.env.local` and fill in the URL and **publishable** key for a separately designated development or staging project. Browser variables are public: never put a service-role/secret key, database password, provider credential, or real customer data in them. No live users, database tables or integrations are installed by this repository.

The workspace is still a sample preview. A client-side session or role selector does not protect data. Before enabling real customer access, implement and test server-side authorization and row-level security; verify account recovery, email delivery, logging, and administrator MFA. See `src/auth/README.md`.

The existing production website, domain and customer data are not affected by local development.
