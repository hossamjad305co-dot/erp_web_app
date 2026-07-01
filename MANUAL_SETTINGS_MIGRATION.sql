-- MANUAL SETTINGS COMPOSITE KEY MIGRATION
-- Use these scripts to migrate the settings table to support multi-company isolation safely.

-- ==========================================
-- 1. MIGRATION SCRIPT
-- ==========================================
-- Drop old single-column primary key constraint (name)
ALTER TABLE settings DROP CONSTRAINT IF EXISTS settings_pkey;

-- Add new composite primary key constraint (name, company_id)
ALTER TABLE settings ADD PRIMARY KEY (name, company_id);


-- ==========================================
-- 2. ROLLBACK SCRIPT
-- ==========================================
-- Drop composite primary key constraint
ALTER TABLE settings DROP CONSTRAINT IF EXISTS settings_pkey;

-- Restore single-column primary key constraint (name)
ALTER TABLE settings ADD PRIMARY KEY (name);
