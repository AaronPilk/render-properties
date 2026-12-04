# Admin inquiry review

`InquiryInbox` is an isolated component for the admin workspace. It accepts an authenticated Supabase client and optional `onConverted` callback so the parent can refresh its lead list and access controls after conversion. It loads at most 100 of the newest inquiries. Every RPC verifies the current database admin role and an AAL2 session; UI access is not a security boundary.

A manual conversion creates a lead with inquiry type and location, plus a server-owned unique inquiry-to-lead record with actor and time. The source inquiry is row-locked and repeated conversion returns the same lead ID; the mapping and lead insert are one transaction. No member access, lead ownership, automation, billing or notifications are created. Admin grant/revoke remains a separate workflow. The mapping acts as an audit record but is not tamper-proof against database owners; retention and deletion policy must be designed before production.

Contact information stays in the server-owned inquiry table and is displayed only in the AAL2 admin inbox. It is not copied into `leads` or exposed to assigned members. A separate, explicitly authorized lead-detail workflow must be designed and tested before professionals can view or work contact details. Consent shown here is the narrow inquiry-contact statement, not permission for automated or promotional outreach. Validate privacy, retention, access and consent requirements before real data is accepted.

The inquiry API is still disabled by default and actual submission, Turnstile, rate-limiting and hosted authentication remain unverified. The SQL test uses synthetic fixtures and must run in a disposable database; one-client tests cannot establish concurrent conversion correctness. No live data or external systems are used.
