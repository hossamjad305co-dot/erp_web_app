// src/services/tenant-onboarding-service.ts
import { Pool } from 'pg';
import crypto from 'crypto';

export interface OnboardingState {
  id: string;
  tenantId: string;
  currentStep: string;
  stepData: Record<string, any>;
  completedSteps: string[];
  isCompleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantInvitation {
  id: string;
  tenantId: string;
  email: string;
  tokenHash: string;
  assignedRole: string;
  legalCompanyId?: number | null;
  branchId?: number | null;
  status: string;
  expiresAt: Date;
  createdByUserId?: number | null;
  acceptedAt?: Date | null;
  createdAt: Date;
}

export class TenantOnboardingService {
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

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  async startOnboarding(tenantId: string, initialData: Record<string, any> = {}): Promise<OnboardingState> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `INSERT INTO tenant_onboarding_states (tenant_id, current_step, step_data, completed_steps, is_completed)
         VALUES ($1, 'TENANT_IDENTITY', $2, '{}', false)
         ON CONFLICT (tenant_id) DO UPDATE
         SET step_data = EXCLUDED.step_data, updated_at = NOW()
         RETURNING id, tenant_id as "tenantId", current_step as "currentStep", step_data as "stepData", completed_steps as "completedSteps", is_completed as "isCompleted", created_at as "createdAt", updated_at as "updatedAt"`,
        [tenantId, JSON.stringify(initialData)]
      );
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async updateStep(tenantId: string, nextStep: string, stepDataDelta: Record<string, any>): Promise<OnboardingState> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const existingRes = await client.query(
        `SELECT current_step as "currentStep", step_data as "stepData", completed_steps as "completedSteps", is_completed as "isCompleted"
         FROM tenant_onboarding_states WHERE tenant_id = $1`,
        [tenantId]
      );
      if (existingRes.rows.length === 0) {
        throw new Error(`Onboarding state not found for tenant ${tenantId}`);
      }
      const existing = existingRes.rows[0];
      const mergedData = { ...existing.stepData, ...stepDataDelta };
      const completedSteps = Array.from(new Set([...existing.completedSteps, existing.currentStep]));

      const res = await client.query(
        `UPDATE tenant_onboarding_states
         SET current_step = $2, step_data = $3, completed_steps = $4, updated_at = NOW()
         WHERE tenant_id = $1
         RETURNING id, tenant_id as "tenantId", current_step as "currentStep", step_data as "stepData", completed_steps as "completedSteps", is_completed as "isCompleted", created_at as "createdAt", updated_at as "updatedAt"`,
        [tenantId, nextStep, JSON.stringify(mergedData), completedSteps]
      );
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async completeOnboarding(tenantId: string, userId?: number): Promise<OnboardingState> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const existingRes = await client.query(`SELECT completed_steps as "completedSteps", current_step as "currentStep" FROM tenant_onboarding_states WHERE tenant_id = $1`, [tenantId]);
      const completedSteps = existingRes.rows.length > 0 ? Array.from(new Set([...existingRes.rows[0].completedSteps, existingRes.rows[0].currentStep, 'COMPLETE'])) : ['COMPLETE'];

      const res = await client.query(
        `UPDATE tenant_onboarding_states
         SET current_step = 'COMPLETE', completed_steps = $2, is_completed = true, updated_at = NOW()
         WHERE tenant_id = $1
         RETURNING id, tenant_id as "tenantId", current_step as "currentStep", step_data as "stepData", completed_steps as "completedSteps", is_completed as "isCompleted", created_at as "createdAt", updated_at as "updatedAt"`,
        [tenantId, completedSteps]
      );

