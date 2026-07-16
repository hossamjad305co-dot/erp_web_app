-- database/migrations/0011_data_backfill_mapping.sql
-- Idempotently map legacy data, create default tenant structures, clone roles, and backfill all tenant, company, branch, and surrogate keys.

-- Validation of input parameters in 0011_data_backfill_mapping.sql
DO $$
BEGIN
  IF current_setting('app.tenant_id', true) IS NULL OR current_setting('app.tenant_id', true) = '' THEN
    RAISE EXCEPTION 'Safety check failed: app.tenant_id is missing or empty';
  END IF;
  IF NOT current_setting('app.tenant_id', true) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
    RAISE EXCEPTION 'Safety check failed: app.tenant_id is not a valid UUID format';
  END IF;

  IF current_setting('app.tenant_code', true) IS NULL OR current_setting('app.tenant_code', true) = '' THEN
    RAISE EXCEPTION 'Safety check failed: app.tenant_code is missing or empty';
  END IF;

  IF current_setting('app.default_branch_code', true) IS NULL OR current_setting('app.default_branch_code', true) = '' THEN
    RAISE EXCEPTION 'Safety check failed: app.default_branch_code is missing or empty';
  END IF;

  IF current_setting('app.fiscal_year_code', true) IS NULL OR current_setting('app.fiscal_year_code', true) = '' THEN
    RAISE EXCEPTION 'Safety check failed: app.fiscal_year_code is missing or empty';
  END IF;

  IF current_setting('app.fiscal_year_start_date', true) IS NULL OR current_setting('app.fiscal_year_start_date', true) = '' THEN
    RAISE EXCEPTION 'Safety check failed: app.fiscal_year_start_date is missing or empty';
  END IF;

  IF current_setting('app.fiscal_year_end_date', true) IS NULL OR current_setting('app.fiscal_year_end_date', true) = '' THEN
    RAISE EXCEPTION 'Safety check failed: app.fiscal_year_end_date is missing or empty';
  END IF;
END $$;

-- 1. Create Default Tenant using transaction-local configuration settings
INSERT INTO tenants (id, code, name_ar, name_en, name, status)
VALUES (
  current_setting('app.tenant_id', false)::uuid,
  current_setting('app.tenant_code', false),
  current_setting('app.tenant_name_ar', false),
  current_setting('app.tenant_name_en', false),
  current_setting('app.tenant_name_en', false),
  'Active'
)
ON CONFLICT (code) DO NOTHING;

-- Verification of Tenant
DO $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_tenant_code VARCHAR;
BEGIN
  v_tenant_id := current_setting('app.tenant_id', false)::uuid;
  v_tenant_code := current_setting('app.tenant_code', false);
  
  SELECT COUNT(*) INTO v_count FROM tenants WHERE code = v_tenant_code AND id = v_tenant_id;
  IF v_count = 0 THEN
    RAISE EXCEPTION 'Identity mapping check failed: Tenant % not found or has wrong ID %.', v_tenant_code, v_tenant_id;
  END IF;
END $$;

-- 2. Create Legal Company mapping (Using permanent legacy_company_id for idempotency)
INSERT INTO legal_companies (tenant_id, legacy_company_id, name_ar, name_en, base_currency, status)
SELECT current_setting('app.tenant_id', false)::uuid, id, name_ar, name_en, 'ILS', 'Active'
FROM companies
ON CONFLICT (tenant_id, legacy_company_id) DO NOTHING;

-- Reset sequence for legal_companies
SELECT setval(pg_get_serial_sequence('legal_companies', 'id'), COALESCE(MAX(id), 1)) FROM legal_companies;

-- 3. Create Default Branch dynamically based on verified warehouses
DO $$
DECLARE
  v_warehouse_count INTEGER;
  v_warehouse_id INTEGER;
  v_warehouse_code VARCHAR;
  v_warehouse_name_ar VARCHAR;
  v_warehouse_name_en VARCHAR;
  v_company_id INTEGER;
  v_legal_company_id INTEGER;
  v_tenant_id UUID;
  v_branch_code VARCHAR;
  v_branch_name_ar VARCHAR;
  v_branch_name_en VARCHAR;
