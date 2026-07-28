// src/services/ap/vendor-credit-service.ts
// Phase 12 Accounts Payable — Vendor Credit / Purchase Return Service

import { getDb } from '../db';
import { JournalPostingService } from '../journal-posting-service';
import { AccountMappingService } from './account-mapping-service';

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
    const taxRate = input.tax_rate !== undefined ? input.tax_rate : 0.15;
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

    // Resolve Configured Mappings
    const apMapping = await AccountMappingService.getAccountMapping({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      mappingKey: 'ACCOUNTS_PAYABLE'
    });

    const returnMapping = await AccountMappingService.getAccountMapping({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      mappingKey: 'PURCHASE_RETURN'
    });

    const vatMapping = await AccountMappingService.getAccountMapping({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      mappingKey: 'VAT_INPUT_TAX'
    });

    // Post GL Journal Entry
    const lines = [
      { accountId: apMapping.accountId, accountCode: apMapping.accountCode, debit: grandTotal, credit: 0, notes: `Accounts Payable - Vendor Credit ${credit.return_no}` },
      { accountId: returnMapping.accountId, accountCode: returnMapping.accountCode, debit: 0, credit: taxableSubtotal, notes: `Purchase Return - ${credit.return_no}` },
      ...(taxAmount > 0 ? [{ accountId: vatMapping.accountId, accountCode: vatMapping.accountCode, debit: 0, credit: taxAmount, notes: `VAT Input Tax Reversal - ${credit.return_no}` }] : [])
    ];

    await JournalPostingService.postJournal({
      tenantId: tenant_id,
      legalCompanyId: legal_company_id,
      branchId: branch_id,
      fiscalYearId: fiscal_year_id,
      entryDate: input.return_date ? input.return_date.slice(0, 10) : new Date().toISOString().slice(0, 10),
      refType: 'PurchaseReturn',
      refNo: credit.return_no,
      description: `Vendor Credit / Purchase Return ${credit.return_no}`,
      lines,
      userId: 1,
      username: input.created_by || 'system'
    });

    // Update supplier cached balance
    await db.execute(
      `UPDATE suppliers SET current_balance = COALESCE(current_balance, 0) - ? WHERE id = ? AND tenant_id = ?`,
      [grandTotal, input.supplier_id, tenant_id]
    );

    return this.getVendorCreditById(returnId, tenant_id, legal_company_id);
  }

  static async applyCreditToBill(input: {
    vendor_credit_id: number;
    bill_id: number;
    amount: number;
    created_by: string;
    tenant_id: string;
    legal_company_id: number;
    branch_id?: number;
    fiscal_year_id?: number;
  }) {
    const db = await getDb();
    const credit = await this.getVendorCreditById(input.vendor_credit_id, input.tenant_id, input.legal_company_id);
    if (!credit) throw new Error(`Vendor Credit ${input.vendor_credit_id} not found.`);

    const bills = await db.query(
      `SELECT * FROM purchase_invoices WHERE invoice_id = ? AND tenant_id = ? AND legal_company_id = ?`,
      [input.bill_id, input.tenant_id, input.legal_company_id]
    );
    if (!bills.length) throw new Error(`Bill ${input.bill_id} not found.`);
    const bill = bills[0] as any;

    if (Number(input.amount) <= 0) {
      throw new Error(`APPLICATION_INVALID: Applied amount must be greater than zero.`);
    }

    if (Number(input.amount) > Number(bill.remaining_amount)) {
      throw new Error(`OVER_APPLICATION_REJECTED: Applied amount (${input.amount}) exceeds open bill remaining balance (${bill.remaining_amount}).`);
    }

    const existingApps = await db.query(
      `SELECT COALESCE(SUM(applied_amount), 0) as sum FROM vendor_credit_applications WHERE vendor_credit_id = ? AND status = 'Active'`,
      [input.vendor_credit_id]
    );
    const totalApplied = Number((existingApps[0] as any).sum);
    const creditRemaining = Number(credit.grand_total) - totalApplied;

    if (Number(input.amount) > creditRemaining) {
      throw new Error(`OVER_APPLICATION_REJECTED: Applied amount (${input.amount}) exceeds remaining credit balance (${creditRemaining}).`);
    }

    const appCountRes = await db.query(
      `SELECT COUNT(*) as count FROM vendor_credit_applications WHERE tenant_id = ? AND legal_company_id = ?`,
      [input.tenant_id, input.legal_company_id]
    );
    const appCount = Number((appCountRes[0] as any).count) + 1;
    const appNo = `VCA-${new Date().getFullYear()}-${String(appCount).padStart(4, '0')}`;

    const appRes = await db.query(
      `INSERT INTO vendor_credit_applications (
        application_no, tenant_id, legal_company_id, branch_id, fiscal_year_id,
        vendor_credit_id, credit_no, bill_id, bill_no, supplier_id,
        applied_amount, amount_transaction, amount_base, exchange_rate, application_date,
        correlation_id, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1.0, CURRENT_TIMESTAMP, ?, 'Active', ?)
      RETURNING id, application_no`,
      [
        appNo,
        input.tenant_id,
        input.legal_company_id,
        input.branch_id || 1,
        input.fiscal_year_id || 1,
        credit.return_id,
        credit.return_no,
        bill.invoice_id,
        bill.invoice_no,
        credit.supplier_id,
        input.amount,
        input.amount,
        input.amount,
        `CORR-${Date.now()}`,
        input.created_by
      ]
    );

    const newRemaining = Number(bill.remaining_amount) - Number(input.amount);
    const newPaid = Number(bill.paid_amount) + Number(input.amount);
    const newStatus = newRemaining <= 0.0001 ? 'Paid' : 'PartiallyPaid';

    await db.execute(
      `UPDATE purchase_invoices SET remaining_amount = ?, paid_amount = ?, payment_status = ? WHERE invoice_id = ?`,
      [newRemaining, newPaid, newStatus, bill.invoice_id]
    );

    return { application: appRes[0], remaining_bill_balance: newRemaining };
  }

  static async reverseCreditApplication(application_id: number, created_by: string, tenant_id: string, legal_company_id: number) {
    const db = await getDb();
    const apps = await db.query(
      `SELECT * FROM vendor_credit_applications WHERE id = ? AND tenant_id = ? AND legal_company_id = ? AND status = 'Active'`,
      [application_id, tenant_id, legal_company_id]
    );
    if (!apps.length) throw new Error(`Active vendor credit application ${application_id} not found.`);
    const app = apps[0] as any;

    await db.execute(
      `UPDATE vendor_credit_applications SET status = 'Reversed', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [application_id]
    );

    await db.execute(
      `UPDATE purchase_invoices
       SET remaining_amount = remaining_amount + ?, paid_amount = GREATEST(0, paid_amount - ?),
           payment_status = CASE WHEN remaining_amount + ? >= grand_total THEN 'Unpaid' ELSE 'PartiallyPaid' END
       WHERE invoice_id = ?`,
      [app.applied_amount, app.applied_amount, app.applied_amount, app.bill_id]
    );

    return { reversed_application_id: application_id, status: 'Reversed' };
  }

  static async getVendorCreditById(returnId: number, tenant_id: string, legal_company_id: number): Promise<any> {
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
