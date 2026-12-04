# Local database foundation

This directory contains an initial migration and synthetic authorization tests. It has not been applied to the hosted Supabase project. Use a disposable local PostgreSQL or isolated Supabase development environment; do not import customer data into a public or unverified instance.

## Current permissions

- Authenticated users can create their own profile and read/update only their own profile. Client inserts and updates are restricted to explicitly granted profile columns. Initialize with an insert and subsequently update safe columns; a generic upsert may attempt to update the protected `user_id` column. Basic size limits constrain user-editable text.
- Users can read their own `user_roles` and `organization_memberships`, and the organizations to which they belong. Users cannot create or modify their own roles or memberships.
- Users can read a lead only with a matching, unrevoked `lead_access` row, and can read only their own grant rows. Users cannot create leads, grant access, change lead status or revoke access through the public client API.
- A match is visible to its requester and recipient. Client creation or mutation is not yet granted. An admin role does not automatically bypass these policies; administrative workflows need explicit, audited authorization.
- No anonymous public read, lead intake, public profile directory, messaging, storage, billing, migration import or provider integration is implemented. The profile `avatar_path` is server-managed and is a reference only; it is not a storage access policy. Validate ownership before linking or serving any file.

The organization membership role and lead/match status values are placeholders, not final business rules. The profile fields may contain personal information, so profile reads are private. `service_role` has full access and bypasses RLS in Supabase; its secret must remain exclusively on trusted servers. Any server operation using that role must independently verify the caller's identity and authorization, validate input, audit sensitive actions, and be tested before use.

## Verification

`tests/workspace_rls.sql` inserts synthetic identities and exercises positive and negative RLS cases within a transaction, then rolls back. It covers profile isolation and ownership transfer, self-granted admin and lead access, organization membership, lead revocation, match participation and anonymous table privileges.

On December 4, 2026 the migration and tests passed on an isolated temporary local PostgreSQL server using `tests/postgres_auth_stub.sql` for a minimal mock of Supabase roles and `auth.uid()`. That check verifies PostgreSQL policies; it does not verify actual Supabase Auth behavior, API exposure, project settings, storage policies, or production readiness. Do not run the auth stub on a real Supabase instance. Next, run the migration and tests against an isolated Supabase development stack and run the current security advisors before connecting real data.

## Remaining work

Confirm lead ownership, match lifecycle, organizational permissions, administrative roles, data retention and public profile visibility before implementing workflows. Add narrowly scoped server operations, authorization tests for those operations, storage access controls, audit logging, migration and reconciliation, and provider sandbox integrations. Never run historical queued jobs or trigger messages during import.
