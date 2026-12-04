# Local, aggregate-only migration dry run

`reconcile.py` reads a legacy PostgreSQL **text** dump with `COPY ... FROM stdin` sections and a CSV containing one recognized email column. The source schema identifies people in `public.users`, selected photos through `users.user_avatar_id` → `public.user_avatars`, and professional relationships in `public.matches`. The existing code attempts to use `public/profile_pictures/<name>` and has a separate fallback, so a local missing photo is not necessarily a lost photo.

Example with synthetic fixtures or an expressly authorized local export:

```sh
python3 -B tools/migration/reconcile.py --snapshot /local/path/snapshot.pgsql --csv /local/path/users.csv --media-dir /local/path/profile_pictures
```

Omit `--media-dir` when files have not been supplied. The tool prints aggregate JSON to standard output and does not modify the inputs, write a report file, contact a network, import users, or output account details. In-memory SQLite indexes hold identifiers and normalized emails for the duration of the process; no user information is intentionally stored on disk. If the output is redirected to a file, protect it appropriately because counts may still reveal business information.

The report counts user roles, CSV matches by normalized email, ambiguous or missing emails, referenced/missing/deleted or mismatched avatar records, optional local image presence, and matches with missing users. Email matching is heuristic, not proof that accounts correspond. Local file checks never fetch the fallback remote image and guard against path traversal. If no photo folder is provided, files are marked unchecked; a missing local file may still be in remote storage.

This first slice does **not** establish that exports are complete or current, reconcile profile details, consent, user statuses, all match states, territory ownership, historical leads, financial information, files outside selected avatars, billing links, passwords, or the final migration. It does not produce a user mapping or change records. The CSV may require adapting recognized header names after inspecting its actual format. The snapshot must be a PostgreSQL plain-text COPY dump matching the legacy table names and required columns; SQL INSERT, compressed, custom-format and encrypted dumps are unsupported. If snapshot sections or CSV data are malformed, it fails with a generic error instead of reporting row contents.

Run synthetic-only tests:

```sh
python3 -B -m unittest discover -s tools/migration -p 'test_*.py' -v
```
