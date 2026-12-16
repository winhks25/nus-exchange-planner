> Historical migration notes. For the verified state after the 2026-12-16 import, see [MIGRATION_STATUS.md](MIGRATION_STATUS.md). These earlier steps and blockers are not current instructions.

# Migration Script for Sydney → Singapore Project

## Prerequisites
1. Go to https://supabase.com/dashboard/project/wydziozsjibkvpgphpia/sql (Sydney project)
2. Create a new SQL query
3. Run the export queries below to generate the data files
4. Save the output to your local machine

## Step 1: Export Data from Sydney Project

Run these queries in the Sydney project's SQL Editor and save the results:

### Export degrees table
```sql
COPY (
  SELECT id, name, full_title 
  FROM degrees 
  ORDER BY id
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export nus_modules table
```sql
COPY (
  SELECT code, name, faculty, units, faculty_id 
  FROM nus_modules 
  ORDER BY code
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export degree_modules table
```sql
COPY (
  SELECT degree_id, module_code, requirement_type, module_type 
  FROM degree_modules 
  ORDER BY degree_id, module_code
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export specializations table
```sql
COPY (
  SELECT id, degree_id, name 
  FROM specializations 
  ORDER BY id
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export specialization_modules table
```sql
COPY (
  SELECT specialization_id, module_code 
  FROM specialization_modules 
  ORDER BY specialization_id, module_code
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export partner_universities table
```sql
COPY (
  SELECT id, name, country, city, continent, image, website, image_attribution 
  FROM partner_universities 
  ORDER BY id
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export pu_modules table
```sql
COPY (
  SELECT id, code, name, partner_university_id, pu_units 
  FROM pu_modules 
  ORDER BY id
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export module_mappings table
```sql
COPY (
  SELECT id, nus_module_code, pu_module_id 
  FROM module_mappings 
  ORDER BY id
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export faculties table
```sql
COPY (
  SELECT id, name 
  FROM faculties 
  ORDER BY id
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export degree_faculties table
```sql
COPY (
  SELECT degree_id, faculty_id 
  FROM degree_faculties 
  ORDER BY degree_id, faculty_id
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

### Export faculty_partner_universities table
```sql
COPY (
  SELECT faculty_id, partner_university_id 
  FROM faculty_partner_universities 
  ORDER BY faculty_id, partner_university_id
) TO STDOUT WITH (FORMAT CSV, HEADER);
```

## Step 2: Import Data to Singapore Project

1. Go to https://supabase.com/dashboard/project/ibouafnjueuwxjsjebgn/sql (Singapore project)
2. Create a new SQL query
3. Run these queries to import the data:

First, disable RLS to allow the import:
```sql
-- Disable RLS for all tables (temporarily)
ALTER TABLE degrees DISABLE ROW LEVEL SECURITY;
ALTER TABLE nus_modules DISABLE ROW LEVEL SECURITY;
ALTER TABLE degree_modules DISABLE ROW LEVEL SECURITY;
ALTER TABLE specializations DISABLE ROW LEVEL SECURITY;
ALTER TABLE specialization_modules DISABLE ROW LEVEL SECURITY;
ALTER TABLE partner_universities DISABLE ROW LEVEL SECURITY;
ALTER TABLE pu_modules DISABLE ROW LEVEL SECURITY;
ALTER TABLE module_mappings DISABLE ROW LEVEL SECURITY;
ALTER TABLE faculties DISABLE ROW LEVEL SECURITY;
ALTER TABLE degree_faculties DISABLE ROW LEVEL SECURITY;
ALTER TABLE faculty_partner_universities DISABLE ROW LEVEL SECURITY;
```

Then, for each CSV file you exported, run:
```sql
-- Import degrees
INSERT INTO degrees (id, name, full_title) VALUES
  -- Paste your exported data here from degrees.csv
  (1, 'Computer Science', 'Bachelor of Science (Computer Science)'),
  (2, 'Business Analytics', 'Bachelor of Science (Business Analytics)'),
  -- ... etc
  ON CONFLICT (id) DO NOTHING;
```

Repeat for each table, replacing the VALUES with your actual data.

Finally, re-enable RLS:
```sql
-- Re-enable RLS for all tables
ALTER TABLE degrees ENABLE ROW LEVEL SECURITY;
ALTER TABLE nus_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE degree_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE specializations ENABLE ROW LEVEL SECURITY;
ALTER TABLE specialization_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE partner_universities ENABLE ROW LEVEL SECURITY;
ALTER TABLE pu_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE module_mappings ENABLE ROW LEVEL SECURITY;
ALTER TABLE faculties ENABLE ROW LEVEL SECURITY;
ALTER TABLE degree_faculties ENABLE ROW LEVEL SECURITY;
ALTER TABLE faculty_partner_universities ENABLE ROW LEVEL SECURITY;
```

## Step 3: Reset Sequence Values

After importing, reset the sequence values for tables with auto-increment IDs:
```sql
SELECT setval('degrees_id_seq', (SELECT MAX(id) FROM degrees));
SELECT setval('specializations_id_seq', (SELECT MAX(id) FROM specializations));
SELECT setval('partner_universities_id_seq', (SELECT MAX(id) FROM partner_universities));
SELECT setval('pu_modules_id_seq', (SELECT MAX(id) FROM pu_modules));
SELECT setval('module_mappings_id_seq', (SELECT MAX(id) FROM module_mappings));
SELECT setval('faculties_id_seq', (SELECT MAX(id) FROM faculties));
```

## Step 4: Update Application

Update `backend/.env` with the Singapore project credentials:
```
DATABASE_URL='postgresql://postgres.ibouafnjueuwxjsjebgn:[YOUR_PASSWORD]@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres'
```

## Notes
- Make sure to replace `[YOUR_PASSWORD]` with your actual database password
- The data export/import may need to be done in smaller chunks if you have a lot of data
- Always keep a backup before making changes
