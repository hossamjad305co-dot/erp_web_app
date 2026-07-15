-- database/migrations/0014_safe_compatibility.sql
-- Implement dynamic, safe legacy scope derivation functions and triggers.
-- No static/fixed tenant or company defaults are used; missing scope fails closed.

-- 1. Scope derivation for top-level legacy tables (currencies, accounts, products, customers, suppliers, employees, fixed_assets, draft_invoices)
CREATE OR REPLACE FUNCTION fn_derive_company_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
BEGIN
  -- Authoritative mapping lookup
  SELECT COUNT(*), MIN(id)
  INTO v_count, v_lc_id
  FROM legal_companies
  WHERE legacy_company_id = NEW.company_id;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'No legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = 'P0002'; -- No data found
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = '21000'; -- Cardinality violation
  END IF;

  SELECT tenant_id INTO v_tenant_id
  FROM legal_companies
  WHERE id = v_lc_id;

  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_derive_scope_currencies
  BEFORE INSERT ON currencies
  FOR EACH ROW EXECUTE FUNCTION fn_derive_company_scope();

CREATE OR REPLACE TRIGGER trg_derive_scope_accounts
  BEFORE INSERT ON accounts
  FOR EACH ROW EXECUTE FUNCTION fn_derive_company_scope();

CREATE OR REPLACE TRIGGER trg_derive_scope_products
  BEFORE INSERT ON products
  FOR EACH ROW EXECUTE FUNCTION fn_derive_company_scope();

CREATE OR REPLACE TRIGGER trg_derive_scope_customers
  BEFORE INSERT ON customers
  FOR EACH ROW EXECUTE FUNCTION fn_derive_company_scope();

CREATE OR REPLACE TRIGGER trg_derive_scope_suppliers
  BEFORE INSERT ON suppliers
  FOR EACH ROW EXECUTE FUNCTION fn_derive_company_scope();

CREATE OR REPLACE TRIGGER trg_derive_scope_employees
  BEFORE INSERT ON employees
  FOR EACH ROW EXECUTE FUNCTION fn_derive_company_scope();

CREATE OR REPLACE TRIGGER trg_derive_scope_fixed_assets
  BEFORE INSERT ON fixed_assets
  FOR EACH ROW EXECUTE FUNCTION fn_derive_company_scope();

CREATE OR REPLACE TRIGGER trg_derive_scope_draft_invoices
  BEFORE INSERT ON draft_invoices
  FOR EACH ROW EXECUTE FUNCTION fn_derive_company_scope();


-- 2. Scope derivation for warehouses (includes company mapping & branch_id default validation)
CREATE OR REPLACE FUNCTION fn_derive_warehouse_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_branch_count INTEGER;
  v_branch_id INTEGER;
BEGIN
  -- Resolve company
  SELECT COUNT(*), MIN(id)
  INTO v_count, v_lc_id
  FROM legal_companies
  WHERE legacy_company_id = NEW.company_id;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'No legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = 'P0002';
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id INTO v_tenant_id
  FROM legal_companies
  WHERE id = v_lc_id;

  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;

  -- Resolve branch_id
  IF NEW.branch_id IS NULL THEN
    SELECT COUNT(*), MAX(id)
    INTO v_branch_count, v_branch_id
    FROM branches
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND status = 'Active' 
      AND is_default = TRUE;

    IF v_branch_count = 0 THEN
      RAISE EXCEPTION 'No active default branch found for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_branch_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous default branch for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.branch_id := v_branch_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_derive_scope_warehouses
  BEFORE INSERT ON warehouses
  FOR EACH ROW EXECUTE FUNCTION fn_derive_warehouse_scope();


-- 3. Scope derivation for product_warehouse_stock (derived directly from warehouses)
CREATE OR REPLACE FUNCTION fn_derive_pws_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_w_row RECORD;
BEGIN
  SELECT tenant_id, legal_company_id, branch_id 
  INTO v_w_row
  FROM warehouses
  WHERE id = NEW.warehouse_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent warehouse ID % not found for product_warehouse_stock', NEW.warehouse_id
      USING ERRCODE = 'P0002';
  END IF;

  NEW.tenant_id := v_w_row.tenant_id;
  NEW.legal_company_id := v_w_row.legal_company_id;
  NEW.branch_id := v_w_row.branch_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_derive_scope_pws
  BEFORE INSERT ON product_warehouse_stock
  FOR EACH ROW EXECUTE FUNCTION fn_derive_pws_scope();


