# Render Properties rebuild

Separate public website, authenticated member workspace, and MFA-protected administration built with React, TypeScript, Supabase and Cloudflare Workers. The development deployment uses synthetic accounts; legacy customer data has not been imported.

- [Build status and remaining work](BUILD-STATUS.md)
- [Server configuration and activation](SERVER-CONFIG.md)
- [Hosted synthetic API tests](tools/HOSTED-SMOKE.md)
- [Database authorization model](supabase/README.md)
- [SEO configuration](worker/SEO.md)

## Development

Run `npm ci`, then `npm run dev`. Check `npm test`, `npm run lint`, `npm run build`, and `sh tools/test-database.sh` before deploying. Database tests require local PostgreSQL tools and create a disposable, socket-only cluster. They do not connect to a remote database. Hosted smoke tests require separate explicit opt-in.

`/` serves the public website; `/app/` serves the signed-in workspace; `/app/admin` requires a current database admin role and MFA. Missing public routes return 404. Public pages have server-delivered HTML and the preview remains noindex. Production SEO and redirect activation are explicit settings.

Copy `.env.example` to `.env.local` for local public Supabase configuration. Only the exact standalone preview host has a checked-in publishable configuration fallback. Server secrets belong in Cloudflare's secret manager, never in `VITE_` variables, source control, logs, or frontend packages.

See BUILD-STATUS.md for implemented behavior and outstanding work. A passing build does not establish release readiness.
