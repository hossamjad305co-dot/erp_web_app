-- 0023_journal_posting_engine.sql
-- Phase 8: General Ledger Posting, Double-Entry Validation, Journal Lifecycle, and Financial Auditability

-- ============================================================================
-- 1. PREFLIGHT LEGACY DATA INTEGRITY & CLASSIFICATION CHECKS
-- ============================================================================
DO $$
DECLARE
  v_orphan_count INT;
  v_ambiguous_count INT;
  v_gl_rows INT;
BEGIN
  -- Check 1: Detect orphan lines matching 0 journal headers
  SELECT COUNT(*) INTO v_orphan_count
  FROM journal_entry_lines l
  LEFT JOIN journal_entries e
    ON l.journal_id = e.journal_id AND l.tenant_id = e.tenant_id AND l.legal_company_id = e.legal_company_id
  WHERE e.entry_id IS NULL;

  IF v_orphan_count > 0 THEN
    RAISE EXCEPTION 'MIGRATION_ABORTED: Detected % unlinked legacy journal entry lines.', v_orphan_count USING ERRCODE = '23502';
  END IF;

  -- Check 2: Detect ambiguous lines matching > 1 journal headers
  SELECT COUNT(*) INTO v_ambiguous_count
  FROM (
    SELECT l.id, COUNT(e.entry_id) AS header_matches
    FROM journal_entry_lines l
    JOIN journal_entries e
      ON l.journal_id = e.journal_id AND l.tenant_id = e.tenant_id AND l.legal_company_id = e.legal_company_id
    GROUP BY l.id
    HAVING COUNT(e.entry_id) > 1
  ) amb;

  IF v_ambiguous_count > 0 THEN
    RAISE EXCEPTION 'MIGRATION_ABORTED: Detected % legacy lines matching multiple headers.', v_ambiguous_count USING ERRCODE = '23502';
  END IF;

  -- Check 3: Verify legacy general_ledger_lines table contains 0 rows before drop
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'general_ledger_lines' AND table_type = 'BASE TABLE') THEN
    EXECUTE 'SELECT COUNT(*) FROM public.general_ledger_lines' INTO v_gl_rows;
    IF v_gl_rows > 0 THEN
      RAISE EXCEPTION 'MIGRATION_ABORTED: Legacy general_ledger_lines table contains % rows.', v_gl_rows USING ERRCODE = '23502';
    END IF;
  END IF;
END $$;

-- ============================================================================
-- 2. ALTER JOURNAL_ENTRIES WITH LIFECYCLE & IDENTITY COLUMNS
-- ============================================================================
ALTER TABLE journal_entries
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NULL,
  ADD COLUMN IF NOT EXISTS posted_at TIMESTAMP WITH TIME ZONE NULL,
  ADD COLUMN IF NOT EXISTS posted_by_user_id INT NULL REFERENCES users(id),
  ADD COLUMN IF NOT EXISTS posted_by_username VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS request_hash VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS source_request_hash VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS reversal_of_entry_id INT NULL,
  ADD COLUMN IF NOT EXISTS journal_type VARCHAR(10) NULL DEFAULT 'JV',
  ADD COLUMN IF NOT EXISTS journal_number VARCHAR(50) NULL;

-- Deterministic backfill of historical journal headers
UPDATE journal_entries
SET
  status = 'Posted',
  posted_at = COALESCE(posted_at, created_at, CURRENT_TIMESTAMP),
  posted_by_username = COALESCE(posted_by_username, authorized_operator, 'SYSTEM_BACKFILL'),
  journal_type = COALESCE(journal_type, 'JV'),
  journal_number = COALESCE(journal_number, journal_id)
WHERE status IS NULL;

-- Apply NOT NULL constraints after deterministic backfill
ALTER TABLE journal_entries
  ALTER COLUMN status SET NOT NULL,
  ALTER COLUMN journal_type SET NOT NULL,
  ALTER COLUMN journal_number SET NOT NULL;

-- Add status check constraint
ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS chk_journal_entries_status;
ALTER TABLE journal_entries ADD CONSTRAINT chk_journal_entries_status
  CHECK (status IN ('Draft', 'Validated', 'Approved', 'Posted', 'Reversed', 'Voided'));

-- Ensure entry_id unique constraint exists on parent table
ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS fk_journal_entries_reversal;
ALTER TABLE journal_entries DROP CONSTRAINT IF EXISTS uq_journal_entries_entry_id;
ALTER TABLE journal_entries ADD CONSTRAINT uq_journal_entries_entry_id
  UNIQUE (entry_id);

-- Self-referential reversal FK after unique constraint creation
ALTER TABLE journal_entries ADD CONSTRAINT fk_journal_entries_reversal
  FOREIGN KEY (reversal_of_entry_id) REFERENCES journal_entries(entry_id) ON DELETE RESTRICT;

