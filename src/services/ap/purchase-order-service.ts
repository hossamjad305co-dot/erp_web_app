// src/services/ap/purchase-order-service.ts
// Phase 12 Accounts Payable — Purchase Order Lifecycle Service

import { getDb } from '../db';

export interface POItemInput {
  product_id: number;
  quantity: number;
  unit_price: number;
  unit_used?: string;
  tax?: number;
  warehouse_id?: number;
}

export interface PurchaseOrderInput {
  po_no: string;
  supplier_id: number;
  order_date?: string;
  expected_delivery_date?: string;
  currency?: string;
  exchange_rate?: number;
  payment_terms?: string;
  notes?: string;
  items: POItemInput[];
  tenant_id?: string;
  legal_company_id?: number;
  branch_id?: number;
  fiscal_year_id?: number;
  created_by?: string;
}

export class PurchaseOrderService {
  static async createPO(input: PurchaseOrderInput) {
    const db = await getDb();
    const tenant_id = input.tenant_id || '00000000-0000-0000-0000-000000000001';
    const legal_company_id = input.legal_company_id || 1;
    const branch_id = input.branch_id || 1;
    const fiscal_year_id = input.fiscal_year_id || 1;

    let subtotal = 0;
    let totalTax = 0;

    for (const item of input.items) {
      const lineSubtotal = Number(item.quantity) * Number(item.unit_price);
      const lineTax = item.tax || 0;
      subtotal += lineSubtotal;
      totalTax += lineTax;
    }

    const grandTotal = subtotal + totalTax;

    const poRes = await db.query(
      `INSERT INTO purchase_orders (po_no, supplier_id, order_date, expected_delivery_date, status, currency, exchange_rate, subtotal, tax, grand_total, payment_terms, notes, created_by, tenant_id, legal_company_id, branch_id, fiscal_year_id)
       VALUES (?, ?, ?, ?, 'Draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id, po_no, status, grand_total`,
      [
        input.po_no,
        input.supplier_id,
        input.order_date || new Date().toISOString(),
        input.expected_delivery_date || null,
        input.currency || 'SAR',
        input.exchange_rate || 1.0,
        subtotal,
        totalTax,
        grandTotal,
        input.payment_terms || 'Net 30',
        input.notes || null,
        input.created_by || 'system',
        tenant_id,
        legal_company_id,
        branch_id,
        fiscal_year_id
      ]
    );

    const po = poRes[0] as any;

    for (const item of input.items) {
      const lineSubtotal = Number(item.quantity) * Number(item.unit_price);
      await db.execute(
        `INSERT INTO purchase_order_items (po_id, po_no, product_id, quantity, received_quantity, billed_quantity, unit_price, unit_used, subtotal, tax, warehouse_id, created_by, tenant_id, legal_company_id)
         VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          po.id,
          po.po_no,
          item.product_id,
          item.quantity,
          item.unit_price,
          item.unit_used || 'PCS',
          lineSubtotal,
          item.tax || 0,
          item.warehouse_id || 1,
          input.created_by || 'system',
          tenant_id,
          legal_company_id
        ]
      );
    }

    return this.getPOById(po.id, tenant_id, legal_company_id);
  }

  static async getPOById(id: number, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const pos = await db.query(
      `SELECT po.*, s.name as supplier_name, s.code as supplier_code
       FROM purchase_orders po
       JOIN suppliers s ON po.supplier_id = s.id
       WHERE po.id = ? AND po.tenant_id = ? AND po.legal_company_id = ? AND po.deleted_at IS NULL`,
      [id, tenant_id, legal_company_id]
    );
    if (!pos.length) return null;

    const po = pos[0] as any;
    const items = await db.query(
      `SELECT poi.*, COALESCE(p.name_ar, p.name_en, p.code) as product_name, p.code as product_code
       FROM purchase_order_items poi
       JOIN products p ON poi.product_id = p.id
       WHERE poi.po_id = ? AND poi.tenant_id = ? AND poi.deleted_at IS NULL`,
      [id, tenant_id]
    );

    return { ...(po as object), items };
  }

  static async updatePOStatus(id: number, status: 'Draft' | 'Approved' | 'Sent' | 'Received' | 'Billed' | 'Closed' | 'Cancelled', tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    await db.execute(
      `UPDATE purchase_orders
       SET status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [status, id, tenant_id, legal_company_id]
    );
    return this.getPOById(id, tenant_id, legal_company_id);
  }
}
