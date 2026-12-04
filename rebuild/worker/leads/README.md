# Consumer inquiry foundation

The buyer, seller and refinance inquiry flows are not connected. `unavailableLeadIntake` deliberately does not consume request bodies and returns a no-store 503 for POST; it has no persistence or side effects. It is not routed from the deployed Worker. `validateLeadDraft` is an isolated, deliberately narrow draft shape: the only required field is the inquiry kind, and its optional contact and location properties are not the final business requirements. It rejects unknown properties, including financial details. The existing financial questionnaire and consent terms must be specified and reviewed before expanding it.

Before enabling real intake:

1. Agree the fields and purposes for each inquiry type, privacy notice, retention, access and any call/text consent. Treat data from refinancing as sensitive.
2. Enforce a small request body limit while streaming before JSON parsing; reject unsupported content types and malformed JSON. Do not trust `Content-Length` alone. Add origin/CSRF controls as appropriate for the submission method.
3. Apply production-grade, shared rate limiting and verified bot protection at the edge. An in-memory counter per Worker isolate is not reliable for global throttling. Fail safely when a required control is unavailable; evaluate accessibility and privacy impact.
4. Store submissions only in a dedicated secure system with encrypted transport, restricted service credentials, tenant-aware authorization, audit logs and backups. Never expose service credentials to browsers. Keep personal data, raw payloads and secrets out of application logs and error responses.
5. Ensure retries cannot create duplicate leads or duplicate downstream calls/messages. Use server-generated identifiers and a durable idempotency approach when persistence and delivery are designed.
6. Test validation, request limits, rate limiting, consent, authorization boundaries, storage failures, retries and empty/malformed input with synthetic data. Verify real delivery is disabled in development and staging.

The draft validator is not proof that an inquiry is complete or eligible for outreach. Enable no submission flow until these controls and the product rules are implemented and verified.