-- Composite unique constraints for scoped journal number and idempotency
ALTER TABLE journal_entries
  DROP CONSTRAINT IF EXISTS uq_journal_entries_scoped_number,
  ADD CONSTRAINT uq_journal_entries_scoped_number UNIQUE (tenant_id, legal_company_id, fiscal_year_id, ref_type, journal_number);

ALTER TABLE journal_entries
  DROP CONSTRAINT IF EXISTS uq_journal_entries_idempotency,
  ADD CONSTRAINT uq_journal_entries_idempotency UNIQUE (tenant_id, legal_company_id, idempotency_key);

-- ============================================================================
-- 3. ALTER JOURNAL_ENTRY_LINES WITH SURROGATES & COMPOSITE FKs
-- ============================================================================
ALTER TABLE journal_entry_lines
  ADD COLUMN IF NOT EXISTS journal_entry_id INT NULL,
  ADD COLUMN IF NOT EXISTS cost_center_id INT NULL,
  ADD COLUMN IF NOT EXISTS department_id INT NULL,
  ADD COLUMN IF NOT EXISTS branch_id INT NULL;

-- Backfill journal_entry_id safely from verified preflight matching
UPDATE journal_entry_lines l
SET journal_entry_id = e.entry_id
FROM journal_entries e
WHERE l.journal_id = e.journal_id
  AND l.tenant_id = e.tenant_id
  AND l.legal_company_id = e.legal_company_id
  AND l.journal_entry_id IS NULL;

-- Verify all lines received valid surrogate parent key
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM journal_entry_lines WHERE journal_entry_id IS NULL) THEN
    RAISE EXCEPTION 'MIGRATION_ABORTED: journal_entry_lines contains unassigned parent entry IDs.' USING ERRCODE = '23502';
  END IF;
END $$;

ALTER TABLE journal_entry_lines ALTER COLUMN journal_entry_id SET NOT NULL;

-- Composite & single foreign keys
ALTER TABLE journal_entry_lines
  DROP CONSTRAINT IF EXISTS fk_journal_lines_composite_header,
  ADD CONSTRAINT fk_journal_lines_composite_header FOREIGN KEY (tenant_id, legal_company_id, journal_entry_id) REFERENCES journal_entries(tenant_id, legal_company_id, entry_id) ON DELETE RESTRICT;

ALTER TABLE journal_entry_lines
  DROP CONSTRAINT IF EXISTS fk_journal_lines_account_composite,
  ADD CONSTRAINT fk_journal_lines_account_composite FOREIGN KEY (tenant_id, legal_company_id, account_id) REFERENCES accounts(tenant_id, legal_company_id, account_id) ON DELETE RESTRICT;

ALTER TABLE journal_entry_lines
  DROP CONSTRAINT IF EXISTS fk_journal_lines_cost_center,
  ADD CONSTRAINT fk_journal_lines_cost_center FOREIGN KEY (cost_center_id) REFERENCES cost_centers(id) ON DELETE RESTRICT;

ALTER TABLE journal_entry_lines
  DROP CONSTRAINT IF EXISTS fk_journal_lines_department,
  ADD CONSTRAINT fk_journal_lines_department FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE RESTRICT;

ALTER TABLE journal_entry_lines
  DROP CONSTRAINT IF EXISTS fk_journal_lines_branch,
  ADD CONSTRAINT fk_journal_lines_branch FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT;

-- Single-side non-negative line constraint
ALTER TABLE journal_entry_lines DROP CONSTRAINT IF EXISTS chk_journal_line_single_side;
ALTER TABLE journal_entry_lines ADD CONSTRAINT chk_journal_line_single_side
  CHECK (
    debit >= 0 AND credit >= 0 AND (
      (debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)
    )
  );

-- ============================================================================
-- 4. DOCUMENT NUMBER COUNTER SEQUENCE TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS journal_number_sequences (
  tenant_id UUID NOT NULL,
  legal_company_id INT NOT NULL,
  fiscal_year_id INT NOT NULL,
  journal_type VARCHAR(10) NOT NULL,
  current_val INT NOT NULL DEFAULT 10000,
  PRIMARY KEY (tenant_id, legal_company_id, fiscal_year_id, journal_type),
  FOREIGN KEY (tenant_id, legal_company_id) REFERENCES legal_companies(tenant_id, id) ON DELETE RESTRICT
);

ALTER TABLE journal_number_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_number_sequences FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_journal_seq_tenant ON journal_number_sequences;
CREATE POLICY p_journal_seq_tenant ON journal_number_sequences
  FOR ALL USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id());

-- ============================================================================
-- 5. RESTRICTED FINANCIAL OWNERS & GENERAL LEDGER VIEWS
-- ============================================================================

