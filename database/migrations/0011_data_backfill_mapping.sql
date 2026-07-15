-- database/migrations/0011_data_backfill_mapping.sql
-- Idempotently map legacy data, create default tenant structures, clone roles, and backfill all tenant, company, branch, and surrogate keys.

-- 1. Create Default Tenant
INSERT INTO tenants (id, code, name_ar, name_en, name, status)
VALUES ('d290f1ee-6c54-4b01-90e6-d701748f0851', 'AL_RAZZAQ', 'شركة الرزاق الاستثمارية', 'Al-Razzaq Investment Company', 'Al-Razzaq Group', 'Active')
ON CONFLICT (code) DO NOTHING;

-- Verification of Tenant
DO $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM tenants WHERE code = 'AL_RAZZAQ' AND id = 'd290f1ee-6c54-4b01-90e6-d701748f0851';
  IF v_count = 0 THEN
    RAISE EXCEPTION 'Identity mapping check failed: Tenant AL_RAZZAQ not found or has wrong ID.';
  END IF;
END $$;

-- 2. Create Legal Company mapping (Using permanent legacy_company_id for idempotency)
INSERT INTO legal_companies (tenant_id, legacy_company_id, name_ar, name_en, base_currency, status)
SELECT 'd290f1ee-6c54-4b01-90e6-d701748f0851', id, name_ar, name_en, 'ILS', 'Active'
FROM companies
ON CONFLICT (tenant_id, legacy_company_id) DO NOTHING;

-- Reset sequence for legal_companies
SELECT setval(pg_get_serial_sequence('legal_companies', 'id'), COALESCE(MAX(id), 1)) FROM legal_companies;

-- 3. Create Default Branch
INSERT INTO branches (tenant_id, legal_company_id, branch_code, name_ar, name_en, is_default, status)
SELECT lc.tenant_id, lc.id, 'MAIN', 'الفرع الرئيسي', 'Main Branch', TRUE, 'Active'
FROM legal_companies lc
ON CONFLICT (legal_company_id, branch_code) DO NOTHING;

-- Reset sequence for branches
SELECT setval(pg_get_serial_sequence('branches', 'id'), COALESCE(MAX(id), 1)) FROM branches;

-- 4. Create Default Fiscal Year
INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, is_default, status)
SELECT lc.tenant_id, lc.id, 'FY2026', '2026-01-01', '2026-12-31', TRUE, 'Open'
FROM legal_companies lc
ON CONFLICT (legal_company_id, fiscal_code) DO NOTHING;

-- Reset sequence for fiscal_years
SELECT setval(pg_get_serial_sequence('fiscal_years', 'id'), COALESCE(MAX(id), 1)) FROM fiscal_years;

-- 5. Clone System Roles to Tenant Roles
INSERT INTO tenant_roles (tenant_id, role_name, description, is_system)
SELECT 'd290f1ee-6c54-4b01-90e6-d701748f0851', role, description, TRUE
FROM roles
ON CONFLICT (tenant_id, role_name) DO NOTHING;

-- 6. Clone Role Permissions
INSERT INTO tenant_role_permissions (tenant_role_id, module_name, can_view, can_add, can_edit, can_delete, can_print, can_export, can_approve, can_pay, can_apply_discount, can_toggle_tax)
SELECT tr.id, p.module_name, 
       (p.can_view = 'Yes'), (p.can_add = 'Yes'), (p.can_edit = 'Yes'), (p.can_delete = 'Yes'),
       (p.can_print = 'Yes'), (p.can_export = 'Yes'), (p.can_approve = 'Yes'), (p.can_pay = 'Yes'),
       (p.can_apply_discount = 'Yes'), (p.can_toggle_tax = 'Yes')
FROM permissions p
JOIN roles r ON r.role = p.role
JOIN tenant_roles tr ON tr.role_name = r.role AND tr.tenant_id = 'd290f1ee-6c54-4b01-90e6-d701748f0851'
ON CONFLICT (tenant_role_id, module_name) DO NOTHING;

-- 7. Populate memberships for all existing users
INSERT INTO tenant_memberships (user_id, tenant_id, role, status, version)
SELECT id, 'd290f1ee-6c54-4b01-90e6-d701748f0851', 'Admin', 'Active', 1
FROM users
ON CONFLICT (user_id, tenant_id) DO NOTHING;