BEGIN
  -- Identify active default warehouses
  SELECT COUNT(*) INTO v_warehouse_count FROM warehouses WHERE is_default = 1 AND is_active = 1;
  IF v_warehouse_count = 0 THEN
    RAISE EXCEPTION 'Branch mapping failure: No active default warehouse exists.';
  ELSIF v_warehouse_count > 1 THEN
    RAISE EXCEPTION 'Branch mapping failure: More than one active default warehouse exists.';
  END IF;

  SELECT id, warehouse_code, warehouse_name_ar, warehouse_name_en, company_id 
  INTO v_warehouse_id, v_warehouse_code, v_warehouse_name_ar, v_warehouse_name_en, v_company_id
  FROM warehouses WHERE is_default = 1 AND is_active = 1;

  -- Get the mapped legal company
  SELECT id, tenant_id INTO v_legal_company_id, v_tenant_id 
  FROM legal_companies WHERE legacy_company_id = v_company_id AND tenant_id = current_setting('app.tenant_id', false)::uuid;
  
  IF v_legal_company_id IS NULL THEN
    RAISE EXCEPTION 'Branch mapping failure: Mapped legal company not found for legacy company %', v_company_id;
  END IF;

  -- Read configured branch values
  v_branch_code := current_setting('app.default_branch_code', false);
  v_branch_name_ar := current_setting('app.default_branch_name_ar', false);
  v_branch_name_en := current_setting('app.default_branch_name_en', false);

  -- Insert default branch
  INSERT INTO branches (tenant_id, legal_company_id, branch_code, name_ar, name_en, is_default, status)
  VALUES (v_tenant_id, v_legal_company_id, v_branch_code, v_branch_name_ar, v_branch_name_en, TRUE, 'Active')
  ON CONFLICT (legal_company_id, branch_code) DO NOTHING;
END $$;

-- Reset sequence for branches
SELECT setval(pg_get_serial_sequence('branches', 'id'), COALESCE(MAX(id), 1)) FROM branches;

-- 4. Create Default Fiscal Year Safely
DO $$
DECLARE
  v_fy_start TIMESTAMP;
  v_fy_end TIMESTAMP;
  v_invalid_count INTEGER;
  v_tenant_id UUID;
  v_fiscal_code VARCHAR;
  v_fiscal_status VARCHAR;
BEGIN
  v_tenant_id := current_setting('app.tenant_id', false)::uuid;
  v_fiscal_code := current_setting('app.fiscal_year_code', false);
  v_fiscal_status := current_setting('app.fiscal_year_status', false);
  v_fy_start := current_setting('app.fiscal_year_start_date', false)::timestamp;
  v_fy_end := current_setting('app.fiscal_year_end_date', false)::timestamp;

  -- Check if start date is after end date
  IF v_fy_start >= v_fy_end THEN
    RAISE EXCEPTION 'Fiscal year config error: Start date must be before end date.';
  END IF;

  -- Verify all existing transaction dates fall inside the proposed fiscal year
  SELECT COUNT(*) INTO v_invalid_count FROM journal_entries WHERE entry_date < v_fy_start OR entry_date > v_fy_end;
  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Fiscal year constraint failure: % journal entries fall outside fiscal period.', v_invalid_count;
  END IF;

  SELECT COUNT(*) INTO v_invalid_count FROM sales_invoices WHERE invoice_date < v_fy_start OR invoice_date > v_fy_end;
  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Fiscal year constraint failure: % sales invoices fall outside fiscal period.', v_invalid_count;
  END IF;

  SELECT COUNT(*) INTO v_invalid_count FROM purchase_invoices WHERE invoice_date < v_fy_start OR invoice_date > v_fy_end;
  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Fiscal year constraint failure: % purchase invoices fall outside fiscal period.', v_invalid_count;
  END IF;

  SELECT COUNT(*) INTO v_invalid_count FROM sales_returns WHERE return_date < v_fy_start OR return_date > v_fy_end;
  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Fiscal year constraint failure: % sales returns fall outside fiscal period.', v_invalid_count;
  END IF;

  SELECT COUNT(*) INTO v_invalid_count FROM purchase_returns WHERE return_date < v_fy_start OR return_date > v_fy_end;
  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Fiscal year constraint failure: % purchase returns fall outside fiscal period.', v_invalid_count;
  END IF;

  SELECT COUNT(*) INTO v_invalid_count FROM cashbox_transactions WHERE transaction_date < v_fy_start OR transaction_date > v_fy_end;
  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Fiscal year constraint failure: % cashbox transactions fall outside fiscal period.', v_invalid_count;
  END IF;

  SELECT COUNT(*) INTO v_invalid_count FROM inventory_movements WHERE movement_date < v_fy_start OR movement_date > v_fy_end;
  IF v_invalid_count > 0 THEN
    RAISE EXCEPTION 'Fiscal year constraint failure: % inventory movements fall outside fiscal period.', v_invalid_count;
  END IF;

  -- Insert the default fiscal year
  INSERT INTO fiscal_years (tenant_id, legal_company_id, fiscal_code, start_date, end_date, is_default, status)
  SELECT lc.tenant_id, lc.id, v_fiscal_code, v_fy_start::date, v_fy_end::date, TRUE, v_fiscal_status
  FROM legal_companies lc
  WHERE lc.tenant_id = v_tenant_id
  ON CONFLICT (legal_company_id, fiscal_code) DO NOTHING;