-- Create dedicated non-superuser financial owners
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'accounting_journal_executor_owner') THEN
    CREATE ROLE accounting_journal_executor_owner WITH NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'accounting_gl_projection_owner') THEN
    CREATE ROLE accounting_gl_projection_owner WITH NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
  BEGIN
    EXECUTE 'GRANT accounting_journal_executor_owner TO CURRENT_USER';
    EXECUTE 'GRANT accounting_gl_projection_owner TO CURRENT_USER';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  BEGIN
    EXECUTE 'GRANT USAGE, CREATE ON SCHEMA public TO accounting_journal_executor_owner, accounting_gl_projection_owner';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
END $$;

DROP VIEW IF EXISTS public.general_ledger_lines_v2 CASCADE;
DROP VIEW IF EXISTS public.general_ledger_lines CASCADE;
DROP TABLE IF EXISTS public.general_ledger_lines CASCADE;

-- Legacy View: Exposes exact original 8 columns only
CREATE OR REPLACE VIEW public.general_ledger_lines
WITH (security_barrier = true, security_invoker = false) AS
SELECT
  l.id AS id,
  l.tenant_id,
  l.legal_company_id,
  e.entry_date AS posting_date,
  e.entry_id AS journal_entry_id,
  l.account_id,
  l.debit,
  l.credit
FROM public.journal_entry_lines l
JOIN public.journal_entries e ON l.journal_entry_id = e.entry_id
WHERE e.status IN ('Posted', 'Reversed');

-- Versioned View V2: Includes Phase 8 reversal & entry status metadata
CREATE OR REPLACE VIEW public.general_ledger_lines_v2
WITH (security_barrier = true, security_invoker = false) AS
SELECT
  l.id AS id,
  l.tenant_id,
  l.legal_company_id,
  e.entry_date AS posting_date,
  e.entry_id AS journal_entry_id,
  l.account_id,
  l.debit,
  l.credit,
  e.status AS entry_status,
  (e.reversal_of_entry_id IS NOT NULL) AS is_reversal,
  e.reversal_of_entry_id AS reversed_entry_id
FROM public.journal_entry_lines l
JOIN public.journal_entries e ON l.journal_entry_id = e.entry_id
WHERE e.status IN ('Posted', 'Reversed');

DO $$
BEGIN
  BEGIN
    EXECUTE 'ALTER VIEW public.general_ledger_lines OWNER TO accounting_gl_projection_owner';
    EXECUTE 'ALTER VIEW public.general_ledger_lines_v2 OWNER TO accounting_gl_projection_owner';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
END $$;

-- Role Grants & Revocations for General Ledger Views
GRANT SELECT ON public.general_ledger_lines TO authenticated, app_runtime_role;
GRANT SELECT ON public.general_ledger_lines_v2 TO authenticated, app_runtime_role;

REVOKE ALL ON public.general_ledger_lines FROM PUBLIC, anon, platform_support_role, service_role;
REVOKE ALL ON public.general_ledger_lines_v2 FROM PUBLIC, anon, platform_support_role, service_role;

-- ============================================================================
-- 6. DURABLE SECURITY EVENT OUTBOX TABLE & POLICIES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.security_event_outbox (
  id BIGSERIAL PRIMARY KEY,
  event_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  legal_company_id INTEGER NULL,
  event_type VARCHAR(100) NOT NULL,
  redacted_metadata JSONB NOT NULL,
  request_correlation_id UUID NULL,
  deduplication_key VARCHAR(128) NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED', 'DEAD_LETTER')),
  attempt_count INT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  locked_at TIMESTAMP WITH TIME ZONE NULL,
  locked_by VARCHAR(100) NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
  processed_at TIMESTAMP WITH TIME ZONE NULL,
  last_error TEXT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT
);

ALTER TABLE public.security_event_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_event_outbox FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS p_security_outbox_app_insert ON public.security_event_outbox;
CREATE POLICY p_security_outbox_app_insert ON public.security_event_outbox
  FOR INSERT TO app_runtime_role
  WITH CHECK (
    tenant_id = current_tenant_id()
    AND (legal_company_id IS NULL OR legal_company_id = current_company_id())
  );

REVOKE ALL ON public.security_event_outbox FROM PUBLIC, platform_support_role;
GRANT INSERT ON public.security_event_outbox TO app_runtime_role;

-- ============================================================================
-- 7. POSTED JOURNAL IMMUTABILITY TRIGGERS
-- ============================================================================
CREATE OR REPLACE FUNCTION prevent_posted_journal_mutation() RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'Posted' OR OLD.status = 'Reversed' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'POSTED_JOURNAL_IMMUTABLE: Posted journal entries cannot be deleted.' USING ERRCODE = '42501';
    ELSIF TG_OP = 'UPDATE' THEN
      -- Allow controlled transition Posted -> Reversed strictly via sp_reverse_journal_entry
      IF OLD.status = 'Posted' AND NEW.status = 'Reversed'
         AND NEW.entry_id = OLD.entry_id
         AND NEW.tenant_id = OLD.tenant_id
         AND NEW.legal_company_id = OLD.legal_company_id THEN
        RETURN NEW;
      ELSE
        RAISE EXCEPTION 'POSTED_JOURNAL_IMMUTABLE: Posted journal entries cannot be modified.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = pg_catalog, public;