-- 4. Scope derivation for sales_invoices
CREATE OR REPLACE FUNCTION fn_derive_sales_invoice_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_branch_count INTEGER;
  v_branch_id INTEGER;
  v_fy_count INTEGER;
  v_fy_id INTEGER;
  v_date DATE;
BEGIN
  SELECT COUNT(*), MIN(id)
  INTO v_count, v_lc_id
  FROM legal_companies
  WHERE legacy_company_id = NEW.company_id;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'No legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = 'P0002';
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id INTO v_tenant_id
  FROM legal_companies
  WHERE id = v_lc_id;

  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;

  IF NEW.branch_id IS NULL THEN
    SELECT COUNT(*), MAX(id)
    INTO v_branch_count, v_branch_id
    FROM branches
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND status = 'Active' 
      AND is_default = TRUE;

    IF v_branch_count = 0 THEN
      RAISE EXCEPTION 'No active default branch found for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_branch_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous default branch for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.branch_id := v_branch_id;
  END IF;

  IF NEW.fiscal_year_id IS NULL THEN
    v_date := COALESCE(NEW.invoice_date::date, NEW.created_at::date, CURRENT_DATE);
    SELECT COUNT(*), MAX(id)
    INTO v_fy_count, v_fy_id
    FROM fiscal_years
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND start_date <= v_date 
      AND end_date >= v_date;

    IF v_fy_count = 0 THEN
      RAISE EXCEPTION 'No matching fiscal year found for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_fy_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous/overlapping fiscal year for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.fiscal_year_id := v_fy_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_derive_scope_sales_invoices
  BEFORE INSERT ON sales_invoices
  FOR EACH ROW EXECUTE FUNCTION fn_derive_sales_invoice_scope();


-- 5. Scope derivation for purchase_invoices
CREATE OR REPLACE FUNCTION fn_derive_purchase_invoice_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_branch_count INTEGER;
  v_branch_id INTEGER;
  v_fy_count INTEGER;
  v_fy_id INTEGER;
  v_date DATE;
BEGIN
  SELECT COUNT(*), MIN(id)
  INTO v_count, v_lc_id
  FROM legal_companies
  WHERE legacy_company_id = NEW.company_id;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'No legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = 'P0002';
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id INTO v_tenant_id
  FROM legal_companies
  WHERE id = v_lc_id;

  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;

  IF NEW.branch_id IS NULL THEN
    SELECT COUNT(*), MAX(id)
    INTO v_branch_count, v_branch_id
    FROM branches
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND status = 'Active' 
      AND is_default = TRUE;

    IF v_branch_count = 0 THEN
      RAISE EXCEPTION 'No active default branch found for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_branch_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous default branch for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.branch_id := v_branch_id;
  END IF;

  IF NEW.fiscal_year_id IS NULL THEN
    v_date := COALESCE(NEW.invoice_date::date, NEW.created_at::date, CURRENT_DATE);
    SELECT COUNT(*), MAX(id)
    INTO v_fy_count, v_fy_id
    FROM fiscal_years
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND start_date <= v_date 
      AND end_date >= v_date;

    IF v_fy_count = 0 THEN
      RAISE EXCEPTION 'No matching fiscal year found for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_fy_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous/overlapping fiscal year for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.fiscal_year_id := v_fy_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_derive_scope_purchase_invoices
  BEFORE INSERT ON purchase_invoices
  FOR EACH ROW EXECUTE FUNCTION fn_derive_purchase_invoice_scope();


-- 6. Scope derivation for sales_returns
CREATE OR REPLACE FUNCTION fn_derive_sales_return_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_branch_count INTEGER;
  v_branch_id INTEGER;
  v_fy_count INTEGER;
  v_fy_id INTEGER;
  v_date DATE;
BEGIN
  SELECT COUNT(*), MIN(id)
  INTO v_count, v_lc_id
  FROM legal_companies
  WHERE legacy_company_id = NEW.company_id;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'No legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = 'P0002';
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id INTO v_tenant_id
  FROM legal_companies
  WHERE id = v_lc_id;

  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;

  IF NEW.branch_id IS NULL THEN
    SELECT COUNT(*), MAX(id)
    INTO v_branch_count, v_branch_id
    FROM branches
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND status = 'Active' 
      AND is_default = TRUE;

    IF v_branch_count = 0 THEN
      RAISE EXCEPTION 'No active default branch found for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_branch_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous default branch for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.branch_id := v_branch_id;
  END IF;

  IF NEW.fiscal_year_id IS NULL THEN
    v_date := COALESCE(NEW.return_date::date, NEW.created_at::date, CURRENT_DATE);
    SELECT COUNT(*), MAX(id)
    INTO v_fy_count, v_fy_id
    FROM fiscal_years
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND start_date <= v_date 
      AND end_date >= v_date;

    IF v_fy_count = 0 THEN
      RAISE EXCEPTION 'No matching fiscal year found for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_fy_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous/overlapping fiscal year for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.fiscal_year_id := v_fy_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_derive_scope_sales_returns
  BEFORE INSERT ON sales_returns
  FOR EACH ROW EXECUTE FUNCTION fn_derive_sales_return_scope();


