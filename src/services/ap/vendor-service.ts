// src/services/ap/vendor-service.ts
// Phase 12 Accounts Payable — Vendor / Supplier Service

import { getDb } from '../db';

export interface VendorInput {
  company_id?: number;
  code: string;
  name: string;
  phone?: string;
  address?: string;
  tax_number?: string;
  payment_terms?: string;
  opening_balance?: number;
  notes?: string;
  tenant_id?: string;
  legal_company_id?: number;
  created_by?: string;
}

export class VendorService {
  static async getVendors(params: {
    tenant_id: string;
    legal_company_id: number;
    search?: string;
    limit?: number;
    offset?: number;
  }) {
    const db = await getDb();
    let sql = `
      SELECT id, company_id, code, name, phone, address, tax_number, payment_terms,
             opening_balance, current_balance, notes, created_at, updated_at, tenant_id, legal_company_id
      FROM suppliers
      WHERE tenant_id = ? AND legal_company_id = ? AND deleted_at IS NULL
    `;
    const args: any[] = [params.tenant_id, params.legal_company_id];

    if (params.search) {
      sql += ` AND (LOWER(name) LIKE LOWER(?) OR LOWER(code) LIKE LOWER(?))`;
      const term = `%${params.search}%`;
      args.push(term, term);
    }

    sql += ` ORDER BY id DESC`;

    if (params.limit) {
      sql += ` LIMIT ? OFFSET ?`;
      args.push(params.limit, params.offset || 0);
    }

    return db.query(sql, args);
  }

  static async getVendorById(id: number, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const rows = await db.query(
      `SELECT id, company_id, code, name, phone, address, tax_number, payment_terms,
              opening_balance, current_balance, notes, created_at, updated_at, tenant_id, legal_company_id
       FROM suppliers
       WHERE id = ? AND tenant_id = ? AND legal_company_id = ? AND deleted_at IS NULL`,
      [id, tenant_id, legal_company_id]
    );
    return rows[0] || null;
  }

  static async createVendor(input: VendorInput) {
    const db = await getDb();
    const tenant_id = input.tenant_id || '00000000-0000-0000-0000-000000000001';
    const legal_company_id = input.legal_company_id || 1;
    const company_id = input.company_id || 1;

    const res = await db.query(
      `INSERT INTO suppliers (company_id, code, name, phone, address, tax_number, payment_terms, opening_balance, current_balance, notes, created_by, tenant_id, legal_company_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id, code, name`,
      [
        company_id,
        input.code,
        input.name,
        input.phone || null,
        input.address || null,
        input.tax_number || null,
        input.payment_terms || 'Net 30',
        input.opening_balance || 0,
        input.opening_balance || 0,
        input.notes || null,
        input.created_by || 'system',
        tenant_id,
        legal_company_id
      ]
    );
    return res[0];
  }

  static async updateVendor(id: number, input: Partial<VendorInput>, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const vendor = await this.getVendorById(id, tenant_id, legal_company_id);
    if (!vendor) throw new Error(`Vendor ${id} not found.`);

    await db.execute(
      `UPDATE suppliers
       SET name = COALESCE(?, name),
           phone = COALESCE(?, phone),
           address = COALESCE(?, address),
           tax_number = COALESCE(?, tax_number),
           payment_terms = COALESCE(?, payment_terms),
           notes = COALESCE(?, notes),
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [input.name || null, input.phone || null, input.address || null, input.tax_number || null, input.payment_terms || null, input.notes || null, id, tenant_id, legal_company_id]
    );

    return this.getVendorById(id, tenant_id, legal_company_id);
  }
}