-- 8. Populate user access assignments (Joining on user's actual role!)
INSERT INTO user_access_assignments (user_id, tenant_id, legal_company_id, branch_id, fiscal_year_id, tenant_role_id, status)
SELECT u.id, 'd290f1ee-6c54-4b01-90e6-d701748f0851', lc.id, b.id, fy.id, tr.id, 'Active'
FROM users u
CROSS JOIN legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN'
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = 'FY2026'
JOIN tenant_roles tr ON tr.tenant_id = lc.tenant_id AND tr.role_name = u.role
ON CONFLICT DO NOTHING;

-- Reset sequence for assignments
SELECT setval(pg_get_serial_sequence('user_access_assignments', 'id'), COALESCE(MAX(id), 1)) FROM user_access_assignments;

-- 9. Backfill all Tables containing company_id directly
UPDATE currencies c SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = c.company_id;
UPDATE accounts a SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = a.company_id;
UPDATE products p SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = p.company_id;
UPDATE customers c SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = c.company_id;
UPDATE suppliers s SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = s.company_id;
UPDATE settings s SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = s.company_id;
UPDATE notifications n SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = n.company_id;
UPDATE audit_logs al SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = al.company_id;
UPDATE audit_trail_logs atl SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = atl.company_id;
UPDATE print_logs pl SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = pl.company_id;

-- Backfill transactions and assign default branch/fiscal year
UPDATE sales_invoices si 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN'
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = 'FY2026'
WHERE lc.legacy_company_id = si.company_id;

UPDATE purchase_invoices pi 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN'
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = 'FY2026'
WHERE lc.legacy_company_id = pi.company_id;

UPDATE journal_entries je 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = 'FY2026'
WHERE lc.legacy_company_id = je.company_id;

UPDATE sales_returns sr 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN'
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = 'FY2026'
WHERE lc.legacy_company_id = sr.company_id;

UPDATE purchase_returns pr 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN'
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = 'FY2026'
WHERE lc.legacy_company_id = pr.company_id;

UPDATE draft_invoices di 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id
FROM legal_companies lc WHERE lc.legacy_company_id = di.company_id;

UPDATE warehouses w 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN'
WHERE lc.legacy_company_id = w.company_id;

UPDATE product_warehouse_stock pws 
SET tenant_id = w.tenant_id, legal_company_id = w.legal_company_id, branch_id = w.branch_id
FROM warehouses w WHERE w.id = pws.warehouse_id;

UPDATE employees e 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id
FROM legal_companies lc WHERE lc.legacy_company_id = e.company_id;

UPDATE fixed_assets fa 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id
FROM legal_companies lc WHERE lc.legacy_company_id = fa.company_id;

UPDATE inventory_movements im SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id FROM legal_companies lc JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN' WHERE lc.legacy_company_id = im.company_id;
UPDATE cashbox_transactions ct SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id FROM legal_companies lc JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN' WHERE lc.legacy_company_id = ct.company_id;
UPDATE expenses ex SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id FROM legal_companies lc JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN' WHERE lc.legacy_company_id = ex.company_id;
UPDATE attachments att SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = att.company_id;
UPDATE user_dashboard_settings uds SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = uds.company_id;
UPDATE waste_transactions wt SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = wt.company_id;
UPDATE deleted_records dr SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = dr.company_id;
UPDATE backups bk SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = bk.company_id;
UPDATE expense_categories ec SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = ec.company_id;
UPDATE recurring_expenses re SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = re.company_id;
UPDATE employee_advances ea SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = ea.company_id;
UPDATE payroll_runs pr SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = pr.company_id;
UPDATE payroll_items pi SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = pi.company_id;
UPDATE employee_attendance ea SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = ea.company_id;
UPDATE salary_payments sp SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = sp.company_id;
UPDATE asset_depreciation_schedule ads SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = ads.company_id;
UPDATE asset_transactions at SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = at.company_id;
UPDATE bom_formulas bf SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = bf.company_id;
UPDATE manufacturing_operations mo SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = mo.company_id;
UPDATE restaurant_orders ro SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id FROM legal_companies lc JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = 'MAIN' WHERE lc.legacy_company_id = ro.company_id;
UPDATE report_favorites rf SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rf.company_id;
UPDATE report_saved_filters rsf SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rsf.company_id;
UPDATE report_saved_layouts rsl SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rsl.company_id;
UPDATE report_templates rt SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rt.company_id;
UPDATE report_schedules rs SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rs.company_id;
UPDATE report_custom_definitions rcd SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rcd.company_id;
UPDATE report_pivot_definitions rpd SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rpd.company_id;
UPDATE report_background_jobs rbj SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rbj.company_id;
UPDATE report_materialized_cache rmc SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = rmc.company_id;
UPDATE report_audit_logs ral SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = ral.company_id;

-- 10. Backfill Child Table Surrogate Foreign Keys and Scopes
UPDATE sales_invoice_items sii 
SET tenant_id = si.tenant_id, legal_company_id = si.legal_company_id, invoice_id = si.invoice_id
FROM sales_invoices si 
WHERE si.invoice_no = sii.invoice_no;

UPDATE purchase_invoice_items pii 
SET tenant_id = pi.tenant_id, legal_company_id = pi.legal_company_id, invoice_id = pi.invoice_id
FROM purchase_invoices pi 
WHERE pi.invoice_no = pii.invoice_no;

UPDATE journal_entry_lines jel 
SET tenant_id = je.tenant_id, legal_company_id = je.legal_company_id, journal_entry_id = je.entry_id
FROM journal_entries je 
WHERE je.journal_id = jel.journal_id;

UPDATE journal_entry_lines jel 
SET account_id = a.account_id
FROM accounts a 
WHERE a.account_code = jel.account_code AND a.legal_company_id = jel.legal_company_id;

UPDATE sales_return_items sri 
SET tenant_id = sr.tenant_id, legal_company_id = sr.legal_company_id, return_id = sr.return_id
FROM sales_returns sr 
WHERE sr.return_no = sri.return_no;

UPDATE purchase_return_items pri 
SET tenant_id = pr.tenant_id, legal_company_id = pr.legal_company_id, return_id = pr.return_id
FROM purchase_returns pr 
WHERE pr.return_no = pri.return_no;

UPDATE draft_invoice_items dii 
SET tenant_id = di.tenant_id, legal_company_id = di.legal_company_id, draft_invoice_id = di.invoice_id
FROM draft_invoices di 
WHERE di.invoice_no = dii.invoice_no;

UPDATE bom_items bi 
SET tenant_id = bf.tenant_id, legal_company_id = bf.legal_company_id
FROM bom_formulas bf 
WHERE bf.id = bi.bom_formula_id;

UPDATE restaurant_order_items roi 
SET tenant_id = ro.tenant_id, legal_company_id = ro.legal_company_id
FROM restaurant_orders ro 
WHERE ro.id = roi.order_id;

-- 11. Sync serial sequences for newly altered legacy tables that have serial fields
SELECT setval(pg_get_serial_sequence('accounts', 'account_id'), COALESCE(MAX(account_id), 1)) FROM accounts;
SELECT setval(pg_get_serial_sequence('currencies', 'currency_id'), COALESCE(MAX(currency_id), 1)) FROM currencies;
SELECT setval(pg_get_serial_sequence('sales_invoices', 'invoice_id'), COALESCE(MAX(invoice_id), 1)) FROM sales_invoices;
SELECT setval(pg_get_serial_sequence('purchase_invoices', 'invoice_id'), COALESCE(MAX(invoice_id), 1)) FROM purchase_invoices;
SELECT setval(pg_get_serial_sequence('journal_entries', 'entry_id'), COALESCE(MAX(entry_id), 1)) FROM journal_entries;
SELECT setval(pg_get_serial_sequence('sales_returns', 'return_id'), COALESCE(MAX(return_id), 1)) FROM sales_returns;
SELECT setval(pg_get_serial_sequence('purchase_returns', 'return_id'), COALESCE(MAX(return_id), 1)) FROM purchase_returns;
SELECT setval(pg_get_serial_sequence('draft_invoices', 'invoice_id'), COALESCE(MAX(invoice_id), 1)) FROM draft_invoices;
