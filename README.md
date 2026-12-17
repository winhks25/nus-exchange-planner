# NUS Exchange Planner

Plan your NUS exchange semester without the guesswork. NUS Exchange Planner is a read-only exploration tool that helps NUS students discover partner universities and understand exactly which of their NUS courses map to a chosen exchange degree — so they can compare options and build a coherent study plan before applying.

Production: **https://nus-exchange-planner.vercel.app/** — the sole public app site.

## Description

The planner answers two questions every exchange student asks: _where can I go?_ and _what does my degree actually require there?_. It pairs a curated catalog of NUS exchange partners with their course mappings, presented through three focused views — a recommendation engine ranked by module coverage, a browsable partner directory, and a detailed, deep-linkable mappings page. The app is read-only by design: it surfaces verified catalog data and never invents missing course titles, units, or locations.

## Tech Stack

**Frontend** — built with the latest Next.js and React.

- [Next.js 16](https://nextjs.org/) (App Router, `--webpack`)
- [React 19](https://react.dev/) + [TypeScript 5](https://www.typescriptlang.org/)
- [Tailwind CSS 4](https://tailwindcss.com/) with `class-variance-authority` / `clsx` for component styles
- [Base UI](https://base-ui.com/) for accessible primitives, [Lucide](https://lucide.dev/) for icons
- [Playwright](https://playwright.dev/) for end-to-end tests

**Backend** — a small FastAPI service that reads the catalog and returns JSON.

- [FastAPI](https://fastapi.tiangolo.com/) + [Pydantic v2](https://docs.pydantic.dev/)
- [psycopg 3](https://www.psycopg.org/psycopg3/) with a bounded transaction-pooler connection pool
- [uv](https://docs.astral.sh/uv/) for dependency management, [ruff](https://docs.astral.sh/ruff/) for linting, [pytest](https://docs.pytest.org/) for tests

**Data & deployment**

- Production catalog lives in [Supabase](https://supabase.com/) PostgreSQL, served through a read-only `catalog_reader` role
- A frozen JSON snapshot in `data/` ships as the offline/manual-rollback source
- One public [Vercel](https://vercel.com/) site (`nus-exchange-planner`), with a backing FastAPI service (`nus-exchange-planner-api`) proxied through `/api/v1`

## Features

- **Recommend** (`/`) — Ranks partner universities by the number of distinct mapped modules for a chosen degree. Filter by faculty and cascade through continent, country, and city selectors.
- **Universities** (`/universities`) — A full directory of exchange partners with rights-cleared photographs, location tags, official websites, and direct links into their course mappings.
- **Mappings** (`/mappings`) — Detailed course mappings between NUS and partner institutions, with remembered selection state and URL deep linking so links can be shared and resumed.

## Getting Started

Local development runs the frontend and backend together. The backend reads the live Supabase catalog through a read-only PostgreSQL connection. Set `DATABASE_URL` in `backend/.env` before starting the app.

### Prerequisites

- Python 3.12+ and [uv](https://docs.astral.sh/uv/)
- Node.js 20.9+ and npm

### Setup

```sh
uv sync --directory backend
npm ci --prefix frontend
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
# Set DATABASE_URL in backend/.env to your read-only Supabase connection.
./dev
```

From then on, a single `./dev` command starts both servers (the API stops automatically when the frontend exits).

### Open it

- Frontend: <http://localhost:3000> and <http://localhost:3000/mappings>
- Backend API schema: <http://localhost:8001/openapi.json>

The API runs on port `8001` to avoid clashing with the frontend's dev server. Configuration lives in the ignored `backend/.env` and `frontend/.env.local` files:

| Variable                   | Purpose                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `DATABASE_URL`             | Required server-only Supabase connection with read-only catalog permissions.             |
| `CORS_ORIGINS`             | Comma-separated list of exact frontend origins (no trailing slash).                        |
| `NEXT_PUBLIC_API_BASE_URL` | Backend origin, without `/api/v1`.                                                         |

### Using the database locally

Use a dedicated read-only login with the existing `catalog_reader` permissions and the transaction pooler connection from Supabase's Connect dialog. Store the URL only in ignored `backend/.env`, never in a frontend environment variable. The app reads university details, official websites, image URLs, degrees, and mappings directly from Supabase on API requests. The browser downloads public photographs directly from Supabase Storage.

There is no JSON runtime or fallback. Missing `DATABASE_URL` fails startup; database outages return 503. Checked-in source JSON remains only for import tooling and historical test fixtures. Automated tests seed disposable local PostgreSQL databases and never use the developer's Supabase connection.

## Production deployment

The sole app site is https://nus-exchange-planner.vercel.app/. The Vercel
`nus-exchange-planner` project uses the Next.js preset and root directory
`frontend`. Production browser requests use same-origin `/api/v1`; Next.js
rewrites these to the healthy `nus-exchange-planner-api` FastAPI project.
`NEXT_PUBLIC_API_BASE_URL` is only a local development override and is ignored
in production, so stale Vercel values cannot point visitors at a broken backend.

The API project uses the repository root, FastAPI preset, Singapore (`sin1`),
and a server-only read-only `DATABASE_URL`. Browser CORS is unnecessary for the
same-origin proxy. Local development uses `CORS_ORIGINS=http://localhost:3000`.

The superseded `nus-exchange-planner-web` and `nus-exchange-planner-backend`
projects are retired redirect endpoints, disconnected from Git. Do not deploy
the app to them. See [deployment verification](docs/deployment-verification.md)
for checks and deployment commands.

## Tests & Checks

```sh
uv run --directory backend pytest -q
uv run --directory backend ruff check .
npm run lint --prefix frontend
npm run typecheck --prefix frontend
npm run build --prefix frontend
npm run test:e2e --prefix frontend
```

Backend tests create disposable local PostgreSQL databases; install PostgreSQL 15–17 and `openssl`. For the complete release gate — backend tests plus browser tests against disposable PostgreSQL — run:

```sh
./scripts/check-regressions.sh
```

This script never contacts Supabase or a developer database.

## Project Layout

```
.
├── api/              Backend entry point (Vercel runtime)
├── backend/          FastAPI application, repositories, and tests
├── data/             Frozen JSON catalog snapshot (offline source)
├── frontend/         Next.js web app, components, and E2E tests
├── scripts/          Seed, verify, and regression scripts
└── supabase/         Supabase schema and integration guide
```

## Documentation

- [Feature specification](docs/featureSpecs.md)

### Optional mock catalog

`supabase/mock_seed.sql` adds **10 mock faculties**, **50 degree programmes**
(five per faculty), and **100 real universities** in 98 cities across
50 countries and six continents. It includes 500 synthetic NUS modules and
5,950 mappings; each university maps a different total of 10–109 modules.
Programme-level coverage varies too. Display names omit demo labels; added programme names use `(Honours)` to
keep them distinct from the original catalog. Synthetic module codes use `MCK`. University identities and official website references are listed in
`data/demo-universities.json`. Degree programmes, exchange availability, and course
mappings remain synthetic; the list does not establish approved NUS partnerships.

Preview the expanded catalog in a disposable local PostgreSQL database:

```sh
uv run --directory backend python -m scripts.serve_catalog_api --mock-data --port 8001
```

Point the frontend at `http://localhost:8001` and run `npm run dev --prefix frontend`.
The preview needs local PostgreSQL binaries and disappears when the server stops.
The usual preview/test fixtures remain unchanged unless `--mock-data` is supplied.

To add the mock records to an explicitly chosen database with the current schema,
use an owner/importer connection (the app's read-only login cannot seed data):

```sh
psql "$IMPORT_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/mock_seed.sql
```

The seed runs in one transaction, preserves existing catalog records, and can
be rerun without duplicating its rows. It is opt-in and is not a migration.

### University directory images

All 105 universities have sourced images or institutional logos recorded in
`data/exchange-enhancements/directory-images.json`, including source URLs and
credits. The directory renders these database image URLs, fits logos without
cropping or enlarging them, and retains a local fallback for network failures.
Images are served by their original hosts; Supabase Storage upload access is not
available through the current connection. This manifest does not assert that
institutional images carry a Creative Commons redistribution licence.

To reapply the verified image links to this database, with an owner connection:

```sh
uv run --directory backend python -m scripts.sync_directory_images
```

Set `IMPORT_DATABASE_URL` in the command's environment. The script verifies all
105 university IDs and names before updating any rows and commits atomically.
Use the older `upload_university_assets.py` workflow only for the separately
reviewed Wikimedia photographs in its original manifest.
