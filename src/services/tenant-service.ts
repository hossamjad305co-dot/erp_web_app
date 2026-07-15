// src/services/tenant-service.ts
import { getRequestDb } from './db';

export interface Tenant {
  id: string;
  code: string;
  name: string;
  status: string;
}

export async function getTenantById(id: string): Promise<Tenant | null> {
  const db = getRequestDb();
  const rows = await db.query<Tenant>('SELECT id, code, name, status FROM tenants WHERE id = ?', [id]);
  return rows[0] || null;
}

export async function createTenant(code: string, name: string): Promise<string> {
  const db = getRequestDb();
  const res = await db.execute(
    'INSERT INTO tenants (code, name_ar, name_en, name, status) VALUES (?, ?, ?, ?, ?)',
    [code, name, name, name, 'Active']
  );
  return res.lastID as string;
}
