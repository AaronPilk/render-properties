# Private contacts and invitations

## Application integration

- `Contacts({ client, userId, roles })` renders the private address book at `/app/contacts`.
- `InviteAcceptance({ client, userId, roles })` renders `/app/invite#token=...` after sign-in.
- `invite-route.ts` preserves an invitation in same-tab session storage for up to one hour during authentication. There is no local-storage fallback. Ordinary password sign-in keeps the original fragment; if email confirmation opens a different tab, the recipient can reopen the original invitation.
- Component state is keyed to the authenticated user so switching accounts clears selections, drafts and prepared links.

## Import and privacy

The browser Contact Picker, where available, opens from an explicit click. It shares only the contacts and name/email/phone fields selected by the person. The web app cannot silently import a whole phone address book or promise native iOS contacts access. Other browsers receive manual and CSV options. CSV columns are `name,email,phone`; only name and at least one email/phone are required. Every path shows a review and selection step before saving.

Limits: 1 MB CSV, 1,000 contacts per review, 100 contacts per database request, 5,000 contacts per account, search pages of 25. Imports deduplicate email case-insensitively and phone by digits within the owner's account. They do not look up other Render accounts or publish a directory profile. Shared household email/phone details are treated as duplicates. International/national prefix normalization is not inferred.

Only the owning, currently authorized member at the required MFA assurance can read contacts. Writes use authenticated RPCs; direct browser table writes are denied. Removing contacts removes their invitation links, while existing connections remain.

## Invitations

Preparing a link creates no email, text message or push notification. The owner chooses Copy, OS Share, or an email/text composer and sends it themselves. The interface reports link status, never delivery status. Contact Picker and share/composer behavior still need real iOS/Android browser and native-package testing.

- Invitations are for current complementary realtor/lender roles. Vendors can keep contacts but cannot create these connection invitations.
- A random 64-character token is returned once; the database stores only its SHA-256 hash. Links carry tokens in a fragment rather than a query string. Do not add analytics, error logs or third-party scripts that capture fragments or RPC bodies.
- Links expire in seven days. Regenerating revokes unused older links for that contact; explicit revocation and deleting the contact also invalidate them. Tokens are single-use.
- Email invitations require the accepting user's current Supabase Auth email to be confirmed and equal the contact's email. The recipient explicitly accepts before a connection becomes approved.
- Phone-only links do not verify phone ownership. Redemption creates a pending request from the signed-in recipient to the inviter, requiring the inviter's approval. Existing active connections/requests are reused without bypassing their approval state.
- Invalid, expired, revoked, used and wrong-email invitations use the same unavailable response. Preparing links does not disclose whether a recipient already has a Render account.
- A rolling 100-link issuance limit is serialized per owner. Recipient-free issuance metadata survives contact deletion so delete/reimport cannot reset the cap. Records cascade when the account is deleted. There is no scheduled pruning job yet; older issuance metadata may be pruned by a future server-only retention job after the 24-hour enforcement window.

## Verification

- `node --test tests/contacts.test.mjs`: CSV, deduplication, chunked imports, partial-failure recovery, token format and auth continuation TTL.
- `sh tools/test-database.sh`: actual local PostgreSQL policies and RPCs, owner isolation, role/MFA revocation, email confirmation, phone pending requests, expiry/revocation/replay, atomic contact limits and invite-limit deletion regression.
- `python3 supabase/tests/contacts_concurrency.py`: two overlapping real database sessions prove single-use acceptance and final-slot invitation quota serialization.

All fixtures use synthetic identities in disposable socket-only PostgreSQL. No hosted customer data or external messages are used by these tests.

Browser capability references: [MDN Contact Picker](https://developer.mozilla.org/en-US/docs/Web/API/Contact_Picker_API), [Chrome Contact Picker](https://developer.chrome.com/docs/capabilities/web-apis/contact-picker), [MDN Web Share](https://developer.mozilla.org/en-US/docs/Web/API/Web_Share_API).
