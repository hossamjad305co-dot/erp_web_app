// src/services/subscription-plan-service.ts
import { Pool, PoolClient } from 'pg';

export interface PlanInitConfig {
  code: string;
  nameAr: string;
  nameEn: string;
  isEditable: boolean;
}

export class SubscriptionPlanService {
  public static INITIAL_PLANS: PlanInitConfig[] = [
    { code: 'TRIAL', nameAr: 'فترة تجريبية', nameEn: 'Trial Plan', isEditable: false },
    { code: 'BASIC', nameAr: 'الباقة الأساسية', nameEn: 'Basic Plan', isEditable: true },
    { code: 'PROFESSIONAL', nameAr: 'الباقة الاحترافية', nameEn: 'Professional Plan', isEditable: true },
    { code: 'BUSINESS', nameAr: 'باقة الأعمال', nameEn: 'Business Plan', isEditable: true },
    { code: 'ENTERPRISE', nameAr: 'باقة المؤسسات', nameEn: 'Enterprise Plan', isEditable: true },
    { code: 'ACCOUNTING_OFFICE', nameAr: 'باقة المكتب المحاسبي', nameEn: 'Accounting Office Plan', isEditable: true }
  ];

  public async seedDefaultPlans(pool: Pool): Promise<void> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      for (const p of SubscriptionPlanService.INITIAL_PLANS) {
        const planRes = await client.query('SELECT id FROM subscription_plans WHERE code = $1', [p.code]);
        let planId: string;

        if (planRes.rows.length === 0) {
          const insRes = await client.query(`
            INSERT INTO subscription_plans (code, name_ar, name_en, description, is_editable, status)
            VALUES ($1, $2, $3, $4, $5, 'Active') RETURNING id;
          `, [p.code, p.nameAr, p.nameEn, `Default ${p.nameEn}`, p.isEditable]);
          planId = insRes.rows[0].id;
        } else {
          planId = planRes.rows[0].id;
        }

        const verRes = await client.query('SELECT id FROM subscription_plan_versions WHERE plan_id = $1 AND version_number = 1', [planId]);
        let versionId: string;

        if (verRes.rows.length === 0) {
          const insVer = await client.query(`
            INSERT INTO subscription_plan_versions (plan_id, version_number, billing_interval, trial_period_days, grace_period_days)
            VALUES ($1, 1, 'Monthly', 14, 7) RETURNING id;
          `, [planId]);
          versionId = insVer.rows[0].id;

          await this.seedPlanEntitlementsAndQuotas(client, versionId, p.code);
        }
      }

      await client.query('COMMIT;');
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  private async seedPlanEntitlementsAndQuotas(client: PoolClient, versionId: string, planCode: string): Promise<void> {
    const modules = ['users', 'legal_companies', 'accounting_clients', 'branches', 'warehouses', 'storage', 'reports', 'payroll', 'accounting_office'];

    for (const mod of modules) {
      let isEntitled = true;
      if (planCode === 'BASIC' && ['payroll', 'accounting_office'].includes(mod)) isEntitled = false;
      if (planCode === 'TRIAL' && mod === 'accounting_office') isEntitled = false;

      await client.query(`
        INSERT INTO plan_entitlements (plan_version_id, module_code, is_entitled)
        VALUES ($1, $2, $3) ON CONFLICT (plan_version_id, module_code) DO NOTHING;
      `, [versionId, mod, isEntitled]);
    }

    const quotaLimits: Record<string, Record<string, number>> = {
      TRIAL: { active_users: 3, legal_companies: 1, accounting_clients: 5, branches: 1, warehouses: 1, storage_bytes: 1073741824, max_file_size: 5242880 },
      BASIC: { active_users: 5, legal_companies: 1, accounting_clients: 10, branches: 2, warehouses: 2, storage_bytes: 5368709120, max_file_size: 10485760 },
      PROFESSIONAL: { active_users: 15, legal_companies: 3, accounting_clients: 50, branches: 5, warehouses: 5, storage_bytes: 21474836480, max_file_size: 26214400 },
      BUSINESS: { active_users: 50, legal_companies: 10, accounting_clients: 200, branches: 20, warehouses: 20, storage_bytes: 107374182400, max_file_size: 52428800 },
      ENTERPRISE: { active_users: 9999, legal_companies: 999, accounting_clients: 9999, branches: 999, warehouses: 999, storage_bytes: 1099511627776, max_file_size: 104857600 },
      ACCOUNTING_OFFICE: { active_users: 25, legal_companies: 5, accounting_clients: 500, branches: 10, warehouses: 10, storage_bytes: 53687091200, max_file_size: 26214400 }
    };

    const limits = quotaLimits[planCode] || quotaLimits['BASIC'];
    for (const [code, limit] of Object.entries(limits)) {
      const unit = code === 'storage_bytes' || code === 'max_file_size' ? 'BYTES' : 'COUNT';
      await client.query(`
        INSERT INTO quota_definitions (plan_version_id, quota_code, unit, hard_limit, is_enabled)
        VALUES ($1, $2, $3, $4, true) ON CONFLICT (plan_version_id, quota_code) DO NOTHING;
      `, [versionId, code, unit, limit]);
    }
  }

  public async getPlanByCode(pool: Pool, planCode: string): Promise<any> {
    const res = await pool.query(`
      SELECT p.*, v.id as active_version_id, v.version_number, v.billing_interval, v.trial_period_days, v.grace_period_days
      FROM subscription_plans p
      JOIN subscription_plan_versions v ON p.id = v.plan_id
      WHERE p.code = $1 ORDER BY v.version_number DESC LIMIT 1;
    `, [planCode]);
    if (!res.rows[0]) return null;
    return {
      ...res.rows[0],
      activeVersion: {
        id: res.rows[0].active_version_id,
        version_number: res.rows[0].version_number,
        billing_interval: res.rows[0].billing_interval,
        trial_period_days: res.rows[0].trial_period_days,
        grace_period_days: res.rows[0].grace_period_days
      }
    };
  }

  public async getAllPlans(pool: Pool): Promise<any[]> {
    const res = await pool.query('SELECT * FROM subscription_plans ORDER BY created_at ASC');
    return res.rows;
  }
}
