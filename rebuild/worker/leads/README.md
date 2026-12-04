# Consumer inquiry intake

The Worker routes `GET /api/inquiries/config` and `POST /api/inquiries` to the protected intake handler. Checked-in configuration disables both until the activation flag, service secret, Turnstile keys and rate-limit binding are present. Missing controls return 503.

The handler enforces exact same origin, JSON content type, a streaming 4 KiB limit, supported fields, required name/email and inquiry-contact consent, a UUID idempotency key, edge rate limiting, and server-verified Turnstile action/hostname. Storage uses the service-only `submit_consumer_inquiry` RPC, applied to the isolated rebuild project. Browser roles cannot directly read or write inquiry storage. The Worker sends no email, text or calls.

The Cloudflare binding allows five attempts per minute per edge-provided IP. Cloudflare limits are distributed and approximate, not a strict global counter. Verify the widget, binding, retries and storage together before opening intake.

## Consent and sharing

The forms record `inquiry-contact-v1`: “I agree that Render may use these details to contact me about my inquiry.” This does not establish automated/promotional outreach permission or unrestricted sharing with independent professionals.

An administrator can manually convert an inquiry to a lead. Contact disclosure separately requires an MFA administrator to record verified permission for one professional with supporting evidence, plus that professional's current role and lead access. Revocation takes effect on the next read. Removing/regranting lead access does not erase the separate permission record; revoke it explicitly when permission is withdrawn.

Financial questionnaires, automated follow-up, retention rules and final public privacy/consent content remain product work. The legacy `unavailableLeadIntake` helper remains a disabled-path test fixture; the Worker uses the protected handler.

Unit tests cover bounded input, validation, controls and failures with synthetic data and mocked services. SQL tests verify idempotency and authorization; hosted API tests verify synthetic contact sharing. Browser intake and actual Turnstile delivery have not been verified.
