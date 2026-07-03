-- MANUAL REBRAND MIGRATION SCRIPT
-- Run this script ONCE on your production database (PostgreSQL/SQLite) to update the company name records.

-- 1. Update company records
UPDATE companies 
SET name_ar = 'شركة الرزاق الاستثمارية', 
    name_en = 'Al-Razzaq Investment Company' 
WHERE name_ar = 'شركة العروض التوضيحية للـ ERP' 
   OR name_ar = 'شركة العروض التوضيحية' 
   OR name_ar = 'Default Company';

-- 2. Update store name in settings
UPDATE settings 
SET value = 'شركة الرزاق الاستثمارية' 
WHERE name = 'Store Name' 
  AND (value = 'شركة العروض التوضيحية للـ ERP' OR value = 'شركة العروض التوضيحية' OR value = 'Default Company');
