// src/services/ap/purchase-request-service.ts
// Phase 12 Purchase Request Lifecycle & Approval Service

import { getDb } from '../db/index';

export interface PurchaseRequestInput {
  tenant_id: string;
  legal_company_id: number;
  branch_id?: number;
  department?: string;
  requested_by: string;
  required_date?: string;
  notes?: string;
  items: {
    product_id: number;
    quantity: number;
    estimated_unit_price?: number;
    unit_used?: string;
    notes?: string;
  }[];
}

export class PurchaseRequestService {
  static async createPurchaseRequest(input: PurchaseRequestInput) {
    const db = await getDb();
    const tenant_id = input.tenant_id;
    const legal_company_id = input.legal_company_id;
    const branch_id = input.branch_id || 1;

    const countRes = await db.query(
      `SELECT COUNT(*) as count FROM purchase_requests WHERE tenant_id = ? AND legal_company_id = ?`,
      [tenant_id, legal_company_id]
    );
    const count = Number((countRes[0] as any).count) + 1;
    const prNo = `PR-${new Date().getFullYear()}-${String(count).padStart(4, '0')}`;

    const prRes = await db.query(
      `INSERT INTO purchase_requests (pr_no, company_id, legal_company_id, tenant_id, branch_id, department, requested_by, required_date, status, notes)
       VALUES (?, 1, ?, ?, ?, ?, ?, ?, 'Draft', ?)
       RETURNING id, pr_no, status`,
      [
        prNo,
        legal_company_id,
        tenant_id,
        branch_id,
        input.department || 'General',
        input.requested_by,
        input.required_date || null,
        input.notes || null
      ]
    );

    const pr = prRes[0] as any;

    for (const item of input.items) {
      await db.execute(
        `INSERT INTO purchase_request_items (pr_id, pr_no, product_id, quantity, estimated_unit_price, unit_used, notes, tenant_id, legal_company_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          pr.id,
          pr.pr_no,
          item.product_id,
          item.quantity,
          item.estimated_unit_price || 0,
          item.unit_used || 'PCS',
          item.notes || null,
          tenant_id,
          legal_company_id
        ]
      );
    }

    return this.getPRById(pr.id, tenant_id, legal_company_id);
  }

  static async submitPurchaseRequest(id: number, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const pr = await this.getPRById(id, tenant_id, legal_company_id);
    if (!pr) throw new Error(`Purchase Request ${id} not found.`);
    if (pr.status !== 'Draft') throw new Error(`Cannot submit Purchase Request in status '${pr.status}'. Must be Draft.`);

    await db.execute(
      `UPDATE purchase_requests SET status = 'Submitted', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [id, tenant_id, legal_company_id]
    );
    return this.getPRById(id, tenant_id, legal_company_id);
  }

  static async approvePurchaseRequest(id: number, approved_by: string, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const pr = await this.getPRById(id, tenant_id, legal_company_id);
    if (!pr) throw new Error(`Purchase Request ${id} not found.`);
    if (pr.status !== 'Submitted') throw new Error(`Cannot approve Purchase Request in status '${pr.status}'. Must be Submitted.`);

    // Enforce Requester & Approver Separation
    if (pr.requested_by === approved_by) {
      throw new Error(`APPROVAL_DENIED: Requester '${pr.requested_by}' cannot approve their own Purchase Request.`);
    }

    await db.execute(
      `UPDATE purchase_requests SET status = 'Approved', approved_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [approved_by, id, tenant_id, legal_company_id]
    );
    return this.getPRById(id, tenant_id, legal_company_id);
  }

  static async rejectPurchaseRequest(id: number, rejected_by: string, reason: string, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const pr = await this.getPRById(id, tenant_id, legal_company_id);
    if (!pr) throw new Error(`Purchase Request ${id} not found.`);
    if (pr.status !== 'Submitted') throw new Error(`Cannot reject Purchase Request in status '${pr.status}'. Must be Submitted.`);

    await db.execute(
      `UPDATE purchase_requests SET status = 'Rejected', rejected_by = ?, rejection_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [rejected_by, reason, id, tenant_id, legal_company_id]
    );
    return this.getPRById(id, tenant_id, legal_company_id);
  }

  static async cancelPurchaseRequest(id: number, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const pr = await this.getPRById(id, tenant_id, legal_company_id);
    if (!pr) throw new Error(`Purchase Request ${id} not found.`);
    if (pr.status === 'Converted') throw new Error(`Cannot cancel converted Purchase Request.`);

    await db.execute(
      `UPDATE purchase_requests SET status = 'Cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [id, tenant_id, legal_company_id]
    );
    return this.getPRById(id, tenant_id, legal_company_id);
  }

  static async convertToPO(id: number, supplier_id: number, created_by: string, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const pr = await this.getPRById(id, tenant_id, legal_company_id);
    if (!pr) throw new Error(`Purchase Request ${id} not found.`);
    if (pr.status !== 'Approved') throw new Error(`CONVERSION_DENIED: Purchase Request must be 'Approved' before converting to PO. Current status: '${pr.status}'`);

    const poCountRes = await db.query(
      `SELECT COUNT(*) as count FROM purchase_orders WHERE tenant_id = ? AND legal_company_id = ?`,
      [tenant_id, legal_company_id]
    );
    const poCount = Number((poCountRes[0] as any).count) + 1;
    const poNo = `PO-${new Date().getFullYear()}-${String(poCount).padStart(4, '0')}`;

    let subtotal = 0;
    const items = pr.items as any[];
    for (const item of items) {
      subtotal += Number(item.quantity) * Number(item.estimated_unit_price || 0);
    }
    const tax = subtotal * 0.15;
    const grandTotal = subtotal + tax;

    const poRes = await db.query(
      `INSERT INTO purchase_orders (po_no, company_id, legal_company_id, tenant_id, branch_id, fiscal_year_id, supplier_id, status, currency, subtotal, tax, grand_total, created_by, notes)
       VALUES (?, 1, ?, ?, ?, 1, ?, 'Draft', 'SAR', ?, ?, ?, ?, ?)
       RETURNING id, po_no`,
      [
        poNo,
        legal_company_id,
        tenant_id,
        pr.branch_id || 1,
        supplier_id,
        subtotal,
        tax,
        grandTotal,
        created_by,
        `Converted from PR ${pr.pr_no}`
      ]
    );

    const po = poRes[0] as any;

    for (const item of items) {
      const lineSubtotal = Number(item.quantity) * Number(item.estimated_unit_price || 0);
      await db.execute(
        `INSERT INTO purchase_order_items (po_id, po_no, product_id, quantity, unit_price, unit_used, subtotal, tax, tenant_id, legal_company_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          po.id,
          po.po_no,
          item.product_id,
          item.quantity,
          item.estimated_unit_price || 0,
          item.unit_used || 'PCS',
          lineSubtotal,
          lineSubtotal * 0.15,
          tenant_id,
          legal_company_id
        ]
      );
    }

    await db.execute(
      `UPDATE purchase_requests SET status = 'Converted', converted_po_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [po.id, id, tenant_id, legal_company_id]
    );

    return { purchase_request: await this.getPRById(id, tenant_id, legal_company_id), purchase_order_id: po.id, po_no: po.po_no };
  }

  static async getPRById(id: number, tenant_id: string, legal_company_id: number): Promise<any> {
    const db = await getDb();
    const requests = await db.query(
      `SELECT pr.* FROM purchase_requests pr WHERE pr.id = ? AND pr.tenant_id = ? AND pr.legal_company_id = ? AND pr.deleted_at IS NULL`,
      [id, tenant_id, legal_company_id]
    );
    if (!requests.length) return null;

    const pr = requests[0] as any;
    const items = await db.query(
      `SELECT pri.*, COALESCE(p.name_ar, p.name_en, p.code) as product_name, p.code as product_code
       FROM purchase_request_items pri
       JOIN products p ON pri.product_id = p.id
       WHERE pri.pr_id = ? AND pri.tenant_id = ? AND pri.deleted_at IS NULL`,
      [id, tenant_id]
    );

    return { ...(pr as object), items };
  }
}
