// src/services/ap/purchase-order-service.ts
// Phase 12 Accounts Payable — Purchase Order & Receipt Service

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

  static async recordReceipt(input: {
    po_id: number;
    receipt_type?: 'Goods' | 'Service';
    warehouse_id?: number;
    created_by: string;
    items: { po_item_id: number; accepted_quantity: number; rejected_quantity?: number }[];
    tenant_id: string;
    legal_company_id: number;
  }) {
    const db = await getDb();
    const po = await this.getPOById(input.po_id, input.tenant_id, input.legal_company_id);
    if (!po) throw new Error(`PO ${input.po_id} not found.`);
    if (po.status === 'Cancelled' || po.status === 'Closed') {
      throw new Error(`RECEIPT_DENIED: Cannot record receipt for ${po.status} PO.`);
    }

    const prcCountRes = await db.query(
      `SELECT COUNT(*) as count FROM purchase_receipts WHERE tenant_id = ? AND legal_company_id = ?`,
      [input.tenant_id, input.legal_company_id]
    );
    const prcCount = Number((prcCountRes[0] as any).count) + 1;
    const receiptNo = `RC-${new Date().getFullYear()}-${String(prcCount).padStart(4, '0')}`;

    const receiptRes = await db.query(
      `INSERT INTO purchase_receipts (receipt_no, company_id, legal_company_id, tenant_id, branch_id, fiscal_year_id, po_id, po_no, supplier_id, warehouse_id, receipt_type, created_by)
       VALUES (?, 1, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
       RETURNING id, receipt_no, receipt_type`,
      [
        receiptNo,
        input.legal_company_id,
        input.tenant_id,
        po.branch_id || 1,
        po.id,
        po.po_no,
        po.supplier_id,
        input.warehouse_id || 1,
        input.receipt_type || 'Goods',
        input.created_by
      ]
    );

    const receipt = receiptRes[0] as any;

    for (const item of input.items) {
      const poItems = (po.items as any[]).filter(i => i.id === item.po_item_id);
      if (!poItems.length) throw new Error(`PO item ${item.po_item_id} not found in PO ${po.id}.`);
      const poItem = poItems[0];

      const remainingAllowed = Number(poItem.quantity) - Number(poItem.received_quantity);
      if (item.accepted_quantity > remainingAllowed) {
        throw new Error(`OVER_RECEIPT_BLOCKED: Accepted quantity (${item.accepted_quantity}) exceeds ordered remaining quantity (${remainingAllowed}).`);
      }

      await db.execute(
        `INSERT INTO purchase_receipt_items (receipt_id, receipt_no, po_item_id, product_id, accepted_quantity, rejected_quantity, unit_price, unit_used, subtotal, warehouse_id, tenant_id, legal_company_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          receipt.id,
          receipt.receipt_no,
          poItem.id,
          poItem.product_id,
          item.accepted_quantity,
          item.rejected_quantity || 0,
          poItem.unit_price,
          poItem.unit_used || 'PCS',
          Number(item.accepted_quantity) * Number(poItem.unit_price),
          input.warehouse_id || 1,
          input.tenant_id,
          input.legal_company_id
        ]
      );

      await db.execute(
        `UPDATE purchase_order_items SET received_quantity = received_quantity + ? WHERE id = ?`,
        [item.accepted_quantity, poItem.id]
      );
    }

    // Check if fully received
    const updatedPo = await this.getPOById(po.id, input.tenant_id, input.legal_company_id);
    const allFullyReceived = (updatedPo?.items as any[]).every(i => Number(i.received_quantity) >= Number(i.quantity));
    if (allFullyReceived) {
      await this.updatePOStatus(po.id, 'Received', input.tenant_id, input.legal_company_id);
    }

    return { receipt, purchase_order: await this.getPOById(po.id, input.tenant_id, input.legal_company_id) };
  }

  static async getPOById(id: number, tenant_id: string, legal_company_id: number): Promise<any> {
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
