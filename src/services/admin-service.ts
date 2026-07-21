import { getDb } from './db';
import crypto from 'crypto';

export class AdminService {
  static async listTenants() {
    const db = await getDb();
    // Bulk listing avoids returning unnecessary PII (e.g. contact email/phone, tax numbers)
    return db.query(`SELECT id, code, name, name_ar, name_en, status, created_at FROM tenants ORDER BY created_at DESC`);
  }

  static async suspendTenant(tenantId: string, reason: string) {
    if (!reason) {
      throw new Error('Suspension requires a documented reason.');
    }
    const db = await getDb();
    await db.execute(`UPDATE tenants SET status = 'Suspended', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [tenantId]);

    // Direct SQL insert for audit trail event
    await db.execute(
      `INSERT INTO audit_events (
         tenant_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id
       ) VALUES (?, 'Operator', 'platform_operator', 'Suspend Tenant', 'Tenant', ?, 'Success', ?)`,
      [tenantId, tenantId, crypto.randomUUID()]
    );
  }

  static async reactivateTenant(tenantId: string, reason: string) {
    if (!reason) {
      throw new Error('Reactivation requires a documented reason.');
    }
    const db = await getDb();
    await db.execute(`UPDATE tenants SET status = 'Active', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [tenantId]);

    // Direct SQL insert for audit trail event
    await db.execute(
      `INSERT INTO audit_events (
         tenant_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id
       ) VALUES (?, 'Operator', 'platform_operator', 'Reactivate Tenant', 'Tenant', ?, 'Success', ?)`,
      [tenantId, tenantId, crypto.randomUUID()]
    );
  }

  static async changeTenantPlan(tenantId: string, planCode: string, reason: string) {
    if (!reason) {
      throw new Error('Plan change requires a documented reason.');
    }
    const { SubscriptionService } = require('./subscription-service');
    await SubscriptionService.initializeTenantSubscription(tenantId, planCode);

    const db = await getDb();
    // Direct SQL insert for audit trail event
    await db.execute(
      `INSERT INTO audit_events (
         tenant_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id
       ) VALUES (?, 'Operator', 'platform_operator', 'Change Tenant Plan', 'Subscription', ?, 'Success', ?)`,
      [tenantId, tenantId, crypto.randomUUID()]
    );
  }
}
