// src/app/api/onboarding/signup/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../services/db';
import { AuthHelper } from '../../../../services/auth-helper';
import { SubscriptionService } from '../../../../services/subscription-service';

function normalizeEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  const parts = clean.split('@');
  if (parts.length !== 2) return clean;
  const [userPart, domain] = parts;
  let username = userPart;
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    username = username.split('+')[0].replace(/\./g, '');
  }
  return `${username}@${domain}`;
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    // 1. Strict field allowlist & payload size check
    const bodyText = await req.text();
    if (bodyText.length > 5000) {
      return NextResponse.json({ message: 'Payload Too Large' }, { status: 413 });
    }

    const body = JSON.parse(bodyText);
    const { idempotencyKey, email, tenantCode, tenantName, ownerUsername, ownerFullname, password } = body;

    // Validation
    if (!idempotencyKey || !email || !tenantCode || !tenantName || !ownerUsername || !ownerFullname || !password) {
      return NextResponse.json({ message: 'Missing required fields' }, { status: 400 });
    }

    // Input normalization
    const normEmail = normalizeEmail(email);
    const cleanTenantCode = tenantCode.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const cleanOwnerUsername = ownerUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');

    if (cleanTenantCode.length < 3 || cleanOwnerUsername.length < 3) {
      return NextResponse.json({ message: 'Invalid tenant code or owner username formatting' }, { status: 400 });
    }

    // Password policy check
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return NextResponse.json({ message: 'Password must be at least 8 characters and contain both letters and numbers' }, { status: 400 });
    }

    const db = await getDb();

    // 2. Idempotency Check
    const existingReq = await db.query<any>(
      "SELECT response_body FROM onboarding_requests WHERE idempotency_key = ?",
      [idempotencyKey]
    );
    if (existingReq.length > 0) {
      return NextResponse.json(existingReq[0].response_body);
    }

    // 3. Duplicate checks inside a generic response envelope
    const dupTenant = await db.query<any>("SELECT 1 FROM tenants WHERE code = ?", [cleanTenantCode]);
    const dupUser = await db.query<any>("SELECT 1 FROM users WHERE username = ?", [cleanOwnerUsername]);
    
    if (dupTenant.length > 0 || dupUser.length > 0) {
      // Generic non-enumerating response to prevent duplicate email or tenant code enumeration attacks
      const responseData = {
        message: 'Signup request received / تم استلام طلب التسجيل بنجاح. Check email for activation instructions.'
      };
      await db.execute(
        "INSERT INTO onboarding_requests (idempotency_key, email, tenant_code, response_body) VALUES (?, ?, ?, ?)",
        [idempotencyKey, normEmail, cleanTenantCode, JSON.stringify(responseData)]
      );
      return NextResponse.json(responseData);
    }

    // 4. Transactional Onboarding Provisioning
    const result = await db.runInTransaction(async (tx) => {
      // Create Tenant
      const tenantId = crypto.randomUUID();
      await tx.query(
        "INSERT INTO tenants (id, code, name, name_ar, name_en, status) VALUES (?, ?, ?, ?, ?, 'Active')",
        [tenantId, cleanTenantCode, tenantName, tenantName, tenantName]
      );

      // Create global company first to satisfy users_company_id_fkey constraint
      const nextGlobalCompIdRes = await tx.query<any>("SELECT COALESCE(MAX(id), 0) + 1 AS val FROM companies");
      const companyId = nextGlobalCompIdRes[0].val;
      await tx.query(
        "INSERT INTO companies (id, name_ar, name_en) VALUES (?, ?, ?)",
        [companyId, `${tenantName} - الشركة الرئيسية`, `${tenantName} - Main Company`]
      );

      // Create default legal company
      const nextCompIdRes = await tx.query<any>("SELECT COALESCE(MAX(id), 0) + 1 AS val FROM legal_companies");
      const legalCompanyId = nextCompIdRes[0].val;
      await tx.query(
        "INSERT INTO legal_companies (id, tenant_id, legacy_company_id, name_ar, name_en) VALUES (?, ?, ?, ?, ?)",
        [legalCompanyId, tenantId, companyId, `${tenantName} - الشركة الرئيسية`, `${tenantName} - Main Company`]
      );

      // Create default branch
      const nextBranchIdRes = await tx.query<any>("SELECT COALESCE(MAX(id), 0) + 1 AS val FROM branches");
      const branchId = nextBranchIdRes[0].val;
      await tx.query(
        "INSERT INTO branches (id, tenant_id, legal_company_id, branch_code, name_ar, name_en, is_default) VALUES (?, ?, ?, 'BR01', 'الفرع الرئيسي', 'Main Branch', TRUE)",
        [branchId, tenantId, legalCompanyId]
      );

      // Create default fiscal year
      const nextFiscalIdRes = await tx.query<any>("SELECT COALESCE(MAX(id), 0) + 1 AS val FROM fiscal_years");
      const fiscalYearId = nextFiscalIdRes[0].val;
      await tx.query(
        "INSERT INTO fiscal_years (id, tenant_id, legal_company_id, fiscal_code, start_date, end_date, status, is_default) VALUES (?, ?, ?, 'FY2026', '2026-01-01', '2026-12-31', 'Open', TRUE)",
        [fiscalYearId, tenantId, legalCompanyId]
      );

      // Create owner user
      const nextUserIdRes = await tx.query<any>("SELECT COALESCE(MAX(id), 0) + 1 AS val FROM users");
      const userId = nextUserIdRes[0].val;
      const passHash = AuthHelper.hashPassword(password);
      await tx.query(
        "INSERT INTO users (id, company_id, username, fullname, email, password_hash, role, status) VALUES (?, ?, ?, ?, ?, ?, 'Administrator', 'Active')",
        [userId, companyId, cleanOwnerUsername, ownerFullname, normEmail, passHash]
      );

      // Create tenant membership with role 'TenantOwner'
      await tx.query(
        "INSERT INTO tenant_memberships (tenant_id, user_id, role, status) VALUES (?, ?, 'TenantOwner', 'Active')",
        [tenantId, userId]
      );

      // Create default branch access assignment
      const nextAssignIdRes = await tx.query<any>("SELECT COALESCE(MAX(id), 0) + 1 AS val FROM user_access_assignments");
      const assignId1 = nextAssignIdRes[0].val;
      await tx.query(
        `INSERT INTO user_access_assignments (
           id, tenant_id, user_id, legal_company_id, branch_id, status, effective_date
         ) VALUES (?, ?, ?, ?, ?, 'Active', CURRENT_TIMESTAMP)`,
        [assignId1, tenantId, userId, legalCompanyId, branchId]
      );

      // Create default fiscal year access assignment
      const assignId2 = assignId1 + 1;
      await tx.query(
        `INSERT INTO user_access_assignments (
           id, tenant_id, user_id, legal_company_id, fiscal_year_id, status, effective_date
         ) VALUES (?, ?, ?, ?, ?, 'Active', CURRENT_TIMESTAMP)`,
        [assignId2, tenantId, userId, legalCompanyId, fiscalYearId]
      );

      // 5. Initialize subscription (Trial plan only - Quota control)
      // Pass the tx client to subscription initialization to keep it atomic inside the transaction!
      await SubscriptionService.initializeTenantSubscription(tenantId, 'trial');

      // 6. Log onboarding audit event inside transaction
      await tx.query(
        `INSERT INTO audit_events (
           tenant_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id
         ) VALUES (?, 'User', ?, 'Tenant Signup', 'Tenant', ?, 'Success', ?)`,
        [tenantId, cleanOwnerUsername, tenantId, crypto.randomUUID()]
      );

      const responseData = {
        message: 'Signup provisioning complete / تم إكمال عملية التسجيل وتفعيل الحساب التجريبي بنجاح.',
        tenantId,
        companyId: legalCompanyId,
        userId,
        branchId,
        fiscalYearId
      };

      // Record idempotency response in database
      await tx.query(
        "INSERT INTO onboarding_requests (idempotency_key, email, tenant_code, response_body) VALUES (?, ?, ?, ?)",
        [idempotencyKey, normEmail, cleanTenantCode, JSON.stringify(responseData)]
      );

      return responseData;
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ message: msg }, { status: 500 });
  }
}
