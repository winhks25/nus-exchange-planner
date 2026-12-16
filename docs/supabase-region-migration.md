> Historical migration notes. For the verified state after the 2026-12-16 import, see [MIGRATION_STATUS.md](../MIGRATION_STATUS.md). These earlier steps and blockers are not current instructions.

# Supabase Region Migration — ap-southeast-2 (Sydney) → ap-southeast-1 (Singapore)

**Status:** data-residency target (Singapore) is approved. Destination project is **not**
provisioned. Migration is **additive** and **blocked pending one billing/quota
confirmation**; the source project is untouched and will be retained for rollback.

This is a follow-up to `plan/supabase-region-migration/PLAN.md`, which has been removed.
That plan's core assumption — that creating a new project is *definitively paid and thus
blocked* — is unsafe. The corrected picture: creating a project in this org is feasible
(the org already hosts projects in multiple regions), but whether a **free** destination
can be created cannot be safely established from read-only metadata, and creating a paid
project is not authorized here.

## 0. Verified state — 2026-12-16

| Item | Value | Evidence |
| --- | --- | --- |
| Vercel compute region | `sin1` deployed | `vercel.json`; `x-vercel-id: sin1::sin1`, public `GET /api/v1/catalog` → 200 (0.49s) |
| Backend API hostname | `https://nus-exchange-planner-api.vercel.app` (unchanged) | deployment-verification.md; live curl |
| Supabase project ref | `wydziozsjibkvpgphpia` | `supabase/.temp/project-ref` |
| Project name / region / status | `nus-exchange-planner` · **ap-southeast-2** · `ACTIVE_HEALTHY` | `supabase projects list --output-format json` |
| Organization | `vercel_icfg_x5Sc8MynmVh3cMMdOGXma4AM` (Vercel Marketplace managed) | `supabase/.temp/linked-project.json`; `projects list` |
| Postgres / PostgREST | 17.11.0.003 / v14.18 | `supabase/.temp/*` |
| Pooler host | `aws-0-ap-southeast-2.pooler.supabase.com:5432` | `supabase/.temp/pooler-url` |

Catalog (live, read-only verified via MCP): 6 degrees, 5 universities, 151 mappings,
152 NUS modules, 142 partner modules, 19 specializations, 1 storage bucket
(`university-images`).

## 1. Blocker — cannot confirm a free `ap-southeast-1` destination from read-only metadata

Supabase regions are immutable; the only supported path to a new region is a **new
project + restore** (docs: *migrating within Supabase*). Two things gate whether that new
project can be created at **zero incremental cost**:

1. **Free-plan quota.** Supabase grants only **two** free projects, counted across **all**
   organizations where you are Owner/Admin; paused projects don't count; plans cannot be
   mixed in one org (docs: *billing-faq*, *billing-on-supabase*).
2. **Org is already at multi-project scale.** `projects list` shows **5** projects in this
   org across 5 regions (us-east-1, eu-west-1, us-west-1, ap-southeast-1, ap-southeast-2),
   4 of which report status `INACTIVE` (not `PAUSED`). `INACTIVE` does not qualify for the
   "paused projects don't count" exemption.

The CLI `projects list` and the available MCP tools **do not expose the org plan or the
active-vs-paused count**. Therefore:

- Free creation is **not safely established**. The create step may (a) hit the
  two-free-project quota, or (b) indicate the org is on Pro/Team/Enterprise (≈ $10/mo per
  extra project on the default Micro instance).
- **No paid resource is created here, and nothing is provisioned.** The precise
  confirmation required before any destination exists:
  1. Is the org on Free or a paid plan? (check org Billing Settings / dashboard)
  2. Does a free slot remain, i.e. will a 3rd project exceed the two-free-project quota?
     If not, either pause/delete the 4 non-essential `INACTIVE` projects to free a slot
     (free plan) — or accept that a new project adds paid compute.

**Guardrail:** the move is authorized to proceed *only if* the create step offers the free
plan with no card prompt. Any payment/placement prompt means **stop and report**.

## 2. Scope to move (verified; source retained, no deletes)

Schema — apply order only matters if re-seeding; the method in §3 restores the live state
directly. Six migrations under `supabase/migrations/`:
`...000100_create_exchange_catalog`, `...000200_prepare_catalog_import`,
`...000300_catalog_reader`, `...0004234_remove_catalog_metadata` (renamed
`20261024034234`), `...20261025121412_exchange_enhancements`,
`...20261026000000_create_university_images_bucket`.

- **Tables:** 8 core (`degrees, degree_modules, nus_modules, partner_universities,
  pu_modules, module_mappings, specializations, specialization_modules`) + 3 enhancements
  (`faculties, degree_faculties, faculty_partner_universities`). No provenance/import tables
  remain; `catalog_import_batches` was dropped (see §6).
- **Extensions:** none. Stock Postgres only (RLS, FK `NO ACTION`). Verify target with
  `SELECT extname FROM pg_extension ORDER BY 1;` (expect none beyond stock).
- **Role:** `catalog_reader` (`NOLOGIN`, fixed `statement_timeout`/`idle_in_transaction`
  5s, `default_transaction_read_only=on`, `USAGE public`, `SELECT` + read-only policies on
  core tables only; no `anon`/`authenticated` policies).
- **Storage:** `university-images` bucket — public reads, service-role writes, 4 MiB cap,
  `image/jpeg|png|webp`, 5 photos.