-- 7. Scope derivation for purchase_returns
CREATE OR REPLACE FUNCTION fn_derive_purchase_return_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_branch_count INTEGER;
  v_branch_id INTEGER;
  v_fy_count INTEGER;
  v_fy_id INTEGER;
  v_date DATE;
BEGIN
  SELECT COUNT(*), MIN(id)
  INTO v_count, v_lc_id
  FROM legal_companies
  WHERE legacy_company_id = NEW.company_id;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'No legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = 'P0002';
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id INTO v_tenant_id
  FROM legal_companies
  WHERE id = v_lc_id;

  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;

  IF NEW.branch_id IS NULL THEN
    SELECT COUNT(*), MAX(id)
    INTO v_branch_count, v_branch_id
    FROM branches
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND status = 'Active' 
      AND is_default = TRUE;

    IF v_branch_count = 0 THEN
      RAISE EXCEPTION 'No active default branch found for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_branch_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous default branch for tenant % and legal company %', v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.branch_id := v_branch_id;
  END IF;

  IF NEW.fiscal_year_id IS NULL THEN
    v_date := COALESCE(NEW.return_date::date, NEW.created_at::date, CURRENT_DATE);
    SELECT COUNT(*), MAX(id)
    INTO v_fy_count, v_fy_id
    FROM fiscal_years
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND start_date <= v_date 
      AND end_date >= v_date;

    IF v_fy_count = 0 THEN
      RAISE EXCEPTION 'No matching fiscal year found for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_fy_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous/overlapping fiscal year for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.fiscal_year_id := v_fy_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_derive_scope_purchase_returns
  BEFORE INSERT ON purchase_returns
  FOR EACH ROW EXECUTE FUNCTION fn_derive_purchase_return_scope();


-- 8. Scope derivation for journal_entries
CREATE OR REPLACE FUNCTION fn_derive_journal_entry_scope()
RETURNS TRIGGER AS $$
DECLARE
  v_count INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_fy_count INTEGER;
  v_fy_id INTEGER;
  v_date DATE;
BEGIN
  SELECT COUNT(*), MIN(id)
  INTO v_count, v_lc_id
  FROM legal_companies
  WHERE legacy_company_id = NEW.company_id;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'No legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = 'P0002';
  ELSIF v_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous legal company mapping found for legacy company_id %', NEW.company_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id INTO v_tenant_id
  FROM legal_companies
  WHERE id = v_lc_id;

  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;

  IF NEW.fiscal_year_id IS NULL THEN
    v_date := COALESCE(NEW.entry_date::date, NEW.created_at::date, CURRENT_DATE);
    SELECT COUNT(*), MAX(id)
    INTO v_fy_count, v_fy_id
    FROM fiscal_years
    WHERE tenant_id = v_tenant_id 
      AND legal_company_id = v_lc_id 
      AND start_date <= v_date 
      AND end_date >= v_date;

    IF v_fy_count = 0 THEN
      RAISE EXCEPTION 'No matching fiscal year found for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = 'P0002';
    ELSIF v_fy_count > 1 THEN
      RAISE EXCEPTION 'Ambiguous/overlapping fiscal year for date % in tenant % and legal company %', v_date, v_tenant_id, v_lc_id
        USING ERRCODE = '21000';
    END IF;

    NEW.fiscal_year_id := v_fy_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_derive_scope_journal_entries
  BEFORE INSERT ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION fn_derive_journal_entry_scope();


-- 9. Autofill triggers for child tables (sales_invoice_items, purchase_invoice_items, journal_entry_lines, sales_return_items, purchase_return_items, draft_invoice_items)

CREATE OR REPLACE FUNCTION fn_autofill_sales_invoice_items()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_count INTEGER;
  v_parent_id INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_context_tenant TEXT;
