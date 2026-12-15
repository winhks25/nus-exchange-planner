# Production deployment verification

Verified on 2026-12-15 (Asia/Singapore), deploying source commit `02d13c9`.

| Project | Production URL | Deployment |
| --- | --- | --- |
| API | https://nus-exchange-planner-api.vercel.app | https://nus-exchange-planner-p3wynay8q-win-htut-s-projects.vercel.app |
| Web | https://nus-exchange-planner-web.vercel.app | https://nus-exchange-planner-3a1ppifji-win-htut-s-projects.vercel.app |

The API was deployed and verified before the website. Both production aliases
were assigned successfully. The web build uses Next.js with root directory
`frontend` and Production `NEXT_PUBLIC_API_BASE_URL` set to
`https://nus-exchange-planner-api.vercel.app`.

## Checks performed

- The Vercel upload dry run excluded environment files, planning archives,
  dependencies, and generated local build artifacts using `.vercelignore`.
- The production API's `GET /api/v1/catalog` returned HTTP 200 with 6 degrees
  and 5 universities. Its CORS response allowed exactly
  `https://nus-exchange-planner-web.vercel.app` for that request's origin.
- Live Computer Science API requests returned 5 recommendations and 7 mappings
  for the University of Toronto.
- In the deployed website, selecting Computer Science rendered 5 recommendation
  cards. Following Toronto's mapping link displayed 7 mappings, 7 partner
  modules, and 3 distinct NUS modules, including course titles and units.
- The university directory displayed 5 partners with official website links;
  all 5 campus photographs loaded successfully.
- A university directory mapping link preserved the selected degree and partner.
  Reloading the mapping deep link preserved the selections and results.
- At a 390px viewport, the mappings page and university directory had no
  horizontal document overflow.

These were production smoke checks against the live catalog, not a rerun of
the entire local regression suite. Database credentials remain in Vercel's
server-side secret configuration and ignored local environment files.

## Repeating a deployment

Run from the repository root using an authenticated Vercel CLI:

```sh
vercel deploy --project nus-exchange-planner-api --prod --yes
# Verify the API returns catalog data before continuing.
curl --fail https://nus-exchange-planner-api.vercel.app/api/v1/catalog
vercel deploy --project nus-exchange-planner-web --prod --yes
```

The explicit project names select the correct project without changing the
local `.vercel` link. Keep environment files excluded from source uploads.