DO $$ BEGIN EXECUTE 'ALTER FUNCTION prevent_posted_journal_mutation() OWNER TO accounting_journal_executor_owner'; EXCEPTION WHEN OTHERS THEN NULL; END $$;

DROP TRIGGER IF EXISTS trg_prevent_posted_journal_mutation ON journal_entries;
CREATE TRIGGER trg_prevent_posted_journal_mutation
  BEFORE UPDATE OR DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_posted_journal_mutation();

CREATE OR REPLACE FUNCTION prevent_posted_journal_line_mutation() RETURNS TRIGGER AS $$
DECLARE
  v_status VARCHAR(20);
BEGIN
  SELECT status INTO v_status FROM journal_entries WHERE entry_id = OLD.journal_entry_id;
  IF v_status = 'Posted' OR v_status = 'Reversed' THEN
    RAISE EXCEPTION 'POSTED_JOURNAL_LINE_IMMUTABLE: Lines belonging to posted or reversed journals cannot be modified or deleted.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = pg_catalog, public;

DO $$ BEGIN EXECUTE 'ALTER FUNCTION prevent_posted_journal_line_mutation() OWNER TO accounting_journal_executor_owner'; EXCEPTION WHEN OTHERS THEN NULL; END $$;

DROP TRIGGER IF EXISTS trg_prevent_posted_journal_line_mutation ON journal_entry_lines;
CREATE TRIGGER trg_prevent_posted_journal_line_mutation
  BEFORE UPDATE OR DELETE ON journal_entry_lines
  FOR EACH ROW EXECUTE FUNCTION prevent_posted_journal_line_mutation();

-- ============================================================================
-- 8. CANONICAL JOURNAL POSTING & STORNO REVERSAL STORED PROCEDURES
-- ============================================================================

