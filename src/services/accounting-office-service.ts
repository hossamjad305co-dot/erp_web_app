// src/services/accounting-office-service.ts
import { Pool } from 'pg';
import crypto from 'crypto';

export interface AccountingOffice {
  id: string;
  officeTenantId: string;
  firmNameAr: string;
  firmNameEn: string;
  licenseNumber?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AccountingOfficeClient {
  id: string;
  officeId: string;
  clientTenantId: string;
  approvalToken: string;
  status: string;
  permissions: string[];
  grantedAt: Date;
  expiresAt?: Date | null;
}

export class AccountingOfficeService {
  private pool: Pool;

  constructor(pool?: Pool) {
    if (pool) {
      this.pool = pool;
    } else {
      const connStr = process.env.DATABASE_URL;
      if (!connStr) throw new Error('DATABASE_URL is not set');
      this.pool = new Pool({ connectionString: connStr, ssl: { rejectUnauthorized: false } });
    }
  }

  async registerOffice(
    officeTenantId: string,
    firmNameAr: string,
    firmNameEn: string,
    licenseNumber?: string
  ): Promise<AccountingOffice> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `INSERT INTO accounting_offices (office_tenant_id, firm_name_ar, firm_name_en, license_number)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (office_tenant_id) DO UPDATE
         SET firm_name_ar = EXCLUDED.firm_name_ar, firm_name_en = EXCLUDED.firm_name_en, license_number = EXCLUDED.license_number, updated_at = NOW()
         RETURNING id, office_tenant_id as "officeTenantId", firm_name_ar as "firmNameAr", firm_name_en as "firmNameEn", license_number as "licenseNumber", created_at as "createdAt", updated_at as "updatedAt"`,
        [officeTenantId, firmNameAr, firmNameEn, licenseNumber || null]
      );
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async getOfficeByTenantId(officeTenantId: string): Promise<AccountingOffice | null> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `SELECT id, office_tenant_id as "officeTenantId", firm_name_ar as "firmNameAr", firm_name_en as "firmNameEn", license_number as "licenseNumber", created_at as "createdAt", updated_at as "updatedAt"
         FROM accounting_offices WHERE office_tenant_id = $1`,
        [officeTenantId]
      );
      return res.rows[0] || null;
    } finally {
      client.release();
    }
  }

  async inviteClientTenant(
    officeId: string,
    clientTenantId: string,
    permissions: string[] = ['read', 'write']
  ): Promise<{ link: AccountingOfficeClient; approvalToken: string }> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const approvalToken = crypto.randomBytes(32).toString('hex');

      const res = await client.query(
        `INSERT INTO accounting_office_clients (office_id, client_tenant_id, approval_token, status, permissions)
         VALUES ($1, $2, $3, 'Pending', $4)
         ON CONFLICT (office_id, client_tenant_id) DO UPDATE
         SET approval_token = EXCLUDED.approval_token, status = 'Pending', permissions = EXCLUDED.permissions, granted_at = NOW()
         RETURNING id, office_id as "officeId", client_tenant_id as "clientTenantId", approval_token as "approvalToken", status, permissions, granted_at as "grantedAt", expires_at as "expiresAt"`,
        [officeId, clientTenantId, approvalToken, JSON.stringify(permissions)]
      );

      return { link: res.rows[0], approvalToken };
    } finally {
      client.release();
    }
  }

  async approveClientTenantLink(approvalToken: string): Promise<AccountingOfficeClient> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `UPDATE accounting_office_clients
         SET status = 'Active', granted_at = NOW()
         WHERE approval_token = $1 AND status = 'Pending'
         RETURNING id, office_id as "officeId", client_tenant_id as "clientTenantId", approval_token as "approvalToken", status, permissions, granted_at as "grantedAt", expires_at as "expiresAt"`,
        [approvalToken]
      );
      if (res.rows.length === 0) {
        throw new Error('OFFICE_CLIENT_LINK_INVALID_OR_NOT_PENDING');
      }
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async getClientTenantsForOffice(officeId: string): Promise<AccountingOfficeClient[]> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `SELECT id, office_id as "officeId", client_tenant_id as "clientTenantId", approval_token as "approvalToken", status, permissions, granted_at as "grantedAt", expires_at as "expiresAt"
         FROM accounting_office_clients WHERE office_id = $1 AND status = 'Active'`,
        [officeId]
      );
      return res.rows;
    } finally {
      client.release();
    }
  }
}
