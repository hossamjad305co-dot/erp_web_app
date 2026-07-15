// src/services/tenant-role-service.ts
import { getRequestDb } from './db';

export interface TenantRole {
  id: string;
  tenantId: string;
  roleName: string;
  description?: string;
  isSystem: boolean;
}

export async function getRoleById(id: string): Promise<TenantRole | null> {
  const db = getRequestDb();
  const rows = await db.query<any>(
    'SELECT id, tenant_id as "tenantId", role_name as "roleName", description, is_system as "isSystem" FROM tenant_roles WHERE id = ?',
    [id]
  );
  return rows[0] || null;
}
