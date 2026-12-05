# Server configuration

Target the separate rebuild Worker and new development Supabase project. Use test services first. Intake, Stripe and HighLevel flags are checked in as `false`; the rebuild preview is configured with `PUSH_ENABLED=true`. Push remains opt-in per device and requires working VAPID keys, the server database key and the scheduled job.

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
| `PUSH_ENABLED` | Variable | Enable the preview web-push job and public configuration when all required settings are valid |
| `VAPID_PUBLIC_KEY` | Variable or secret | Public application-server key returned by the push configuration endpoint |
| `VAPID_PRIVATE_KEY` | Secret | Web-push signing key; never expose to browser or Git |
| `VAPID_SUBJECT` | Variable or secret | Operator contact for VAPID, a `mailto:` address or HTTPS URL |

Use Cloudflare's secret manager or interactive `wrangler secret put NAME`. Never paste values into command history, chat, Git or frontend files. `.dev.vars.example` lists names; actual `.dev.vars` is ignored. New Supabase opaque secret keys use the `apikey` header; only legacy JWT service keys also use a bearer header.

`INQUIRY_RATE_LIMIT` is a Worker binding defined in `wrangler.jsonc`. Billing/HighLevel jobs run every five minutes. Push uses a separate once-per-minute invocation, claims at most 20 deliveries and sends at most four concurrently. These bounds keep push within 41 outbound requests per invocation. Actual delivery capacity and CPU use still need load validation. Logs contain aggregate outcomes, not contacts or payloads. The new preview has its VAPID keys and development Supabase server key configured in Worker secrets. Hosted public configuration and database RPC checks passed; real-device delivery remains a release check.

## Endpoints

- `/api/health`: deployment health only, not provider connectivity.
- `/api/push/config`: GET-only public configuration; returns the public VAPID key only when push is enabled and all required settings are valid. It never returns the private key or Supabase secret.
- `/api/inquiries/config` and `/api/inquiries`: unavailable until all required controls are configured.
- `/api/webhooks/stripe`: configure in the matching Stripe test account. Records supported subscription events for fresh reconciliation; no connected-account contexts or charging.

HighLevel has no public job-runner endpoint. An MFA admin requests provisioning; the conditional schedule processes it. For uncertainty, independently inspect the provider before recording confirmed-created/confirmed-absent. Waiting periods reduce overlap but do not prove provider failure.

Production SEO/domain settings are in `worker/SEO.md`. Development configuration does not require changing current production DNS.

## Web-push operations

The signed-in user explicitly enables notifications on each device and accepts the browser permission prompt. iPhone and iPad web push requires opening the site as an installed Home Screen web app. Users can disable a registered device from the notification panel and manage browser/OS permissions separately. Subscriptions are session-bound, expire after at most 30 days, and need explicit re-enrollment after a new session or expiration. Up to ten active devices can be registered per account.

The scheduled job sends a generic update with no lead or message details; the app remains responsible for access checks. Events are not backfilled, transient errors have bounded retries, and an accepted provider response does not prove display on a device. Changing VAPID keys requires old subscriptions to be disabled and re-enrolled. Set `PUSH_ENABLED=false` and deploy the rebuild Worker to stop new sends; this is independent of a member disabling a device. Real-device delivery has not yet been verified.

Web push in a Home Screen PWA does not configure native iOS or Android app push. Native packaging, permissions, provider credentials and testing are separate release work. See `src/push/README.md` for implementation details.