CREATE OR REPLACE FUNCTION sp_post_journal_entry(
  p_tenant_id UUID,
  p_legal_company_id INT,
  p_fiscal_year_id INT,
  p_entry_date TIMESTAMP WITH TIME ZONE,
  p_ref_type VARCHAR,
  p_ref_no VARCHAR,
  p_description TEXT,
  p_currency_code VARCHAR,
  p_user_id INT,
  p_username VARCHAR,
  p_idempotency_key VARCHAR DEFAULT NULL,
  p_request_hash VARCHAR DEFAULT NULL,
  p_journal_type VARCHAR DEFAULT 'JV',
  p_lines JSONB DEFAULT '[]'::jsonb
) RETURNS JSONB AS $$
DECLARE
  v_ctx_tenant VARCHAR;
  v_ctx_company VARCHAR;
  v_base_currency VARCHAR;
  v_period_status VARCHAR;
  v_total_debit NUMERIC := 0;
  v_total_credit NUMERIC := 0;
  v_seq_val INT;
  v_year INT;
  v_journal_number VARCHAR(50);
  v_new_entry_id INT;
  v_posted_at TIMESTAMP WITH TIME ZONE;
  v_line JSONB;
  v_account_id INT;
  v_account_code VARCHAR;
  v_debit NUMERIC;
  v_credit NUMERIC;
  v_orig_debit NUMERIC;
  v_orig_credit NUMERIC;
  v_curr VARCHAR;
  v_rate NUMERIC;
  v_notes TEXT;
  v_cc_id INT;
  v_dept_id INT;
  v_branch_id INT;
  v_is_header BOOLEAN;
  v_is_system_reserved BOOLEAN;
  v_acc_status VARCHAR;
  v_nature VARCHAR;
  v_net_adj NUMERIC;
  v_existing_id INT;
  v_existing_hash TEXT;
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'MISSING_TENANT_CONTEXT: Tenant ID is required.' USING ERRCODE = '22000';
  END IF;
  IF p_legal_company_id IS NULL THEN
    RAISE EXCEPTION 'MISSING_COMPANY_CONTEXT: Legal company ID is required.' USING ERRCODE = '22000';
  END IF;

  -- 1. Trusted Context Validation
  v_ctx_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');
  v_ctx_company := NULLIF(current_setting('app.current_company_id', true), '');

  IF v_ctx_tenant IS NULL OR v_ctx_tenant::uuid <> p_tenant_id THEN
    RAISE EXCEPTION 'UNAUTHORIZED_TENANT_CONTEXT: Session tenant context does not match requested tenant.' USING ERRCODE = '42501';
  END IF;

  IF v_ctx_company IS NULL OR v_ctx_company::int <> p_legal_company_id THEN
    RAISE EXCEPTION 'UNAUTHORIZED_COMPANY_CONTEXT: Session company context does not match requested company.' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(current_setting('app.is_support_impersonating', true), 'false') = 'true' THEN
    RAISE EXCEPTION 'SUPPORT_WRITE_DENIED: Support impersonation cannot perform financial writes.' USING ERRCODE = '42501';
  END IF;

  IF NOT is_active_tenant_member(p_tenant_id) THEN
    RAISE EXCEPTION 'INACTIVE_TENANT_MEMBER: Active tenant membership required.' USING ERRCODE = '42501';
  END IF;

  -- 2. Check Idempotency Key Replay
  IF p_idempotency_key IS NOT NULL THEN
    SELECT entry_id, posted_at, COALESCE(source_request_hash, request_hash) INTO v_existing_id, v_posted_at, v_existing_hash
    FROM journal_entries
    WHERE tenant_id = p_tenant_id AND legal_company_id = p_legal_company_id AND idempotency_key = p_idempotency_key;

    IF FOUND THEN
      IF p_request_hash IS NOT NULL AND v_existing_hash IS NOT NULL AND p_request_hash <> v_existing_hash THEN
        RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: Key % reused with a different request payload.', p_idempotency_key USING ERRCODE = '42501';
      END IF;

      RETURN jsonb_build_object(
        'entryId', v_existing_id,
        'status', 'Posted',
        'postedAt', v_posted_at,
        'replayed', true
      );
    END IF;
  END IF;

  -- 3. Check Duplicate Source Document
  IF p_ref_type IS NOT NULL AND p_ref_no IS NOT NULL AND p_ref_no <> '' THEN
    SELECT entry_id INTO v_existing_id
    FROM journal_entries
    WHERE tenant_id = p_tenant_id AND legal_company_id = p_legal_company_id AND ref_type = p_ref_type AND ref_no = p_ref_no LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'DUPLICATE_SOURCE_DOCUMENT: Journal entry for % % already exists (Entry ID: %).', p_ref_type, p_ref_no, v_existing_id USING ERRCODE = '23505';
    END IF;
  END IF;

  -- 4. Validate Fiscal Period Status
  SELECT status INTO v_period_status FROM fiscal_periods
  WHERE tenant_id = p_tenant_id AND legal_company_id = p_legal_company_id
    AND p_entry_date::date BETWEEN start_date AND end_date LIMIT 1;

  IF v_period_status IS NULL THEN
    RAISE EXCEPTION 'CLOSED_PERIOD: Entry date does not fall within a configured fiscal period.' USING ERRCODE = '22000';
  ELSIF v_period_status = 'Closed' THEN
    RAISE EXCEPTION 'CLOSED_PERIOD: Posting is strictly forbidden in closed fiscal periods.' USING ERRCODE = '42501';
  END IF;

  -- 5. Validate Base Currency
  SELECT base_currency INTO v_base_currency FROM legal_companies WHERE tenant_id = p_tenant_id AND id = p_legal_company_id;
  IF v_base_currency IS NULL THEN
    RAISE EXCEPTION 'MISSING_COMPANY_BASE_CURRENCY: Base currency is not configured for company.' USING ERRCODE = '22000';
  END IF;

  -- 6. Validate Lines Count
  IF p_lines IS NULL OR jsonb_array_length(p_lines) < 2 THEN
    RAISE EXCEPTION 'INVALID_JOURNAL: Journal entry must contain at least 2 lines.' USING ERRCODE = '22000';
  END IF;

  -- 7. Validate Lines & Compute Totals
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    v_account_id := (v_line->>'accountId')::int;
    v_debit := COALESCE((v_line->>'debit')::numeric, 0);
    v_credit := COALESCE((v_line->>'credit')::numeric, 0);
    v_curr := COALESCE(v_line->>'currencyCode', p_currency_code, v_base_currency);
    v_rate := COALESCE((v_line->>'exchangeRate')::numeric, 1.0);

    IF (v_curr <> v_base_currency OR (p_currency_code IS NOT NULL AND p_currency_code <> v_base_currency)) AND v_rate <= 0 THEN
      RAISE EXCEPTION 'INVALID_EXCHANGE_RATE: Exchange rate for foreign currency must be positive.' USING ERRCODE = '22000';
    END IF;

    SELECT is_header, is_system_reserved, status INTO v_is_header, v_is_system_reserved, v_acc_status
    FROM accounts WHERE account_id = v_account_id AND tenant_id = p_tenant_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'ACCOUNT_NOT_FOUND: Account ID % does not exist in COA.', v_account_id USING ERRCODE = 'P0002';
    END IF;
    IF v_is_header THEN
      RAISE EXCEPTION 'INVALID_ACCOUNT_POSTING: Direct posting to header account (ID %) is forbidden.', v_account_id USING ERRCODE = '42501';
    END IF;
    IF v_acc_status = 'Inactive' THEN
      RAISE EXCEPTION 'ACCOUNT_INACTIVE: Account ID % is inactive.', v_account_id USING ERRCODE = '42501';
    END IF;
    IF v_is_system_reserved AND p_ref_type = 'Manual' THEN
      RAISE EXCEPTION 'SYSTEM_RESERVED_ACCOUNT: Manual journal posting to system-reserved account (ID %) is blocked.', v_account_id USING ERRCODE = '42501';
    END IF;

    IF (v_debit < 0 OR v_credit < 0) OR (v_debit = 0 AND v_credit = 0) OR (v_debit > 0 AND v_credit > 0) THEN
      RAISE EXCEPTION 'INVALID_LINE_SIDE: Each line must have exactly one positive side (debit OR credit > 0).' USING ERRCODE = '22000';
    END IF;

    v_total_debit := v_total_debit + v_debit;
    v_total_credit := v_total_credit + v_credit;
  END LOOP;

  -- 8. Exact Double-Entry Balance Check
  IF v_total_debit <> v_total_credit THEN
    RAISE EXCEPTION 'UNBALANCED_JOURNAL: Journal is unbalanced. Total Debit: %, Total Credit: %.', v_total_debit, v_total_credit USING ERRCODE = '22000';
  END IF;

  -- 9. Number Sequence Allocation with Lock
  v_year := EXTRACT(YEAR FROM p_entry_date);
  INSERT INTO journal_number_sequences (tenant_id, legal_company_id, fiscal_year_id, journal_type, current_val)
  VALUES (p_tenant_id, p_legal_company_id, p_fiscal_year_id, COALESCE(p_journal_type, 'JV'), 10001)
  ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, journal_type)
  DO UPDATE SET current_val = journal_number_sequences.current_val + 1
  RETURNING current_val INTO v_seq_val;

  v_journal_number := COALESCE(p_journal_type, 'JV') || '-' || v_year || '-' || v_seq_val;

  -- 10. Insert Header
  INSERT INTO journal_entries (
    tenant_id, legal_company_id, company_id, fiscal_year_id, entry_date, ref_type, ref_no,
    description, authorized_operator, status, posted_at, posted_by_user_id, posted_by_username,
    idempotency_key, request_hash, source_request_hash, journal_type, journal_number, journal_id
  ) VALUES (
    p_tenant_id, p_legal_company_id, p_legal_company_id, p_fiscal_year_id, p_entry_date, p_ref_type, p_ref_no,
    p_description, p_username, 'Posted', CURRENT_TIMESTAMP, p_user_id, p_username,
    p_idempotency_key, p_request_hash, p_request_hash, COALESCE(p_journal_type, 'JV'), v_journal_number, v_journal_number
  ) RETURNING entry_id, posted_at INTO v_new_entry_id, v_posted_at;

  -- 11. Insert Lines & Update Balance Cache
  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines) LOOP
    v_account_id := (v_line->>'accountId')::int;
    v_account_code := v_line->>'accountCode';
    v_debit := COALESCE((v_line->>'debit')::numeric, 0);
    v_credit := COALESCE((v_line->>'credit')::numeric, 0);
    v_orig_debit := COALESCE((v_line->>'originalDebit')::numeric, v_debit);
    v_orig_credit := COALESCE((v_line->>'originalCredit')::numeric, v_credit);
    v_curr := COALESCE(v_line->>'currencyCode', p_currency_code, v_base_currency);
    v_rate := COALESCE((v_line->>'exchangeRate')::numeric, 1.0);
    v_notes := v_line->>'notes';
    v_cc_id := (v_line->>'costCenterId')::int;
    v_dept_id := (v_line->>'departmentId')::int;
    v_branch_id := (v_line->>'branchId')::int;

    INSERT INTO journal_entry_lines (
      journal_entry_id, tenant_id, legal_company_id, account_id, account_code,
      debit, credit, notes, currency_code, exchange_rate, original_debit, original_credit,
      cost_center_id, department_id, branch_id, journal_id
    ) VALUES (
      v_new_entry_id, p_tenant_id, p_legal_company_id, v_account_id, v_account_code,
      v_debit, v_credit, v_notes, v_curr, v_rate, v_orig_debit, v_orig_credit,
      v_cc_id, v_dept_id, v_branch_id, v_journal_number
    );

    SELECT nature INTO v_nature FROM accounts WHERE account_id = v_account_id AND tenant_id = p_tenant_id;
    IF v_nature = 'Debit' THEN
      v_net_adj := v_debit - v_credit;
    ELSE
      v_net_adj := v_credit - v_debit;
    END IF;

    UPDATE accounts SET current_balance = current_balance + v_net_adj
    WHERE account_id = v_account_id AND tenant_id = p_tenant_id AND legal_company_id = p_legal_company_id;
  END LOOP;

  RETURN jsonb_build_object(
    'entryId', v_new_entry_id,
    'journalNumber', v_journal_number,
    'status', 'Posted',
    'postedAt', v_posted_at,
    'totalDebit', v_total_debit,
    'totalCredit', v_total_credit,
    'replayed', false
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

DO $$ BEGIN EXECUTE 'ALTER FUNCTION sp_post_journal_entry(UUID, INT, INT, TIMESTAMP WITH TIME ZONE, VARCHAR, VARCHAR, TEXT, VARCHAR, INT, VARCHAR, VARCHAR, VARCHAR, VARCHAR, JSONB) OWNER TO accounting_journal_executor_owner'; EXCEPTION WHEN OTHERS THEN NULL; END $$;

CREATE OR REPLACE FUNCTION sp_reverse_journal_entry(
  p_tenant_id UUID,
  p_legal_company_id INT,
  p_entry_id INT,
  p_user_id INT,
  p_username VARCHAR,
  p_reversal_date TIMESTAMP WITH TIME ZONE
) RETURNS INT AS $$
DECLARE
  v_ctx_tenant VARCHAR;
  v_ctx_company VARCHAR;
  v_orig journal_entries%ROWTYPE;
  v_new_entry_id INT;
  v_new_seq INT;
  v_new_number VARCHAR(50);
  v_year INT;
  v_fiscal_year_id INT;
  v_line RECORD;
  v_net_adj NUMERIC;
  v_nature VARCHAR(10);
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'MISSING_TENANT_CONTEXT: Tenant ID is required for journal reversal.' USING ERRCODE = '22000';
  END IF;

  IF p_legal_company_id IS NULL THEN
    RAISE EXCEPTION 'MISSING_COMPANY_CONTEXT: Legal company ID is required for journal reversal.' USING ERRCODE = '22000';
  END IF;

  -- 1. Trusted Context Validation
  v_ctx_tenant := NULLIF(current_setting('app.current_tenant_id', true), '');
  v_ctx_company := NULLIF(current_setting('app.current_company_id', true), '');

  IF v_ctx_tenant IS NULL OR v_ctx_tenant::uuid <> p_tenant_id THEN
    RAISE EXCEPTION 'UNAUTHORIZED_TENANT_CONTEXT: Session tenant context does not match requested tenant.' USING ERRCODE = '42501';
  END IF;

  IF v_ctx_company IS NULL OR v_ctx_company::int <> p_legal_company_id THEN
    RAISE EXCEPTION 'UNAUTHORIZED_COMPANY_CONTEXT: Session company context does not match requested company.' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(current_setting('app.is_support_impersonating', true), 'false') = 'true' THEN
    RAISE EXCEPTION 'SUPPORT_WRITE_DENIED: Support impersonation cannot perform financial writes.' USING ERRCODE = '42501';
  END IF;

  IF NOT is_active_tenant_member(p_tenant_id) THEN
    RAISE EXCEPTION 'INACTIVE_TENANT_MEMBER: Active tenant membership required.' USING ERRCODE = '42501';
  END IF;

  -- Lock original header for update
  SELECT * INTO v_orig FROM journal_entries
  WHERE entry_id = p_entry_id AND tenant_id = p_tenant_id AND legal_company_id = p_legal_company_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'JOURNAL_NOT_FOUND: Journal entry % not found.', p_entry_id USING ERRCODE = 'P0002';
  END IF;

  IF v_orig.status <> 'Posted' THEN
    RAISE EXCEPTION 'CANNOT_REVERSE: Only Posted journals can be reversed (Current status: %).', v_orig.status USING ERRCODE = '42501';
  END IF;

  -- Validate reversal date falls within an Open fiscal period
  SELECT fiscal_year_id INTO v_fiscal_year_id FROM fiscal_periods
  WHERE tenant_id = p_tenant_id AND legal_company_id = p_legal_company_id
    AND p_reversal_date::date BETWEEN start_date AND end_date AND status = 'Open' LIMIT 1;

  IF v_fiscal_year_id IS NULL THEN
    RAISE EXCEPTION 'CLOSED_FISCAL_PERIOD: Reversal date does not fall within an open fiscal period.' USING ERRCODE = '22000';
  END IF;

  -- Generate reversal journal sequence number
  v_year := EXTRACT(YEAR FROM p_reversal_date);
  INSERT INTO journal_number_sequences (tenant_id, legal_company_id, fiscal_year_id, journal_type, current_val)
  VALUES (p_tenant_id, p_legal_company_id, v_fiscal_year_id, 'JV', 10001)
  ON CONFLICT (tenant_id, legal_company_id, fiscal_year_id, journal_type)
  DO UPDATE SET current_val = journal_number_sequences.current_val + 1
  RETURNING current_val INTO v_new_seq;

  v_new_number := 'JV-' || v_year || '-' || v_new_seq;

  -- Insert offsetting reversal header
  INSERT INTO journal_entries (
    tenant_id, legal_company_id, company_id, fiscal_year_id, entry_date, ref_type, ref_no,
    description, authorized_operator, status, posted_at, posted_by_user_id, posted_by_username,
    reversal_of_entry_id, journal_type, journal_number, journal_id
  ) VALUES (
    p_tenant_id, p_legal_company_id, p_legal_company_id, v_fiscal_year_id, p_reversal_date, 'Reversal', v_orig.journal_number,
    'Storno Reversal of ' || v_orig.journal_number, p_username, 'Posted', CURRENT_TIMESTAMP, p_user_id, p_username,
    p_entry_id, 'JV', v_new_number, v_new_number
  ) RETURNING entry_id INTO v_new_entry_id;

  -- Insert offsetting reversal lines (inverted credit & debit)
  FOR v_line IN SELECT * FROM journal_entry_lines WHERE journal_entry_id = p_entry_id LOOP
    INSERT INTO journal_entry_lines (
      journal_entry_id, tenant_id, legal_company_id, account_id, account_code,
      debit, credit, notes, currency_code, exchange_rate, original_debit, original_credit,
      cost_center_id, department_id, branch_id, journal_id
    ) VALUES (
      v_new_entry_id, p_tenant_id, p_legal_company_id, v_line.account_id, v_line.account_code,
      v_line.credit, v_line.debit, 'Reversal line for ' || v_orig.journal_number, v_line.currency_code,
      v_line.exchange_rate, v_line.original_credit, v_line.original_debit,
      v_line.cost_center_id, v_line.department_id, v_line.branch_id, v_new_number
    );

    -- Update account balance cache atomically for reversal
    SELECT nature INTO v_nature FROM accounts WHERE account_id = v_line.account_id AND tenant_id = p_tenant_id;
    IF v_nature = 'Debit' THEN
      v_net_adj := v_line.credit - v_line.debit;
    ELSE
      v_net_adj := v_line.debit - v_line.credit;
    END IF;

    UPDATE accounts SET current_balance = current_balance + v_net_adj
    WHERE account_id = v_line.account_id AND tenant_id = p_tenant_id AND legal_company_id = p_legal_company_id;
  END LOOP;

  -- Transition original header status Posted -> Reversed
  UPDATE journal_entries SET status = 'Reversed' WHERE entry_id = p_entry_id;

  RETURN v_new_entry_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public;

DO $$ BEGIN EXECUTE 'ALTER FUNCTION sp_reverse_journal_entry(UUID, INT, INT, INT, VARCHAR, TIMESTAMP WITH TIME ZONE) OWNER TO accounting_journal_executor_owner'; EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Update masked_accounts view to include Phase 8 schema fields
CREATE OR REPLACE VIEW masked_accounts WITH (security_invoker = true) AS
SELECT
  account_code, company_id, name_ar, name_en, parent_code, parent_account_id, account_type, nature, currency,
  0::numeric AS opening_balance,
  0::numeric AS current_balance,
  status, is_header, is_contra, is_system_reserved, notes, created_at, updated_at, deleted_at, created_by, updated_by,
  tenant_id, legal_company_id, account_id
FROM accounts;

-- Make subscription_plans catalog readable across system services
DROP POLICY IF EXISTS subscription_plans_select ON subscription_plans;
CREATE POLICY subscription_plans_select ON subscription_plans FOR SELECT USING (true);

-- Revoke ALL raw table DML/SELECT from all untrusted roles AND app_runtime_role
REVOKE ALL ON public.journal_entries, public.journal_entry_lines FROM authenticated, anon, PUBLIC, platform_support_role, service_role, app_runtime_role;

-- Grant raw table access exclusively to executor owner and projection owner
GRANT SELECT, INSERT, UPDATE ON public.journal_entries, public.journal_entry_lines TO accounting_journal_executor_owner;
GRANT SELECT ON public.journal_entries, public.journal_entry_lines TO accounting_gl_projection_owner;

GRANT SELECT, INSERT, UPDATE ON public.journal_number_sequences, public.accounts TO accounting_journal_executor_owner;
GRANT SELECT ON public.fiscal_periods, public.legal_companies, public.tenants TO accounting_journal_executor_owner;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO accounting_journal_executor_owner;

-- Revoke function execution from untrusted roles & authenticated
REVOKE EXECUTE ON FUNCTION sp_post_journal_entry(UUID, INT, INT, TIMESTAMP WITH TIME ZONE, VARCHAR, VARCHAR, TEXT, VARCHAR, INT, VARCHAR, VARCHAR, VARCHAR, VARCHAR, JSONB) FROM PUBLIC, anon, platform_support_role, service_role, authenticated;
GRANT EXECUTE ON FUNCTION sp_post_journal_entry(UUID, INT, INT, TIMESTAMP WITH TIME ZONE, VARCHAR, VARCHAR, TEXT, VARCHAR, INT, VARCHAR, VARCHAR, VARCHAR, VARCHAR, JSONB) TO app_runtime_role;

REVOKE EXECUTE ON FUNCTION sp_reverse_journal_entry(UUID, INT, INT, INT, VARCHAR, TIMESTAMP WITH TIME ZONE) FROM PUBLIC, anon, platform_support_role, service_role, authenticated;
GRANT EXECUTE ON FUNCTION sp_reverse_journal_entry(UUID, INT, INT, INT, VARCHAR, TIMESTAMP WITH TIME ZONE) TO app_runtime_role;
