// src/services/membership-service.ts
import { getRequestDb } from './db';

export interface TenantMembership {
  id: string;
  userId: number;
  tenantId: string;
  role: string;
  status: string;
  version: number;
}

export async function getMembership(userId: number, tenantId: string): Promise<TenantMembership | null> {
  const db = getRequestDb();
  const rows = await db.query<any>(
    'SELECT id, user_id as "userId", tenant_id as "tenantId", role, status, version FROM tenant_memberships WHERE user_id = ? AND tenant_id = ?',
    [userId, tenantId]
  );
  return rows[0] || null;
}

export async function incrementMembershipVersion(userId: number, tenantId: string): Promise<void> {
  const db = getRequestDb();
  await db.execute(
    'UPDATE tenant_memberships SET version = version + 1 WHERE user_id = ? AND tenant_id = ?',
    [userId, tenantId]
  );
}
