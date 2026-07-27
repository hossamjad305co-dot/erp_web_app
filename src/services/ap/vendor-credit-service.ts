// src/services/ap/vendor-credit-service.ts
// Phase 12 Accounts Payable — Vendor Credit / Purchase Return Service

import { getDb } from '../db';
import { JournalPostingService } from '../journal-posting-service';

export interface ReturnItemInput {
  product_id: number;
  quantity: number;
  unit_price: number;
  unit_used?: string;
  warehouse_id?: number;
}

export interface CreateVendorCreditInput {
  return_no: string;
  supplier_id: number;
  original_invoice_no?: string;
  return_date?: string;
  currency?: string;
  exchange_rate?: number;
  discount?: number;
  tax_rate?: number;
  reason?: string;
  notes?: string;
  items: ReturnItemInput[];
  tenant_id?: string;
  legal_company_id?: number;
  branch_id?: number;
  fiscal_year_id?: number;
  created_by?: string;
}

export class VendorCreditService {
  static async createVendorCredit(input: CreateVendorCreditInput) {
    const db = await getDb();
    const tenant_id = input.tenant_id || '00000000-0000-0000-0000-000000000001';
    const legal_company_id = input.legal_company_id || 1;
    const branch_id = input.branch_id || 1;
    const fiscal_year_id = input.fiscal_year_id || 1;

    let subtotal = 0;
    for (const item of input.items) {
      subtotal += Number(item.quantity) * Number(item.unit_price);
    }

    const discount = input.discount || 0;
    const taxRate = input.tax_rate || 0.15;
    const taxableSubtotal = subtotal - discount;
    const taxAmount = taxableSubtotal * taxRate;
    const grandTotal = taxableSubtotal + taxAmount;

    const returnRes = await db.query(
      `INSERT INTO purchase_returns (return_no, company_id, return_date, original_invoice_no, supplier_id, payment_type, currency, exchange_rate, subtotal, discount, tax, tax_rate, grand_total, refund_method, reason, notes, created_by, tenant_id, legal_company_id, branch_id, fiscal_year_id)
       VALUES (?, 1, ?, ?, ?, 'Credit', ?, ?, ?, ?, ?, ?, ?, 'AccountCredit', ?, ?, ?, ?, ?, ?, ?)
       RETURNING return_id, return_no, grand_total`,
      [
        input.return_no,
        input.return_date || new Date().toISOString(),
        input.original_invoice_no || null,
        input.supplier_id,
        input.currency || 'SAR',
        input.exchange_rate || 1.0,
        subtotal,
        discount,
        taxAmount,
        taxRate,
        grandTotal,
        input.reason || null,
        input.notes || null,
        input.created_by || 'system',
        tenant_id,
        legal_company_id,
        branch_id,
        fiscal_year_id
      ]
    );

    const credit = returnRes[0] as any;
    const returnId = credit.return_id;

    for (const item of input.items) {
      const lineSubtotal = Number(item.quantity) * Number(item.unit_price);
      await db.execute(
        `INSERT INTO purchase_return_items (return_id, return_no, product_id, quantity, unit_price, unit_used, subtotal, warehouse_id, created_by, tenant_id, legal_company_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          returnId,
          credit.return_no,
          item.product_id,
          item.quantity,
          item.unit_price,
          item.unit_used || 'PCS',
          lineSubtotal,
          item.warehouse_id || 1,
          input.created_by || 'system',
          tenant_id,
          legal_company_id
        ]
      );
    }

    // Post GL Journal Entry for Vendor Credit / Return:
    // Debit Accounts Payable (2101), Credit Purchase Returns (5103) & Credit VAT Input Tax (2201)
    const lines = [
      { accountId: 2101, accountCode: '2101', debit: grandTotal, credit: 0, notes: `Accounts Payable - Vendor Credit ${credit.return_no}` },
      { accountId: 5103, accountCode: '5103', debit: 0, credit: taxableSubtotal, notes: `Purchase Return - ${credit.return_no}` },
      ...(taxAmount > 0 ? [{ accountId: 2201, accountCode: '2201', debit: 0, credit: taxAmount, notes: `VAT Input Tax Reversal - ${credit.return_no}` }] : [])
    ];

    await JournalPostingService.postJournal({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      fiscalYearId: fiscal_year_id,
      entryDate: input.return_date ? input.return_date.slice(0, 10) : new Date().toISOString().slice(0, 10),
      refType: 'PurchaseReturn',
      refNo: String(returnId),
      description: `Vendor Credit / Purchase Return ${credit.return_no}`,
      lines,
      userId: 1,
      username: input.created_by || 'system'
    });

    // Reduce supplier balance
    await db.execute(
      `UPDATE suppliers SET current_balance = COALESCE(current_balance, 0) - ? WHERE id = ? AND tenant_id = ?`,
      [grandTotal, input.supplier_id, tenant_id]
    );

    return this.getVendorCreditById(returnId, tenant_id, legal_company_id);
  }

  static async getVendorCreditById(returnId: number, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const credits = await db.query(
      `SELECT pr.*, s.name as supplier_name, s.code as supplier_code
       FROM purchase_returns pr
       JOIN suppliers s ON pr.supplier_id = s.id
       WHERE pr.return_id = ? AND pr.tenant_id = ? AND pr.legal_company_id = ? AND pr.deleted_at IS NULL`,
      [returnId, tenant_id, legal_company_id]
    );
    if (!credits.length) return null;

    const credit = credits[0] as any;
    const items = await db.query(
      `SELECT pri.*, COALESCE(p.name_ar, p.name_en, p.code) as product_name, p.code as product_code
       FROM purchase_return_items pri
       JOIN products p ON pri.product_id = p.id
       WHERE pri.return_id = ? AND pri.tenant_id = ? AND pri.deleted_at IS NULL`,
      [returnId, tenant_id]
    );

    return { ...(credit as object), items };
  }
}
