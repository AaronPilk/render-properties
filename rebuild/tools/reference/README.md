# Private directory reference import

`prepare_centroids.py` reads **only** the `COPY public.us_cities` block from the supplied PostgreSQL export. It validates the expected schema, ZIPs, finite coordinates, state labels and population. Other tables, customer rows, credentials and account coordinates are ignored. No SQL is executed by this tool.

```sh
python3 tools/reference/prepare_centroids.py \
  --source ../handoff/database/database.pgsql \
  --output ../docs/private/directory-centroid-import
```

Output must be a new directory inside the repository's ignored `docs/private` tree. It contains SQL upsert batches plus a manifest with counts and a hash of the derived nonpersonal reference rows. Keep these files out of the public repository. Each ZIP uses the largest-population listed city's latitude/longitude; ties use city identifier and then name. The handoff catalog yielded 31,254 city rows and 33,225 distinct ZIP references on December 4, 2026.

After reviewing the manifest, apply `20261204203446_directory_radius_search.sql` to the **new rebuild project**, then execute each prepared batch through an authorized database administration connection. Browser and ordinary service-role integrations cannot read/write the private reference table. Re-running a batch is idempotent; it updates only the listed reference ZIPs and never touches user records. This import does not delete stale reference ZIPs; versioned replacement should be a deliberate future migration.

Run `python3 -m unittest discover -s tools/reference -p 'test_*.py'` to check extraction validation and SQL quoting. `supabase/tests/directory_radius.sql` uses a tiny synthetic coordinate fixture and validates authorization, approximate distance sorting, monotonically increasing radius results, and missing-center errors. The new hosted environment should additionally verify a real catalog ZIP and 10-mile versus 100-mile queries against synthetic profiles after import.

No promise of USPS boundary accuracy or catalog freshness is made. These are city-centroid approximations; the UI must describe them as approximate and avoid driving-distance claims.
