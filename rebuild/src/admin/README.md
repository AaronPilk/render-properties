# Administration

The new database's admin workspace provides totals, recent leads, role review, inquiry conversion, explicit lead access, lender allocation, per-professional contact permission, Stripe account linking/status, territory grants and HighLevel provisioning/reconciliation controls.

Each admin RPC requires a current database admin role and `aal2` assurance. UI links do not authorize operations. Admin roles are provisioned through a trusted process, never editable user metadata or signup. Supported mutations write audit records.

Dashboard policies allow MFA admins to read complete profile, lead and match rows via the Data API. Review new columns before adding sensitive data. Messages and private notes have narrower participant/author rules; administration is not a blanket conversation-access role.

TOTP enrollment/challenges are supported. Setup secrets stay in memory, with a private synthetic fixture for automated testing. Lost-device recovery, factor removal and a production support procedure remain outstanding.

SQL and hosted API tests cover AAL1 refusal, AAL2 access, current-role revocation, self-escalation denial and supported operations. Browser UI, delivery and real providers need separate validation. See `../../BUILD-STATUS.md`.