END $$;

-- Reset sequence for fiscal_years
SELECT setval(pg_get_serial_sequence('fiscal_years', 'id'), COALESCE(MAX(id), 1)) FROM fiscal_years;

-- 5. Clone System Roles to Tenant Roles
INSERT INTO tenant_roles (tenant_id, role_name, description, is_system)
SELECT current_setting('app.tenant_id', false)::uuid, role, description, TRUE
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
JOIN tenant_roles tr ON tr.role_name = r.role AND tr.tenant_id = current_setting('app.tenant_id', false)::uuid
ON CONFLICT (tenant_role_id, module_name) DO NOTHING;

-- Verification of Permissions Mapping
DO $$
DECLARE
  v_perm_count INTEGER;
  v_tenant_role_perm_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_perm_count FROM permissions;
  SELECT COUNT(*) INTO v_tenant_role_perm_count 
  FROM tenant_role_permissions trp
  JOIN tenant_roles tr ON tr.id = trp.tenant_role_id
  WHERE tr.tenant_id = current_setting('app.tenant_id', false)::uuid;

  IF v_tenant_role_perm_count < v_perm_count THEN
    RAISE EXCEPTION 'Permissions mapping failure: Mapped tenant permissions count (%) is less than system permissions count (%).', v_tenant_role_perm_count, v_perm_count;
  END IF;
END $$;

-- 7. Populate memberships for all existing active users
INSERT INTO tenant_memberships (user_id, tenant_id, role, status, version)
SELECT id, current_setting('app.tenant_id', false)::uuid, role, 'Active', 1
FROM users
WHERE deleted_at IS NULL AND status = 'Active'
ON CONFLICT (user_id, tenant_id) DO NOTHING;

-- 8. Populate user access assignments dynamically
INSERT INTO user_access_assignments (user_id, tenant_id, legal_company_id, branch_id, fiscal_year_id, tenant_role_id, status)
SELECT u.id, 
       current_setting('app.tenant_id', false)::uuid, 
       lc.id, 
       b.id, 
       fy.id, 
       tr.id, 
       'Active'
FROM users u
JOIN legal_companies lc ON lc.legacy_company_id = u.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false)
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = current_setting('app.fiscal_year_code', false)
JOIN tenant_roles tr ON tr.tenant_id = lc.tenant_id AND tr.role_name = u.role
WHERE u.deleted_at IS NULL AND u.status = 'Active'
ON CONFLICT DO NOTHING;

-- Reset sequence for assignments
SELECT setval(pg_get_serial_sequence('user_access_assignments', 'id'), COALESCE(MAX(id), 1)) FROM user_access_assignments;

