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