BEGIN
  v_context_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');

  SELECT COUNT(*), MIN(invoice_id)
  INTO v_parent_count, v_parent_id
  FROM sales_invoices
  WHERE invoice_no = NEW.invoice_no
    AND (NEW.tenant_id IS NULL OR tenant_id = NEW.tenant_id)
    AND (NEW.legal_company_id IS NULL OR legal_company_id = NEW.legal_company_id)
    AND (v_context_tenant IS NULL OR tenant_id = v_context_tenant::uuid);

  IF v_parent_count = 0 THEN
    RAISE EXCEPTION 'No parent sales_invoice found for invoice_no %', NEW.invoice_no
      USING ERRCODE = 'P0002';
  ELSIF v_parent_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous parent sales_invoice (multiple matches) found for invoice_no %', NEW.invoice_no
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id, legal_company_id INTO v_tenant_id, v_lc_id
  FROM sales_invoices
  WHERE invoice_id = v_parent_id;

  NEW.invoice_id := v_parent_id;
  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_autofill_sales_invoice_items
  BEFORE INSERT ON sales_invoice_items
  FOR EACH ROW EXECUTE FUNCTION fn_autofill_sales_invoice_items();


CREATE OR REPLACE FUNCTION fn_autofill_purchase_invoice_items()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_count INTEGER;
  v_parent_id INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_context_tenant TEXT;
BEGIN
  v_context_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');

  SELECT COUNT(*), MIN(invoice_id)
  INTO v_parent_count, v_parent_id
  FROM purchase_invoices
  WHERE invoice_no = NEW.invoice_no
    AND (NEW.tenant_id IS NULL OR tenant_id = NEW.tenant_id)
    AND (NEW.legal_company_id IS NULL OR legal_company_id = NEW.legal_company_id)
    AND (v_context_tenant IS NULL OR tenant_id = v_context_tenant::uuid);

  IF v_parent_count = 0 THEN
    RAISE EXCEPTION 'No parent purchase_invoice found for invoice_no %', NEW.invoice_no
      USING ERRCODE = 'P0002';
  ELSIF v_parent_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous parent purchase_invoice (multiple matches) found for invoice_no %', NEW.invoice_no
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id, legal_company_id INTO v_tenant_id, v_lc_id
  FROM purchase_invoices
  WHERE invoice_id = v_parent_id;

  NEW.invoice_id := v_parent_id;
  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_autofill_purchase_invoice_items
  BEFORE INSERT ON purchase_invoice_items
  FOR EACH ROW EXECUTE FUNCTION fn_autofill_purchase_invoice_items();


CREATE OR REPLACE FUNCTION fn_autofill_journal_entry_lines()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_count INTEGER;
  v_parent_id INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_acc_count INTEGER;
  v_acc_id INTEGER;
  v_context_tenant TEXT;
BEGIN
  v_context_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');

  -- Look up parent journal entry
  SELECT COUNT(*), MIN(entry_id)
  INTO v_parent_count, v_parent_id
  FROM journal_entries
  WHERE journal_id = NEW.journal_id
    AND (NEW.tenant_id IS NULL OR tenant_id = NEW.tenant_id)
    AND (NEW.legal_company_id IS NULL OR legal_company_id = NEW.legal_company_id)
    AND (v_context_tenant IS NULL OR tenant_id = v_context_tenant::uuid);

  IF v_parent_count = 0 THEN
    RAISE EXCEPTION 'No parent journal_entry found for journal_id %', NEW.journal_id
      USING ERRCODE = 'P0002';
  ELSIF v_parent_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous parent journal_entry (multiple matches) found for journal_id %', NEW.journal_id
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id, legal_company_id INTO v_tenant_id, v_lc_id
  FROM journal_entries
  WHERE entry_id = v_parent_id;

  NEW.journal_entry_id := v_parent_id;
  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;

  -- Look up account_id under exact parent derived scopes
  SELECT COUNT(*), MAX(account_id)
  INTO v_acc_count, v_acc_id
  FROM accounts
  WHERE account_code = NEW.account_code
    AND tenant_id = v_tenant_id
    AND legal_company_id = v_lc_id;

  IF v_acc_count = 0 THEN
    RAISE EXCEPTION 'No account found for account_code % in tenant % and legal company %', NEW.account_code, v_tenant_id, v_lc_id
      USING ERRCODE = 'P0002';
  ELSIF v_acc_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous account (multiple matches) for account_code % in tenant % and legal company %', NEW.account_code, v_tenant_id, v_lc_id
      USING ERRCODE = '21000';
  END IF;

  NEW.account_id := v_acc_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_autofill_journal_entry_lines
  BEFORE INSERT ON journal_entry_lines
  FOR EACH ROW EXECUTE FUNCTION fn_autofill_journal_entry_lines();


