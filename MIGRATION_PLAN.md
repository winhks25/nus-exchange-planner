> Historical migration notes. For the verified state after the 2026-12-16 import, see [MIGRATION_STATUS.md](MIGRATION_STATUS.md). These earlier steps and blockers are not current instructions.

# Supabase Migration Plan: Sydney → Singapore

## Current State

| Project | Project Ref | Region | Status |
|---------|-------------|--------|--------|
| nus-exchange-planner (Singapore) | ibouafnjueuwxjsjebgn | ap-southeast-1 (Singapore) | ACTIVE_HEALTHY |
| nus-exchange-planner-au (Sydney) | wydziozsjibkvpgphpia | ap-southeast-2 (Sydney) | ACTIVE_HEALTHY |

The Singapore project already exists with all 11 tables created but with **0 rows**. The Sydney project may have the data that needs to be migrated.

### Database Summary

| Table | Expected Rows |
|-------|---------------|
| degrees | 6 |
| nus_modules | 152 |
| degree_modules | 226 |
| specializations | 19 |
| specialization_modules | 30 |
| partner_universities | 5 |
| pu_modules | 142 |
| module_mappings | 151 |
| faculties | 1 |
| degree_faculties | 6 |
| faculty_partner_universities | 5 |
| **Total** | **757** |

### Storage
- Bucket: `university-images` (empty)

## Migration Steps

### Step 1: Verify Data Location

**Action Required**: Check the Supabase dashboard for the Sydney project (`wydziozsjibkvpgphpia`) to see if it has data in its tables.

1. Go to https://supabase.com/dashboard/project/wydziozsjibkvpgphpia/sql
2. Run queries like `SELECT COUNT(*) FROM degrees;` for each table
3. Report back the actual row counts

### Step 2: Extract Data from Source Project

Once confirmed, I'll generate SQL scripts to:
1. Export all data from Sydney project
2. Create INSERT statements for Singapore project

### Step 3: Apply Schema and Import Data

1. Singapore project schema is already in place
2. Import data using SQL INSERT statements

### Step 4: Update Application

Update `backend/.env` with Singapore project credentials:
```
DATABASE_URL='postgresql://postgres.ibouafnjueuwxjsjebgn:[PASSWORD]@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres'
```

### Step 5: Validate

Verify all data, RLS policies, and functionality work correctly.

### Step 6: Decommission Sydney Project

After successful validation (3-7 days), you can delete the Sydney project.

## Pre-Migration Checklist

- [ ] Backup current project (manual or via Supabase dashboard)
- [ ] Verify which project has the actual data
- [ ] Note any Row Level Security configurations
- [ ] Notify users of planned maintenance window

## Post-Migration Checklist

- [ ] All tables exist with correct data
- [ ] RLS policies applied
- [ ] API keys working
- [ ] Application connects successfully
- [ ] Storage migrated (if applicable)

## Estimated Downtime

- Data migration: 5-10 minutes (based on 757 rows)
- Application update: 5 minutes
- **Total estimated downtime: 10-15 minutes**

## Next Steps

**Waiting for your confirmation** on whether the Sydney project has the actual data, and if so, the password for the database connection.