- **Persisted old-prefix URLs:** all 5 `public.partner_universities.image` values begin
  `https://wydziozsjibkvpgphpia.supabase.co/storage/v1/object/public/...`; all 5 `website`
  values are **official university domains** (`uwa.edu.au`, `utoronto.ca`, `kyoto-u.ac.jp`,
  `korea.ac.kr`, `yonsei.ac.kr`) and contain **no** supabase host.

## 3. Migration method (additive; runs only after a free destination is confirmed)

**DB — live consistent export + restore (not reseeding):**
```
pg_dump --dbname '<source admin url>' --format=custom --file=/tmp/cat.backup   # single-session consistent dump
pg_restore --dbname '<new admin url>'   --clean --if-exists /tmp/cat.backup        # restore to new project
```
Do **not** use `seed_exchange_enhancements`/`snapshot_core_data`/`catalog_seed` for the
move. Note `catalog_reader` passwords are never backed up; re-provision the login below.

**Reader role — grants + fresh password (secure):**
```sql
alter role catalog_reader with login password '<generated-in-secret-manager>';
```
Validate least-privilege (expect `true, true, false`):
```sql
select has_table_privilege('catalog_reader','public.module_mappings','select');
select has_table_privilege('catalog_reader','public.degrees','select');
select has_table_privilege('catalog_reader','public.module_mappings','insert');
```

**Storage — copy actual bytes + metadata, rewrite image prefix (image only):**
1. Download the live objects from the **old** project (`GET` the public object URL, or via
   service role), preserving `Content-Type`, `Cache-Control`, and other HTTP metadata.
2. Upload to the **new** project's `university-images` bucket (service role), passing the
   same metadata headers.
3. Rewrite **only** `partner_universities.image`:
   ```sql
   UPDATE partner_universities
   SET image = replace(image, 'https://wydziozsjibkvpgphpia.supabase.co',
                             'https://<NEW_REF>.supabase.co')
   WHERE image LIKE 'https://wydziozsjibkvpgphpia.supabase.co%';
   ```
   Do **not** touch `website` (official university links).

**Verify a complete clone before cutover:**
```
uv run --directory backend python -m scripts.verify_catalog --reconcile \
  --target-project-ref <NEW_REF> --database-url '<new reader url>'
```
Compare row counts (6/5/151/152/142/19), checksums, and re-list the bucket.

## 4. Env / cutover (hostnames unchanged → frontend untouched)

- **API hostname is unchanged**, so frontend env (`NEXT_PUBLIC_API_BASE_URL`) and CORS are
  **unchanged**. No frontend deploy.
- **Backend** production env update is limited to:
  - `DATABASE_URL` → `postgresql://catalog_reader.<NEW_REF>:<pw>@<NEW_POOLER_HOST>:6543/postgres?sslmode=require`
  - `CORS_ORIGINS` → unchanged.
  - **Do not** add `SUPABASE_ACCESS_TOKEN`/`SUPABASE_DB_PASSWORD` (admin) to production.
- **Local** reader connection (`backend/.env`): update at cutover, when approved.
- Cutover needs explicit go-ahead and a maintenance window. After cutover, keep the Sydney
  project **read-only** 24–48h as the safety net; then optional teardown.

## 5. Validation

- Backend readiness gate (≥1 degree, ≥1 university, no null `full_title`); failure → 503.
- Authenticated, no trailing slash: `curl --fail https://nus-exchange-planner-api.vercel.app/api/v1/catalog` → 200, `x-vercel-id sin1`.
- `verify_catalog --reconcile --target-project-ref <NEW_REF>` passes against the new reader URL.
- Bucket re-list shows the same 5 objects with matching checksums and metadata.
- `supabase db advisors` (CLI 3.1.0 satisfies the v2.81.3+ requirement) or MCP `get_advisors` on the new project.

## 6. Corrections vs. the removed PLAN.md

| Removed PLAN assumption | Corrected |
| --- | --- |
| "Creating a project is definitively paid → blocked" | Feasible in this org; free-vs-paid and quota are unconfirmed → blocked pending confirmation, not a blanket ban |
| DB migration = reseed `seed_exchange_enhancements` | Live `pg_dump` → `pg_restore`; no reseed/snapshot |
| Add `SUPABASE_ACCESS_TOKEN`/`SUPABASE_DB_PASSWORD` to prod | Omit admin tokens; prod needs `DATABASE_URL` + existing CORS only |
| Rewrite `image` **and** `website` | Rewrite `image` only; keep official `website` links |
| `GET /api/v1/catalog/` | `GET /api/v1/catalog` (no trailing slash) |
| Frontend API env/CORS change | Unchanged; API hostname is fixed |
| Attribute latency gain solely to region | 0.49s in `sin1` also reflects prior backend optimizations deployed from a dirty workspace |

## 7. Latency note

Backend latency `0.49s` measured in `sin1` reflects **both** the region and the backend
optimizations already deployed from a dirty workspace; do **not** attribute all of that gain
to the region change.

## 8. Rollback

Backend `DATABASE_URL` is the single switch: point it back at the Sydney pooler
(`aws-0-ap-southeast-2.pooler.supabase.com`) to recover. The Sydney project is retained
read-only as the disaster-recovery copy. Core tables were never dropped, so source data
survives.
