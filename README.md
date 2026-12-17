# NUS Exchange Planner

Discover exchange destinations and explore NUS course mappings in one place. NUS Exchange Planner helps students compare universities by mapped course coverage, degree programme, and location before planning an exchange semester.

[**Explore the live app →**](https://nus-exchange-planner.vercel.app/) · [Local setup](#getting-started) · [Documentation](#documentation)

## Disclaimer

This project is my personal pet project where I reimagine the tedious exchange preparation process at NUS. This is not official website nor endorsed by any NUS entity. All data in this application are mock data and have no connection to the actual data of NUS SEP.

## Preview

![NUS Exchange Planner recommendation page in dark mode, with faculty, degree programme, and location filters](docs/images/exchange-planner-ui.png)

_The recommendation page, featuring faculty and degree programme selection with geographic filters._

## Features

| View             | What you can do                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Recommend**    | Rank universities by the number of distinct mapped NUS modules for a selected degree. Narrow results by faculty, continent, country, and city. |
| **Universities** | Browse the university directory with images, location details, official websites, and links to course mappings.                                |
| **Mappings**     | Explore NUS-to-partner course mappings, retain selection state, and share selections through direct links.                                     |

## Technology

| Layer          | Tools                                                              |
| -------------- | ------------------------------------------------------------------ |
| Frontend       | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4        |
| Interface      | Base UI, Lucide icons, Lottie animations                           |
| API            | FastAPI, Pydantic v2, psycopg 3 with a bounded connection pool     |
| Database       | Supabase PostgreSQL, accessed through a read-only catalog role     |
| Quality checks | Playwright, pytest, Ruff, ESLint, TypeScript                       |
| Deployment     | Vercel frontend and FastAPI projects, with a same-origin API proxy |

## Getting started

### Prerequisites

- Node.js 20.9+ and npm
- Python 3.12+ and [uv](https://docs.astral.sh/uv/)
- A Supabase PostgreSQL connection with read-only catalog permissions

### Installation

Run from the repository root:

```sh
uv sync --directory backend
npm ci --prefix frontend
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Set `DATABASE_URL` in `backend/.env` to your read-only Supabase transaction pooler connection, then start both servers:

```sh
./dev
```

| Service           | Local address                                                     |
| ----------------- | ----------------------------------------------------------------- |
| Web app           | [localhost:3000](http://localhost:3000)                           |
| API documentation | [localhost:8001/docs](http://localhost:8001/docs)                 |
| OpenAPI schema    | [localhost:8001/openapi.json](http://localhost:8001/openapi.json) |

The development script stops the API when the frontend exits.

### Configuration

| Variable                   | File                  | Purpose                                                                               |
| -------------------------- | --------------------- | ------------------------------------------------------------------------------------- |
| `DATABASE_URL`             | `backend/.env`        | Required server-only database URL with `catalog_reader` permissions.                  |
| `CORS_ORIGINS`             | `backend/.env`        | Comma-separated frontend origins; defaults to `http://localhost:3000` in the example. |
| `API_PORT`                 | `backend/.env`        | Local API port; the example uses `8001`.                                              |
| `NEXT_PUBLIC_API_BASE_URL` | `frontend/.env.local` | Local API origin without `/api/v1`; the example uses `http://localhost:8001`.         |
| `FRONTEND_PORT`            | `frontend/.env.local` | Local frontend port; the example uses `3000`.                                         |

Keep credentials in the ignored environment files. Use a dedicated read-only database login and never put database credentials in frontend variables. The backend requires `DATABASE_URL` at startup and returns HTTP 503 when the database is unavailable. Additional pool and timeout settings are documented in [backend/.env.example](backend/.env.example).

For a disposable local catalog preview, see the [catalog development guide](docs/catalog-development.md#optional-mock-catalog).

## Tests and checks

```sh
uv run --directory backend pytest -q
uv run --directory backend ruff check .
npm run lint --prefix frontend
npm run typecheck --prefix frontend
npm run build --prefix frontend
npm run test:e2e --prefix frontend
```

Backend database tests require local PostgreSQL 15–17 binaries and `openssl`. To run the complete regression gate, including browser tests against disposable PostgreSQL:

```sh
./scripts/check-regressions.sh
```

The regression script uses disposable databases and does not contact Supabase or a developer database.

## Deployment

The public application is hosted at [nus-exchange-planner.vercel.app](https://nus-exchange-planner.vercel.app/).

- **Frontend:** Vercel project `nus-exchange-planner`, using the Next.js preset and `frontend` root directory.
- **API:** Vercel project `nus-exchange-planner-api`, using the repository root, FastAPI preset, and Singapore region (`sin1`).
- **Routing:** Production requests use the same-origin `/api/v1` proxy. `NEXT_PUBLIC_API_BASE_URL` is a local development override and is ignored in production.

The older `nus-exchange-planner-web` and `nus-exchange-planner-backend` projects are retired redirect endpoints. Deployment commands and verification steps are in the [deployment guide](docs/deployment-verification.md).

## Project structure

```text
.
├── api/          FastAPI entry point for Vercel
├── backend/      API application, repositories, and tests
├── data/         Catalog snapshots and source manifests
├── docs/         Project guides and UI screenshot
├── frontend/     Next.js application and browser tests
├── scripts/      Import, verification, and regression tooling
└── supabase/     Database schema, seed data, and integration guide
```
