# Server configuration

Target the separate rebuild Worker and new development Supabase project. Use test services first. Integration flags are checked in as `false`.

## Browser and Auth

`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are public build inputs. The exact preview host has a public fallback in `src/auth/preview-config.ts`. Never prefix service/provider secrets with `VITE_`.

Set Supabase Auth Site URL to the intended origin. Allowlist exact callbacks `/app/auth/confirm` and `/app/auth/reset-password`. The user added preview callbacks and reported updating Site URL; dashboard state and delivery still need verification. Configure SMTP, recovery, abuse controls and leaked-password protection before real users.

## Worker variables and secrets

| Name | Storage | Purpose |
| --- | --- | --- |
| `APP_ORIGIN` | Variable | Exact HTTPS origin for intake |
| `SUPABASE_URL` | Variable | New development project URL |
| `SUPABASE_SERVICE_SECRET` | Secret | Server integration RPC access |
| `TURNSTILE_SITE_KEY` | Variable or secret | Public widget key |
| `TURNSTILE_SECRET_KEY` | Secret | Token verification |
| `INQUIRY_INTAKE_ENABLED` | Variable | Explicit intake activation |
| `STRIPE_WEBHOOK_SECRET` | Secret | This environment's signature secret |
| `STRIPE_SECRET_KEY` | Secret | Test-mode restricted subscription-read key |
| `STRIPE_WEBHOOKS_ENABLED` | Variable | Webhook and scheduled reconciliation activation |
| `STRIPE_LIVEMODE` | Variable | Explicit false for tests; must match credentials/events |
| `HIGHLEVEL_API_TOKEN` | Secret | Agency credential |
| `HIGHLEVEL_COMPANY_ID` | Secret | Agency company ID |
| `HIGHLEVEL_ENABLED` | Variable | Process manually requested provisioning jobs |

Use Cloudflare's secret manager or interactive `wrangler secret put NAME`. Never paste values into command history, chat, Git or frontend files. `.dev.vars.example` lists names; actual `.dev.vars` is ignored. New Supabase opaque secret keys use the `apikey` header; only legacy JWT service keys also use a bearer header.

`INQUIRY_RATE_LIMIT` is a Worker binding defined in `wrangler.jsonc`. Every-five-minute jobs process bounded batches only when explicitly enabled and configured. Logs contain aggregate outcomes, not contacts or payloads.

## Endpoints

- `/api/health`: deployment health only, not provider connectivity.
- `/api/inquiries/config` and `/api/inquiries`: unavailable until all required controls are configured.
- `/api/webhooks/stripe`: configure in the matching Stripe test account. Records supported subscription events for fresh reconciliation; no connected-account contexts or charging.

HighLevel has no public job-runner endpoint. An MFA admin requests provisioning; the conditional schedule processes it. For uncertainty, independently inspect the provider before recording confirmed-created/confirmed-absent. Waiting periods reduce overlap but do not prove provider failure.

Production SEO/domain settings are in `worker/SEO.md`. Development configuration does not require changing current production DNS.
