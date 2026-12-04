# Legacy URL inventory

This utility reads a local copy of the Laravel route definitions and the rebuild worker's literal public route list. It prints a JSON inventory to stdout. It makes no network requests, changes no DNS or site configuration, and proposes no redirect destinations.

From the workspace root:

```sh
node rebuild/scripts/legacy-route-inventory.mjs
node --test rebuild/scripts/legacy-route-inventory.test.mjs
```

By default it reads `handoff/source/extracted/render-properties/routes/web.php` and `rebuild/worker/index.ts`. To inspect different files, provide their paths in that order:

```sh
node rebuild/scripts/legacy-route-inventory.mjs /path/to/routes.php /path/to/worker-index.ts
```

Each entry is a **declaration template**, not an observed URL or evidence of an existing indexed page. Curly-braced fields are Laravel placeholders, not customer records. The tool reads only route literals from source, not database entries, actual users, or personal records. It reports group prefixes and detected auth middleware; `no-auth-group-detected` does not prove a route is publicly accessible. GET declarations can trigger actions, so never use the report as a crawl list without review. Do not publish an inventory containing internal routes.

`same-literal-path-in-rebuild-review-content` means the same path appears in the rebuild's current literal public list. It does **not** establish that the pages have the same content, are ready for indexing, or should redirect. All other entries require a human decision; no destination is inferred. If group parsing is unresolved, comparisons fail closed.

## Coverage and migration review

The parser covers direct literal `Route::get` and `Route::match` declarations with GET, and common `Route::group([...], function () {...})` prefixes and middleware. It skips commented declarations. It cannot enumerate `Auth::routes()`, resource routes, dynamic or computed routes, route changes made at runtime, controller middleware, actual blog/profile slugs, files, query strings, or URLs from other route files. It warns about detected unsupported forms; it is not a Laravel execution engine and is not a complete inventory. It does not inspect or execute legacy code.

Before any cutover, combine this draft with a separately obtained current route listing, search-index data, and access-controlled application knowledge. Review public page equivalence, dynamic slugs, sensitive/action URLs, query handling, status codes, and destination ownership. Test an explicit redirect map in an isolated environment. The production domain and indexing settings remain a separate release decision.
