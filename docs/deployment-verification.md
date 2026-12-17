# Production deployment verification

Verified 2026-12-17 (Asia/Singapore).

The sole public app site is **https://nus-exchange-planner.vercel.app/**.
Project `nus-exchange-planner` uses Next.js with Root Directory `frontend`.
The repaired deployment is `dpl_DXdZDREJLDSjaMxDW3D8uoqZrunL`.

## Failure and fix

The canonical frontend depended on the newer `nus-exchange-planner-backend`
service, whose catalog endpoint returned 503. The original
`nus-exchange-planner-api` service returned valid live catalog data.

Production browser requests now use `/api/v1` on the canonical site, proxied
by Next.js to the working API. Production ignores the old public API environment
variable; `NEXT_PUBLIC_API_BASE_URL` remains available for local development.
Database credentials stay exclusively in the API project's server environment.

The obsolete `nus-exchange-planner-web` and `nus-exchange-planner-backend`
projects have been disconnected from Git and replaced with static permanent
redirects to the canonical site. Both preserve paths and query strings. They
are redirect endpoints, not additional app installations. Vercel's generated
historical deployment URLs still exist; no deployment history was deleted.

The API remains a separate backing service because the app uses FastAPI and
Next.js runtimes. It is not another app website. Do not remove it while the
Next.js rewrite depends on it.

## Verification

- Vercel production Next.js build succeeded; lint and TypeScript passed (two
  existing directory image lint warnings).
- Routing assertions: `node --experimental-strip-types frontend/tests/config/deployment.mjs`.
- Canonical `/api/v1/catalog`: HTTP 200, 11 faculties, 56 degrees, 105 universities.
- Recommendations and mappings returned JSON through the canonical origin.
- Browser degree selectors loaded. The Computer Science (Honours) / Alexandria
  University deep link rendered 2 mappings and retained its selections.
- Computer Science without the Honours suffix currently has no mapped modules;
  the browser correctly shows its empty state. Catalog content was not changed.
- Both retired aliases returned 308 to the canonical mappings URL with its
  query string intact.

These are deployment smoke checks; the full database/browser regression suite
was not rerun for this routing-only change.

## Deploy again

Run from the repository root with an authenticated Vercel CLI:

```sh
# Only if backend source changed; verify it before deploying the web app.
vercel deploy --project nus-exchange-planner-api --prod --yes
curl --fail https://nus-exchange-planner-api.vercel.app/api/v1/catalog

vercel deploy --project nus-exchange-planner --prod --yes
curl --fail https://nus-exchange-planner.vercel.app/api/v1/catalog
```

Keep `nus-exchange-planner-api` on the FastAPI preset, repository root, and
Singapore region (`sin1`), with its existing read-only `DATABASE_URL`. Keep the
canonical project on Next.js / `frontend`. The retired projects use no framework,
no root directory, and this static `vercel.json` (never deploy app source there):

```json
{
  "redirects": [{
    "source": "/:path*",
    "destination": "https://nus-exchange-planner.vercel.app/:path*",
    "permanent": true
  }]
}
```

Keep environment files excluded from uploads via `.vercelignore`.
