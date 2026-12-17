# Singapore database import status

Verified on 2026-12-16.

The destination is `nus-exchange-planner` (`ibouafnjueuwxjsjebgn`) in Singapore
(`ap-southeast-1`). The Sydney source is `nus-exchange-planner-au`
(`wydziozsjibkvpgphpia`).

## Imported and verified

| Table | Rows |
| --- | ---: |
| faculties | 1 |
| partner_universities | 5 |
| nus_modules | 152 |
| specializations | 19 |
| specialization_modules | 30 |
| faculty_partner_universities | 5 |
| module_mappings | 151 |
| pu_modules (required dependency copied from Sydney) | 142 |

All 363 supplied CSV rows were verified, plus 142 referenced partner modules.
Existing matching records were retained. Korea University's image attribution
was corrected to match the supplied CSV. No source rows were changed.

Singapore degree IDs differ from Sydney IDs. Specialization references were
matched by degree name (source IDs 1–6 map to destination IDs 2–7).
The import ran transactionally with foreign keys and RLS left enabled;
identity sequences were advanced and row comparisons returned zero mismatches.

## Application connection and remaining scope

- Local `backend/.env` points to the Singapore project. Restart an already-running
  backend to reload its environment.
- Production database routing is unconfirmed: Vercel masks `DATABASE_URL`.
  This import did not update production environment variables or redeploy the app.
- The CSV import does not establish completion of a full project migration.
  `degree_modules` and `degree_faculties` were outside these supplied CSVs and
  were not imported or verified in this operation. See the degree membership
  repair below for the subsequent `degree_faculties` fix.
- University image URLs still reference Sydney storage. Storage migration was
  outside this import; retain the Sydney project.
- Earlier migration documents are historical notes, not current execution steps.

## Degree membership repair — 2026-12-17

The Singapore database had six degrees with null legacy faculty labels and zero
`degree_faculties` rows, causing the School of Computing filter to hide every
programme. Applied `scripts/repair-computing-degree-faculties.sql` to restore the
six explicit memberships and their legacy labels by programme name. Reapplying
the script leaves exactly six links. Verified the application's catalog SQL and
the running local `/api/v1/catalog`: all six degrees return `faculty_ids: [1]`,
matching School of Computing. No frontend changes were needed.

## Production API access repair — 2026-12-17

The public catalog endpoint returned 503 with `Database catalog failed: PoolTimeout`,
while the local API could query Singapore successfully. Singapore had no
`catalog_reader` role, table grants, or SELECT policies after the import.

Applied `scripts/repair-catalog-reader.sql` to restore the read-only role and
SELECT policies on the eleven catalog tables, keeping RLS enabled. Provisioned
a separate login password outside source control and updated the API project's
Production `DATABASE_URL` secret to use that role on the Singapore transaction
pooler. No owner credentials were deployed. Verified catalog, recommendations,
and mappings using the restricted login, including denied INSERT privileges.

The backend production deployment was refreshed to load the repaired connection.
This supersedes the earlier statement that production database routing was
unconfirmed. The frontend deployment and stored catalog rows were not changed
by this repair.

Post-deployment verification: all three public API routes returned HTTP 200
with the website's expected CORS origin. The live catalog contains 11 faculties,
56 programmes, and 105 universities. Browser verification confirmed programme
selection loads recommendations and View Mappings renders course rows. The
backend database failure and application repository suites passed (17 tests).

## Directory images — 2026-12-17

Populated `image` and `image_attribution` for all 105 university records using
`data/exchange-enhancements/directory-images.json` and
`backend/scripts/sync_directory_images.py`. Sources include institutional website
images, logos, and official-domain icons. The five obsolete Sydney Storage image
links were replaced. Images remain hosted at their sources: the connected
Management API token cannot retrieve Storage upload credentials (HTTP 403).

Deployed the directory card update: logos fit without cropping or enlargement,
images decode asynchronously, and a failed old URL no longer prevents a new URL
from loading. Production browser verification scrolled through all cards and
confirmed 105/105 images decoded, zero failed-image fallbacks. TypeScript and
script lint checks passed, as did the production build.
