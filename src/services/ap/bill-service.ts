// src/services/ap/bill-service.ts
// Phase 12 Accounts Payable — Bill / Purchase Invoice Service

import { getDb } from '../db';
import { JournalPostingService } from '../journal-posting-service';

export interface BillItemInput {
  product_id: number;
  quantity: number;
  unit_price: number;
  unit_used?: string;
  subtotal?: number;
  warehouse_id?: number;
}

export interface CreateBillInput {
  invoice_no: string;
  supplier_id: number;
  invoice_date?: string;
  payment_type?: string; // 'Cash' | 'Credit' | 'Bank'
  currency?: string;
  exchange_rate?: number;
  discount?: number;
  tax_rate?: number;
  notes?: string;
  po_id?: number;
  items: BillItemInput[];
  tenant_id?: string;
  legal_company_id?: number;
  branch_id?: number;
  fiscal_year_id?: number;
  created_by?: string;
}

export class BillService {
  static async createBill(input: CreateBillInput) {
    const db = await getDb();
    const tenant_id = input.tenant_id || '00000000-0000-0000-0000-000000000001';
    const legal_company_id = input.legal_company_id || 1;
    const branch_id = input.branch_id || 1;
    const fiscal_year_id = input.fiscal_year_id || 1;

    // Check duplicate invoice reference for 3-way match & duplicate prevention
    const existing = await db.query(
      `SELECT invoice_id FROM purchase_invoices WHERE invoice_no = ? AND supplier_id = ? AND tenant_id = ? AND deleted_at IS NULL`,
      [input.invoice_no, input.supplier_id, tenant_id]
    );
    if (existing.length > 0) {
      throw new Error(`Duplicate Vendor Bill reference '${input.invoice_no}' for supplier ID ${input.supplier_id}.`);
    }

    let subtotal = 0;
    for (const item of input.items) {
      subtotal += Number(item.quantity) * Number(item.unit_price);
    }

    const discount = input.discount || 0;
    const taxRate = input.tax_rate || 0.15; // 15% VAT default
    const taxableSubtotal = subtotal - discount;
    const taxAmount = taxableSubtotal * taxRate;
    const grandTotal = taxableSubtotal + taxAmount;

    const invoiceRes = await db.query(
      `INSERT INTO purchase_invoices (invoice_no, company_id, invoice_date, supplier_id, payment_type, payment_status, currency, exchange_rate, subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, notes, created_by, tenant_id, legal_company_id, branch_id, fiscal_year_id)
       VALUES (?, 1, ?, ?, ?, 'Unpaid', ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
       RETURNING invoice_id, invoice_no, grand_total, remaining_amount`,
      [
        input.invoice_no,
        input.invoice_date || new Date().toISOString(),
        input.supplier_id,
        input.payment_type || 'Credit',
        input.currency || 'SAR',
        input.exchange_rate || 1.0,
        subtotal,
        discount,
        taxAmount,
        taxRate,
        grandTotal,
        grandTotal,
        input.notes || null,
        input.created_by || 'system',
        tenant_id,
        legal_company_id,
        branch_id,
        fiscal_year_id
      ]
    );

    const bill = invoiceRes[0] as any;
    const invoiceId = bill.invoice_id;

    for (const item of input.items) {
      const lineSubtotal = Number(item.quantity) * Number(item.unit_price);
      await db.execute(
        `INSERT INTO purchase_invoice_items (invoice_id, product_id, quantity, unit_price, unit_used, subtotal, warehouse_id, created_by, tenant_id, legal_company_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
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

    // Post GL Journal Entry for Accounts Payable
    // Debit Purchases Expense (5101) & Debit VAT Input Tax (2201), Credit Accounts Payable (2101)
    const lines = [
      { accountId: 5101, accountCode: '5101', debit: taxableSubtotal, credit: 0, notes: `Purchase Expense - Bill ${bill.invoice_no}` },
      ...(taxAmount > 0 ? [{ accountId: 2201, accountCode: '2201', debit: taxAmount, credit: 0, notes: `VAT Input Tax - Bill ${bill.invoice_no}` }] : []),
      { accountId: 2101, accountCode: '2101', debit: 0, credit: grandTotal, notes: `Accounts Payable - Bill ${bill.invoice_no}` }
    ];

    await JournalPostingService.postJournal({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      fiscalYearId: fiscal_year_id,
      entryDate: input.invoice_date ? input.invoice_date.slice(0, 10) : new Date().toISOString().slice(0, 10),
      refType: 'PurchaseInvoice',
      refNo: String(invoiceId),
      description: `Vendor Bill ${bill.invoice_no}`,
      lines,
      userId: 1,
      username: input.created_by || 'system'
    });

    // Update supplier balance
    await db.execute(
      `UPDATE suppliers SET current_balance = COALESCE(current_balance, 0) + ? WHERE id = ? AND tenant_id = ?`,
      [grandTotal, input.supplier_id, tenant_id]
    );

    return this.getBillById(invoiceId, tenant_id, legal_company_id);
  }

  static async getBillById(invoiceId: number, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const bills = await db.query(
      `SELECT pi.*, s.name as supplier_name, s.code as supplier_code
       FROM purchase_invoices pi
       JOIN suppliers s ON pi.supplier_id = s.id
       WHERE pi.invoice_id = ? AND pi.tenant_id = ? AND pi.legal_company_id = ? AND pi.deleted_at IS NULL`,
      [invoiceId, tenant_id, legal_company_id]
    );
    if (!bills.length) return null;

    const bill = bills[0] as any;
    const items = await db.query(
      `SELECT pii.*, COALESCE(p.name_ar, p.name_en, p.code) as product_name, p.code as product_code
       FROM purchase_invoice_items pii
       JOIN products p ON pii.product_id = p.id
       WHERE pii.invoice_id = ? AND pii.tenant_id = ? AND pii.deleted_at IS NULL`,
      [invoiceId, tenant_id]
    );

    return { ...(bill as object), items };
  }
}