-- Verification of Access Assignments Mapping
DO $$
DECLARE
  v_user_count INTEGER;
  v_assignment_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_user_count FROM users WHERE deleted_at IS NULL AND status = 'Active';
  SELECT COUNT(*) INTO v_assignment_count FROM user_access_assignments WHERE tenant_id = current_setting('app.tenant_id', false)::uuid;

  IF v_assignment_count < v_user_count THEN
    RAISE EXCEPTION 'Access assignment failure: Mapped access assignments count (%) is less than active users count (%). Some user mappings are missing.', v_assignment_count, v_user_count;
  END IF;
END $$;

-- 9. Backfill all Tables containing company_id directly
UPDATE currencies c SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = c.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE accounts a SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = a.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE products p SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = p.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE customers c SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = c.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE suppliers s SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = s.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE settings s SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = s.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE notifications n SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = n.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE audit_logs al SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = al.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE audit_trail_logs atl SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = atl.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;
UPDATE print_logs pl SET tenant_id = lc.tenant_id, legal_company_id = lc.id FROM legal_companies lc WHERE lc.legacy_company_id = pl.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

-- Backfill transactions and assign default branch/fiscal year
UPDATE sales_invoices si 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false)
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = current_setting('app.fiscal_year_code', false)
WHERE lc.legacy_company_id = si.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE purchase_invoices pi 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false)
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = current_setting('app.fiscal_year_code', false)
WHERE lc.legacy_company_id = pi.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE journal_entries je 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = current_setting('app.fiscal_year_code', false)
WHERE lc.legacy_company_id = je.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE sales_returns sr 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false)
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = current_setting('app.fiscal_year_code', false)
WHERE lc.legacy_company_id = sr.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE purchase_returns pr 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id, fiscal_year_id = fy.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false)
JOIN fiscal_years fy ON fy.legal_company_id = lc.id AND fy.fiscal_code = current_setting('app.fiscal_year_code', false)
WHERE lc.legacy_company_id = pr.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE draft_invoices di 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id
FROM legal_companies lc 
WHERE lc.legacy_company_id = di.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE warehouses w 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id
FROM legal_companies lc
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false)
WHERE lc.legacy_company_id = w.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE product_warehouse_stock pws 
SET tenant_id = w.tenant_id, legal_company_id = w.legal_company_id, branch_id = w.branch_id
FROM warehouses w 
WHERE w.id = pws.warehouse_id AND w.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE employees e 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id
FROM legal_companies lc 
WHERE lc.legacy_company_id = e.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE fixed_assets fa 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id
FROM legal_companies lc 
WHERE lc.legacy_company_id = fa.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE inventory_movements im 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id 
FROM legal_companies lc 
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false) 
WHERE lc.legacy_company_id = im.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE cashbox_transactions ct 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id 
FROM legal_companies lc 
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false) 
WHERE lc.legacy_company_id = ct.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE expenses ex 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id 
FROM legal_companies lc 
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false) 
WHERE lc.legacy_company_id = ex.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE attachments att 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = att.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE user_dashboard_settings uds 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = uds.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE waste_transactions wt 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = wt.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE deleted_records dr 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = dr.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE backups bk 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = bk.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE expense_categories ec 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = ec.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE recurring_expenses re 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = re.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE employee_advances ea 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = ea.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE payroll_runs pr 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = pr.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE payroll_items pi 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = pi.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE employee_attendance ea 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = ea.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE salary_payments sp 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = sp.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE asset_depreciation_schedule ads 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = ads.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE asset_transactions at 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = at.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE bom_formulas bf 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = bf.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE manufacturing_operations mo 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = mo.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE restaurant_orders ro 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id, branch_id = b.id 
FROM legal_companies lc 
JOIN branches b ON b.legal_company_id = lc.id AND b.branch_code = current_setting('app.default_branch_code', false) 
WHERE lc.legacy_company_id = ro.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_favorites rf 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rf.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_saved_filters rsf 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rsf.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_saved_layouts rsl 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rsl.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_templates rt 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rt.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_schedules rs 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rs.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_custom_definitions rcd 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rcd.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_pivot_definitions rpd 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rpd.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_background_jobs rbj 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rbj.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_materialized_cache rmc 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = rmc.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE report_audit_logs ral 
SET tenant_id = lc.tenant_id, legal_company_id = lc.id 
FROM legal_companies lc 
WHERE lc.legacy_company_id = ral.company_id AND lc.tenant_id = current_setting('app.tenant_id', false)::uuid;