      await client.query(
        `INSERT INTO onboarding_audit_trail (tenant_id, step_name, action, performed_by_user_id, metadata)
         VALUES ($1, 'COMPLETE', 'ONBOARDING_FINISHED', $2, $3)`,
        [tenantId, userId || null, JSON.stringify({ completedAt: new Date().toISOString() })]
      );

      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async getOnboardingState(tenantId: string): Promise<OnboardingState | null> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `SELECT id, tenant_id as "tenantId", current_step as "currentStep", step_data as "stepData", completed_steps as "completedSteps", is_completed as "isCompleted", created_at as "createdAt", updated_at as "updatedAt"
         FROM tenant_onboarding_states WHERE tenant_id = $1`,
        [tenantId]
      );
      return res.rows[0] || null;
    } finally {
      client.release();
    }
  }

  async createInvitation(
    tenantId: string,
    email: string,
    assignedRole: string = 'Member',
    legalCompanyId?: number,
    branchId?: number,
    expiresInHours: number = 48,
    createdByUserId?: number
  ): Promise<{ invitation: TenantInvitation; rawToken: string }> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = this.hashToken(rawToken);
      const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000);

      const res = await client.query(
        `INSERT INTO tenant_invitations (tenant_id, email, token_hash, assigned_role, legal_company_id, branch_id, status, expires_at, created_by_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, 'Pending', $7, $8)
         RETURNING id, tenant_id as "tenantId", email, token_hash as "tokenHash", assigned_role as "assignedRole", legal_company_id as "legalCompanyId", branch_id as "branchId", status, expires_at as "expiresAt", created_by_user_id as "createdByUserId", accepted_at as "acceptedAt", created_at as "createdAt"`,
        [tenantId, email, tokenHash, assignedRole, legalCompanyId || null, branchId || null, expiresAt, createdByUserId || null]
      );

      return { invitation: res.rows[0], rawToken };
    } finally {
      client.release();
    }
  }

  async revokeInvitation(invitationId: string, tenantUserId?: number): Promise<TenantInvitation> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const res = await client.query(
        `UPDATE tenant_invitations
         SET status = 'Revoked'
         WHERE id = $1 AND status = 'Pending'
         RETURNING id, tenant_id as "tenantId", email, token_hash as "tokenHash", assigned_role as "assignedRole", legal_company_id as "legalCompanyId", branch_id as "branchId", status, expires_at as "expiresAt", created_by_user_id as "createdByUserId", accepted_at as "acceptedAt", created_at as "createdAt"`,
        [invitationId]
      );
      if (res.rows.length === 0) {
        throw new Error('INVITATION_NOT_FOUND_OR_NOT_PENDING');
      }
      return res.rows[0];
    } finally {
      client.release();
    }
  }

  async acceptInvitation(rawToken: string, userId: number): Promise<TenantInvitation> {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT set_config('app.bypass_rls', 'true', true);");
      const tokenHash = this.hashToken(rawToken);

      const invRes = await client.query(
        `SELECT id, tenant_id as "tenantId", email, assigned_role as "assignedRole", legal_company_id as "legalCompanyId", branch_id as "branchId", status, expires_at as "expiresAt"
         FROM tenant_invitations WHERE token_hash = $1`,
        [tokenHash]
      );

      if (invRes.rows.length === 0) {
        throw new Error('INVITATION_NOT_FOUND');
      }

      const inv = invRes.rows[0];
      if (inv.status !== 'Pending') {
        throw new Error('INVITATION_ALREADY_USED');
      }
      if (new Date() > new Date(inv.expiresAt)) {
        await client.query(`UPDATE tenant_invitations SET status = 'Expired' WHERE id = $1`, [inv.id]);
        throw new Error('INVITATION_EXPIRED');
      }

      // Mark invitation accepted
      const updatedRes = await client.query(
        `UPDATE tenant_invitations
         SET status = 'Accepted', accepted_at = NOW()
         WHERE id = $1
         RETURNING id, tenant_id as "tenantId", email, token_hash as "tokenHash", assigned_role as "assignedRole", legal_company_id as "legalCompanyId", branch_id as "branchId", status, expires_at as "expiresAt", created_by_user_id as "createdByUserId", accepted_at as "acceptedAt", created_at as "createdAt"`,
        [inv.id]
      );

      // Create tenant membership for user
      await client.query(
        `INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
         VALUES ($1, $2, $3, 'Active')
         ON CONFLICT (tenant_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'Active'`,
        [inv.tenantId, userId, inv.assignedRole]
      );

      return updatedRes.rows[0];
    } finally {
      client.release();
    }
  }
}
