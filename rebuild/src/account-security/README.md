# Member account security

`AccountSecurity` verifies the current password using a separate, in-memory
client before updating it, so it does not downgrade the user's current session.
It sends `current_password` to Auth. Enable Auth's **Require current password**
setting and test it too: the browser check does not protect direct API requests.
Pass `mfaEnforced` only after all signed-in member entry points enforce AAL2 when
verified factors exist; enrollment without a challenge gate is misleading.

The password feature requires at least 12 characters in this UI; configure
server-side password policy independently. Changing passwords and enrolling MFA
may affect other sessions. Sign-out of other devices revokes refresh sessions;
already issued access tokens remain valid until expiry.

No account deletion is implemented. Secrets from authenticator enrollment stay
in component memory. See Supabase Auth's password-security and MFA docs before
launch.