-- 10. Backfill Child Table Surrogate Foreign Keys and Scopes
UPDATE sales_invoice_items sii 
SET tenant_id = si.tenant_id, legal_company_id = si.legal_company_id, invoice_id = si.invoice_id
FROM sales_invoices si 
WHERE si.invoice_no = sii.invoice_no AND si.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE purchase_invoice_items pii 
SET tenant_id = pi.tenant_id, legal_company_id = pi.legal_company_id, invoice_id = pi.invoice_id
FROM purchase_invoices pi 
WHERE pi.invoice_no = pii.invoice_no AND pi.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE journal_entry_lines jel 
SET tenant_id = je.tenant_id, legal_company_id = je.legal_company_id, journal_entry_id = je.entry_id
FROM journal_entries je 
WHERE je.journal_id = jel.journal_id AND je.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE journal_entry_lines jel 
SET account_id = a.account_id
FROM accounts a 
WHERE a.account_code = jel.account_code AND a.legal_company_id = jel.legal_company_id AND a.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE sales_return_items sri 
SET tenant_id = sr.tenant_id, legal_company_id = sr.legal_company_id, return_id = sr.return_id
FROM sales_returns sr 
WHERE sr.return_no = sri.return_no AND sr.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE purchase_return_items pri 
SET tenant_id = pr.tenant_id, legal_company_id = pr.legal_company_id, return_id = pr.return_id
FROM purchase_returns pr 
WHERE pr.return_no = pri.return_no AND pr.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE draft_invoice_items dii 
SET tenant_id = di.tenant_id, legal_company_id = di.legal_company_id, draft_invoice_id = di.invoice_id
FROM draft_invoices di 
WHERE di.invoice_no = dii.invoice_no AND di.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE bom_items bi 
SET tenant_id = bf.tenant_id, legal_company_id = bf.legal_company_id
FROM bom_formulas bf 
WHERE bf.id = bi.bom_formula_id AND bf.tenant_id = current_setting('app.tenant_id', false)::uuid;

UPDATE restaurant_order_items roi 
SET tenant_id = ro.tenant_id, legal_company_id = ro.legal_company_id
FROM restaurant_orders ro 
WHERE ro.id = roi.order_id AND ro.tenant_id = current_setting('app.tenant_id', false)::uuid;

-- 11. Sync serial sequences for newly altered legacy tables that have serial fields
SELECT setval(pg_get_serial_sequence('accounts', 'account_id'), COALESCE(MAX(account_id), 1)) FROM accounts;
SELECT setval(pg_get_serial_sequence('currencies', 'currency_id'), COALESCE(MAX(currency_id), 1)) FROM currencies;
SELECT setval(pg_get_serial_sequence('sales_invoices', 'invoice_id'), COALESCE(MAX(invoice_id), 1)) FROM sales_invoices;
SELECT setval(pg_get_serial_sequence('purchase_invoices', 'invoice_id'), COALESCE(MAX(invoice_id), 1)) FROM purchase_invoices;
SELECT setval(pg_get_serial_sequence('journal_entries', 'entry_id'), COALESCE(MAX(entry_id), 1)) FROM journal_entries;
SELECT setval(pg_get_serial_sequence('sales_returns', 'return_id'), COALESCE(MAX(return_id), 1)) FROM sales_returns;
SELECT setval(pg_get_serial_sequence('purchase_returns', 'return_id'), COALESCE(MAX(return_id), 1)) FROM purchase_returns;
SELECT setval(pg_get_serial_sequence('draft_invoices', 'invoice_id'), COALESCE(MAX(invoice_id), 1)) FROM draft_invoices;