CREATE OR REPLACE FUNCTION fn_autofill_sales_return_items()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_count INTEGER;
  v_parent_id INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_context_tenant TEXT;
BEGIN
  v_context_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');

  SELECT COUNT(*), MIN(return_id)
  INTO v_parent_count, v_parent_id
  FROM sales_returns
  WHERE return_no = NEW.return_no
    AND (NEW.tenant_id IS NULL OR tenant_id = NEW.tenant_id)
    AND (NEW.legal_company_id IS NULL OR legal_company_id = NEW.legal_company_id)
    AND (v_context_tenant IS NULL OR tenant_id = v_context_tenant::uuid);

  IF v_parent_count = 0 THEN
    RAISE EXCEPTION 'No parent sales_return found for return_no %', NEW.return_no
      USING ERRCODE = 'P0002';
  ELSIF v_parent_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous parent sales_return (multiple matches) found for return_no %', NEW.return_no
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id, legal_company_id INTO v_tenant_id, v_lc_id
  FROM sales_returns
  WHERE return_id = v_parent_id;

  NEW.return_id := v_parent_id;
  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_autofill_sales_return_items
  BEFORE INSERT ON sales_return_items
  FOR EACH ROW EXECUTE FUNCTION fn_autofill_sales_return_items();


CREATE OR REPLACE FUNCTION fn_autofill_purchase_return_items()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_count INTEGER;
  v_parent_id INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_context_tenant TEXT;
BEGIN
  v_context_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');

  SELECT COUNT(*), MIN(return_id)
  INTO v_parent_count, v_parent_id
  FROM purchase_returns
  WHERE return_no = NEW.return_no
    AND (NEW.tenant_id IS NULL OR tenant_id = NEW.tenant_id)
    AND (NEW.legal_company_id IS NULL OR legal_company_id = NEW.legal_company_id)
    AND (v_context_tenant IS NULL OR tenant_id = v_context_tenant::uuid);

  IF v_parent_count = 0 THEN
    RAISE EXCEPTION 'No parent purchase_return found for return_no %', NEW.return_no
      USING ERRCODE = 'P0002';
  ELSIF v_parent_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous parent purchase_return (multiple matches) found for return_no %', NEW.return_no
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id, legal_company_id INTO v_tenant_id, v_lc_id
  FROM purchase_returns
  WHERE return_id = v_parent_id;

  NEW.return_id := v_parent_id;
  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_autofill_purchase_return_items
  BEFORE INSERT ON purchase_return_items
  FOR EACH ROW EXECUTE FUNCTION fn_autofill_purchase_return_items();


CREATE OR REPLACE FUNCTION fn_autofill_draft_invoice_items()
RETURNS TRIGGER AS $$
DECLARE
  v_parent_count INTEGER;
  v_parent_id INTEGER;
  v_tenant_id UUID;
  v_lc_id INTEGER;
  v_context_tenant TEXT;
BEGIN
  v_context_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');

  SELECT COUNT(*), MIN(invoice_id)
  INTO v_parent_count, v_parent_id
  FROM draft_invoices
  WHERE invoice_no = NEW.invoice_no
    AND (NEW.tenant_id IS NULL OR tenant_id = NEW.tenant_id)
    AND (NEW.legal_company_id IS NULL OR legal_company_id = NEW.legal_company_id)
    AND (v_context_tenant IS NULL OR tenant_id = v_context_tenant::uuid);

  IF v_parent_count = 0 THEN
    RAISE EXCEPTION 'No parent draft_invoice found for invoice_no %', NEW.invoice_no
      USING ERRCODE = 'P0002';
  ELSIF v_parent_count > 1 THEN
    RAISE EXCEPTION 'Ambiguous parent draft_invoice (multiple matches) found for invoice_no %', NEW.invoice_no
      USING ERRCODE = '21000';
  END IF;

  SELECT tenant_id, legal_company_id INTO v_tenant_id, v_lc_id
  FROM draft_invoices
  WHERE invoice_id = v_parent_id;

  NEW.draft_invoice_id := v_parent_id;
  NEW.tenant_id := v_tenant_id;
  NEW.legal_company_id := v_lc_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_autofill_draft_invoice_items
  BEFORE INSERT ON draft_invoice_items
  FOR EACH ROW EXECUTE FUNCTION fn_autofill_draft_invoice_items();
