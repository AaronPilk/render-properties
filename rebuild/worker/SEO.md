# Public-site SEO controls

`seo.ts` is a local foundation; it does not connect a domain or enable indexing. Missing configuration, preview/staging hosts, unknown hosts, member pages, errors and unapproved public pages receive `X-Robots-Tag: noindex, nofollow`. Preview robots rules permit crawling so compatible search crawlers can observe the noindex response. Search directives are not access controls.

Indexing requires all trusted deployment settings: `SEO_ENVIRONMENT=production`, `SEO_INDEXING_ENABLED=true`, an exact `SEO_CANONICAL_ORIGIN` of either `https://www.render.properties` or `https://render.properties`, and an explicit comma-separated `SEO_INDEXABLE_PATHS` list drawn from the supported public routes. No production values are set here. Confirm the intended canonical hostname with the business before any launch. Request headers and query strings do not select the origin or paths. No redirects are produced.

Use `seoResource` before normal routing and supply a callback that fetches public page assets by supported path. The generated sitemap verifies each selected response with the same strict rules used for metadata and omits missing or unsuitable pages; failed asset requests fail closed. `applySeo` wraps regular responses and only transforms successful, uncompressed, approved public HTML with the expected preview robots tag and no existing canonical metadata. It inserts a clean canonical URL and `og:url`. All other responses retain noindex. For indexable `HEAD` requests, provide the same trusted GET asset callback so the worker can validate the actual template and return matching headers and status without a body. If that callback is unavailable or fails, the response remains noindex; preview HEAD requests need no extra fetch.

These controls do not replace the SEO SOP or migration checklist. Before enabling indexing, inventory and map old URLs, redirects, metadata, content, domains, sitemap and analytics; validate actual HTTP headers, rendered pages and structured data; verify each selected route and its content; preserve unrelated DNS and email records; and plan rollback and monitoring. Search rankings and AI citations cannot be guaranteed. Check official current guidance when deploying:

- [Google: noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing)
- [Google: canonical URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls)
- [Google: sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
