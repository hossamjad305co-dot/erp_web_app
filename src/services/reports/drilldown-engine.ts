import { dbService } from '../db';
import { ReportColumn } from './types';

export interface DrillDownSection {
  titleAr: string;
  titleEn: string;
  headers: ReportColumn[];
  rows: any[];
}

export interface DrillDownResult {
  sections: DrillDownSection[];
  audit?: {
    createdBy: string;
    createdAt: string | null;
    updatedBy: string;
    updatedAt: string | null;
    postedBy: string;
    postedAt: string | null;
    status: string;
    refNo: string;
    sourceModule: string;
  };
  warnings?: string[];
  documentChain?: {
    labelAr: string;
    labelEn: string;
    refNo: string;
    exists: boolean;
  }[];
  financialImpact?: {
    balanceBefore: number;
    balanceAfter: number;
    inventoryBefore?: number;
    inventoryAfter?: number;
    cogs?: number;
    revenue?: number;
    vat?: number;
  };
}

export class BIDrillDownEngine {
  /**
   * Automatically detects the entity/document type of a given parent key by checking the database.
   */
  static async detectKeyType(companyId: number, key: string): Promise<'sales_invoice' | 'purchase_invoice' | 'journal_entry' | 'cashbox_transaction' | 'account' | 'product' | 'unknown'> {
    await dbService.initialize();

    // 1. Check if it's a sales invoice
    const sales = await dbService.query<any>(
      'SELECT 1 FROM sales_invoices WHERE invoice_no = ? AND company_id = ? AND deleted_at IS NULL LIMIT 1;',
      [key, companyId]
    );
    if (sales.length > 0) return 'sales_invoice';

    // 2. Check if it's a purchase invoice
    const purchases = await dbService.query<any>(
      'SELECT 1 FROM purchase_invoices WHERE invoice_no = ? AND company_id = ? AND deleted_at IS NULL LIMIT 1;',
      [key, companyId]
    );
    if (purchases.length > 0) return 'purchase_invoice';

    // 3. Check if it's a journal entry
    const jvs = await dbService.query<any>(
      'SELECT 1 FROM journal_entries WHERE journal_id = ? AND company_id = ? AND deleted_at IS NULL LIMIT 1;',
      [key, companyId]
    );
    if (jvs.length > 0) return 'journal_entry';

    // 4. Check if it's a cashbox transaction
    const cashbox = await dbService.query<any>(
      'SELECT 1 FROM cashbox_transactions WHERE ref_no = ? AND company_id = ? AND deleted_at IS NULL LIMIT 1;',
      [key, companyId]
    );
    if (cashbox.length > 0) return 'cashbox_transaction';

    // 5. Check if it's an account
    const accounts = await dbService.query<any>(
      'SELECT 1 FROM accounts WHERE account_code = ? AND company_id = ? AND deleted_at IS NULL LIMIT 1;',
      [key, companyId]
    );
    if (accounts.length > 0) return 'account';

    // 6. Check if it's a product
    const products = await dbService.query<any>(
      'SELECT 1 FROM products WHERE (code = ? OR id::text = ?) AND company_id = ? AND deleted_at IS NULL LIMIT 1;',
      [key, key, companyId]
    );
    if (products.length > 0) return 'product';

    return 'unknown';
  }

  /**
   * Fetches full drilldown details for a list of parent keys.
   */
  static async fetchDetails(
    companyId: number,
    parentKeys: string[],
    reportId: string,
    filters: Record<string, any>
  ): Promise<Record<string, DrillDownResult>> {
    const result: Record<string, DrillDownResult> = {};

    for (const key of parentKeys) {
      if (!key) continue;
      const type = await this.detectKeyType(companyId, key);
      const sections: DrillDownSection[] = [];
      let auditData: any = undefined;
      let warningsList: string[] = [];
      let chainData: any[] = [];
      let impactData: any = undefined;

      if (type === 'sales_invoice') {
        // Section 1: Header details
        const headerRows = await dbService.query<any>(
          `SELECT s.invoice_no, s.invoice_date, c.name as customer_name, s.payment_type, s.currency, 
                  s.exchange_rate, s.subtotal, s.discount, s.tax, s.grand_total, s.paid_amount, 
                  s.remaining_amount, s.payment_status as status, s.notes, s.created_by,
                  s.created_at, s.updated_at, s.created_by_user, s.updated_by_user
           FROM sales_invoices s
           LEFT JOIN customers c ON s.customer_id = c.id
           WHERE s.invoice_no = ? AND s.company_id = ? AND s.deleted_at IS NULL;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'بيانات الفاتورة',
          titleEn: 'Invoice Details',
          headers: [
            { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No', type: 'text' },
            { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
            { key: 'customer_name', labelAr: 'العميل', labelEn: 'Customer', type: 'text' },
            { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type', type: 'text' },
            { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
            { key: 'exchange_rate', labelAr: 'سعر الصرف', labelEn: 'Exchange Rate', type: 'number' },
            { key: 'subtotal', labelAr: 'المجموع الأصلي', labelEn: 'Subtotal', type: 'number' },
            { key: 'discount', labelAr: 'الخصم', labelEn: 'Discount', type: 'number' },
            { key: 'tax', labelAr: 'الضريبة', labelEn: 'Tax', type: 'number' },
            { key: 'grand_total', labelAr: 'المجموع النهائي', labelEn: 'Net Total', type: 'currency' },
            { key: 'paid_amount', labelAr: 'المدفوع', labelEn: 'Paid', type: 'number' },
            { key: 'remaining_amount', labelAr: 'المتبقي', labelEn: 'Remaining', type: 'number' },
            { key: 'status', labelAr: 'الحالة', labelEn: 'Status', type: 'text' },
            { key: 'notes', labelAr: 'ملاحظات', labelEn: 'Notes', type: 'text' }
          ],
          rows: headerRows
        });

        // Section 2: Items / lines details
        const lineRows = await dbService.query<any>(
          `SELECT p.code as item_code, p.barcode, p.name_ar as item_name, i.quantity, p.base_unit as unit, 
                  i.unit_price, i.cost_price, (i.subtotal - (i.quantity * i.cost_price)) as profit, 
                  i.subtotal as line_total, i.batch_no, i.expiry_date
           FROM sales_invoice_items i
           INNER JOIN products p ON i.product_id = p.id
           WHERE i.invoice_no = ? AND i.deleted_at IS NULL;`,
          [key]
        );
        sections.push({
          titleAr: 'تفاصيل الأصناف',
          titleEn: 'Item Lines',
          headers: [
            { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
            { key: 'barcode', labelAr: 'الباركود', labelEn: 'Barcode', type: 'text' },
            { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
            { key: 'quantity', labelAr: 'الكمية', labelEn: 'Qty', type: 'number' },
            { key: 'unit', labelAr: 'الوحدة', labelEn: 'Unit', type: 'text' },
            { key: 'unit_price', labelAr: 'سعر الوحدة', labelEn: 'Unit Price', type: 'number' },
            { key: 'cost_price', labelAr: 'التكلفة', labelEn: 'Cost', type: 'number' },
            { key: 'profit', labelAr: 'الربح', labelEn: 'Profit', type: 'number' },
            { key: 'line_total', labelAr: 'الإجمالي', labelEn: 'Line Total', type: 'currency' },
            { key: 'batch_no', labelAr: 'رقم التشغيلة', labelEn: 'Batch No', type: 'text' },
            { key: 'expiry_date', labelAr: 'تاريخ الانتهاء', labelEn: 'Expiry Date', type: 'date' }
          ],
          rows: lineRows
        });

        // Section 3: Receipt Vouchers / Payments
        const paymentRows = await dbService.query<any>(
          `SELECT ref_no, transaction_date, amount, currency, exchange_rate, notes, created_by
           FROM cashbox_transactions
           WHERE invoice_no = ? AND company_id = ? AND deleted_at IS NULL;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'الدفعات والسندات المرتبطة',
          titleEn: 'Receipt Vouchers',
          headers: [
            { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Voucher No', type: 'text' },
            { key: 'transaction_date', labelAr: 'تاريخ السند', labelEn: 'Date', type: 'date' },
            { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' },
            { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
            { key: 'exchange_rate', labelAr: 'سعر الصرف', labelEn: 'Rate', type: 'number' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
            { key: 'created_by', labelAr: 'المستلم', labelEn: 'Received By', type: 'text' }
          ],
          rows: paymentRows
        });

        // Section 4: Double entry accounting impact
        const journalRows = await dbService.query<any>(
          `SELECT l.journal_id, e.entry_date, l.account_code, a.name_ar as account_name, l.notes, l.debit, l.credit
           FROM journal_entry_lines l
           INNER JOIN journal_entries e ON l.journal_id = e.journal_id
           INNER JOIN accounts a ON l.account_code = a.account_code
           WHERE e.ref_no = ? AND e.company_id = ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
           ORDER BY l.id ASC;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'القيود والأثر المحاسبي',
          titleEn: 'Journal Entry Impact',
          headers: [
            { key: 'journal_id', labelAr: 'رقم القيد', labelEn: 'Journal ID', type: 'text' },
            { key: 'entry_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
            { key: 'account_code', labelAr: 'كود الحساب', labelEn: 'Account Code', type: 'text' },
            { key: 'account_name', labelAr: 'اسم الحساب', labelEn: 'Account Name', type: 'text' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
            { key: 'debit', labelAr: 'مدين', labelEn: 'Debit', type: 'number' },
            { key: 'credit', labelAr: 'دائن', labelEn: 'Credit', type: 'number' }
          ],
          rows: journalRows
        });

        // Section 5: Inventory Movements
        const movementRows = await dbService.query<any>(
          `SELECT m.ref_no, p.code as item_code, p.name_ar as item_name, m.movement_type, 
                  CASE WHEN m.movement_type = 'OUT' THEN m.quantity ELSE 0 END as qty_out,
                  CASE WHEN m.movement_type = 'IN' THEN m.quantity ELSE 0 END as qty_in,
                  m.cost_price, p.current_stock as remaining_stock, m.notes
           FROM inventory_movements m
           INNER JOIN products p ON m.product_id = p.id
           WHERE m.ref_no = ? AND m.company_id = ? AND m.deleted_at IS NULL;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'حركة المخازن',
          titleEn: 'Inventory Movements',
          headers: [
            { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
            { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
            { key: 'movement_type', labelAr: 'نوع الحركة', labelEn: 'Type', type: 'text' },
            { key: 'qty_out', labelAr: 'الكمية الخارجة', labelEn: 'Qty Out', type: 'number' },
            { key: 'qty_in', labelAr: 'الكمية الداخلة', labelEn: 'Qty In', type: 'number' },
            { key: 'cost_price', labelAr: 'التكلفة', labelEn: 'Cost Price', type: 'number' },
            { key: 'remaining_stock', labelAr: 'الرصيد المتبقي للمنتج', labelEn: 'Remaining Stock', type: 'number' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' }
          ],
          rows: movementRows
        });

        // Compute Warnings
        const inv = headerRows[0];
        const hasJournal = journalRows.length > 0;
        if (!hasJournal) {
          warningsList.push('تحذير: لا توجد قيود يومية مقابلة لهذه الفاتورة (Missing Journal Entry)');
        } else {
          let deb = 0; let cred = 0;
          journalRows.forEach((r: any) => { deb += Number(r.debit || 0); cred += Number(r.credit || 0); });
          if (Math.abs(deb - cred) > 0.01) {
            warningsList.push('تحذير: قيد اليومية غير متوازن محاسبياً (Unbalanced Journal)');
          }
        }
        const hasMovement = movementRows.length > 0;
        if (!hasMovement) {
          warningsList.push('تحذير: لا توجد حركة مخازن لهذه الفاتورة (Missing Stock Movement)');
        } else {
          movementRows.forEach((m: any) => {
            if (Number(m.remaining_stock) < 0) {
              warningsList.push(`تحذير: رصيد الصنف [${m.item_code}] سالب بعد الحركة (Negative Stock)`);
            }
          });
        }
        if (inv && Number(inv.paid_amount) > Number(inv.grand_total)) {
          warningsList.push('تحذير: تم دفع مبلغ زائد عن قيمة الفاتورة (Overpaid Invoice)');
        }

        // Document Chain
        chainData.push({ labelAr: 'طلب مبيعات', labelEn: 'Sales Order', refNo: 'N/A', exists: false });
        chainData.push({ labelAr: 'سند تسليم', labelEn: 'Delivery Note', refNo: hasMovement ? movementRows[0].ref_no : 'N/A', exists: hasMovement });
        chainData.push({ labelAr: 'فاتورة مبيعات', labelEn: 'Sales Invoice', refNo: key, exists: true });
        chainData.push({ labelAr: 'سند قبض', labelEn: 'Receipt Voucher', refNo: paymentRows.length > 0 ? paymentRows[0].ref_no : 'N/A', exists: paymentRows.length > 0 });
        chainData.push({ labelAr: 'قيد محاسبي', labelEn: 'Journal Entry', refNo: hasJournal ? journalRows[0].journal_id : 'N/A', exists: hasJournal });

        // Financial Impact
        let totalCOGS = 0;
        lineRows.forEach((r: any) => { totalCOGS += Number(r.quantity || 0) * Number(r.cost_price || 0); });
        impactData = {
          balanceBefore: inv ? Number(inv.grand_total) : 0,
          balanceAfter: inv ? Number(inv.remaining_amount) : 0,
          inventoryBefore: hasMovement ? Number(movementRows[0].remaining_stock) + Number(movementRows[0].qty_out) : 0,
          inventoryAfter: hasMovement ? Number(movementRows[0].remaining_stock) : 0,
          cogs: totalCOGS,
          revenue: inv ? Number(inv.subtotal) - Number(inv.discount) : 0,
          vat: inv ? Number(inv.tax) : 0
        };

        // Audit Trail
        auditData = {
          createdBy: inv ? (inv.created_by_user || inv.created_by || 'System') : 'System',
          createdAt: inv ? inv.created_at : null,
          updatedBy: inv ? (inv.updated_by_user || 'None') : 'None',
          updatedAt: inv ? inv.updated_at : null,
          postedBy: inv ? (inv.created_by_user || 'System') : 'System',
          postedAt: inv ? inv.created_at : null,
          status: inv ? (inv.remaining_amount === 0 ? 'Fully Paid / مسددة بالكامل' : inv.paid_amount > 0 ? 'Partially Paid / مسددة جزئياً' : 'Unpaid / غير مسددة') : 'Draft',
          refNo: key,
          sourceModule: 'Sales / المبيعات'
        };

      } else if (type === 'purchase_invoice') {
        // Section 1: Header details
        const headerRows = await dbService.query<any>(
          `SELECT p.invoice_no, p.invoice_date, s.name as supplier_name, p.payment_type, p.currency, 
                  p.exchange_rate, p.subtotal, p.discount, p.tax, p.grand_total, p.paid_amount, 
                  p.remaining_amount, p.payment_status as status, p.notes, p.created_by,
                  p.created_at, p.updated_at, p.updated_by
           FROM purchase_invoices p
           LEFT JOIN suppliers s ON p.supplier_id = s.id
           WHERE p.invoice_no = ? AND p.company_id = ? AND p.deleted_at IS NULL;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'بيانات الفاتورة',
          titleEn: 'Purchase Details',
          headers: [
            { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No', type: 'text' },
            { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
            { key: 'supplier_name', labelAr: 'المورد', labelEn: 'Supplier', type: 'text' },
            { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type', type: 'text' },
            { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
            { key: 'exchange_rate', labelAr: 'سعر الصرف', labelEn: 'Exchange Rate', type: 'number' },
            { key: 'subtotal', labelAr: 'المجموع الأصلي', labelEn: 'Subtotal', type: 'number' },
            { key: 'discount', labelAr: 'الخصم', labelEn: 'Discount', type: 'number' },
            { key: 'tax', labelAr: 'الضريبة', labelEn: 'Tax', type: 'number' },
            { key: 'grand_total', labelAr: 'المجموع النهائي', labelEn: 'Net Total', type: 'currency' },
            { key: 'paid_amount', labelAr: 'المدفوع', labelEn: 'Paid', type: 'number' },
            { key: 'remaining_amount', labelAr: 'المتبقي', labelEn: 'Remaining', type: 'number' },
            { key: 'status', labelAr: 'الحالة', labelEn: 'Status', type: 'text' },
            { key: 'notes', labelAr: 'ملاحظات', labelEn: 'Notes', type: 'text' }
          ],
          rows: headerRows
        });

        // Section 2: Lines details
        const lineRows = await dbService.query<any>(
          `SELECT pr.code as item_code, pr.barcode, pr.name_ar as item_name, i.quantity, pr.base_unit as unit, 
                  i.unit_price, i.cost_price, i.subtotal as line_total, i.batch_no, i.expiry_date
           FROM purchase_invoice_items i
           INNER JOIN products pr ON i.product_id = pr.id
           WHERE i.invoice_no = ? AND i.deleted_at IS NULL;`,
          [key]
        );
        sections.push({
          titleAr: 'تفاصيل الأصناف',
          titleEn: 'Item Lines',
          headers: [
            { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
            { key: 'barcode', labelAr: 'الباركود', labelEn: 'Barcode', type: 'text' },
            { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
            { key: 'quantity', labelAr: 'الكمية', labelEn: 'Qty', type: 'number' },
            { key: 'unit', labelAr: 'الوحدة', labelEn: 'Unit', type: 'text' },
            { key: 'unit_price', labelAr: 'سعر الوحدة', labelEn: 'Unit Price', type: 'number' },
            { key: 'cost_price', labelAr: 'التكلفة', labelEn: 'Cost Price', type: 'number' },
            { key: 'line_total', labelAr: 'الإجمالي', labelEn: 'Line Total', type: 'currency' },
            { key: 'batch_no', labelAr: 'رقم التشغيلة', labelEn: 'Batch No', type: 'text' },
            { key: 'expiry_date', labelAr: 'تاريخ الانتهاء', labelEn: 'Expiry Date', type: 'date' }
          ],
          rows: lineRows
        });

        // Section 3: Payments
        const paymentRows = await dbService.query<any>(
          `SELECT ref_no, transaction_date, amount, currency, exchange_rate, notes, created_by
           FROM cashbox_transactions
           WHERE invoice_no = ? AND company_id = ? AND deleted_at IS NULL;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'السندات والدفعات المباشرة',
          titleEn: 'Payment Vouchers',
          headers: [
            { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Voucher No', type: 'text' },
            { key: 'transaction_date', labelAr: 'تاريخ السند', labelEn: 'Date', type: 'date' },
            { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' },
            { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
            { key: 'exchange_rate', labelAr: 'سعر الصرف', labelEn: 'Rate', type: 'number' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
            { key: 'created_by', labelAr: 'بواسطة', labelEn: 'By', type: 'text' }
          ],
          rows: paymentRows
        });

        // Section 4: Double entry impact
        const journalRows = await dbService.query<any>(
          `SELECT l.journal_id, e.entry_date, l.account_code, a.name_ar as account_name, l.notes, l.debit, l.credit
           FROM journal_entry_lines l
           INNER JOIN journal_entries e ON l.journal_id = e.journal_id
           INNER JOIN accounts a ON l.account_code = a.account_code
           WHERE e.ref_no = ? AND e.company_id = ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
           ORDER BY l.id ASC;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'القيود والأثر المحاسبي',
          titleEn: 'Journal Entry Impact',
          headers: [
            { key: 'journal_id', labelAr: 'رقم القيد', labelEn: 'Journal ID', type: 'text' },
            { key: 'entry_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
            { key: 'account_code', labelAr: 'كود الحساب', labelEn: 'Account Code', type: 'text' },
            { key: 'account_name', labelAr: 'اسم الحساب', labelEn: 'Account Name', type: 'text' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
            { key: 'debit', labelAr: 'مدين', labelEn: 'Debit', type: 'number' },
            { key: 'credit', labelAr: 'دائن', labelEn: 'Credit', type: 'number' }
          ],
          rows: journalRows
        });

        // Section 5: Inventory Movements
        const movementRows = await dbService.query<any>(
          `SELECT m.ref_no, p.code as item_code, p.name_ar as item_name, m.movement_type, 
                  CASE WHEN m.movement_type = 'OUT' THEN m.quantity ELSE 0 END as qty_out,
                  CASE WHEN m.movement_type = 'IN' THEN m.quantity ELSE 0 END as qty_in,
                  m.cost_price, p.current_stock as remaining_stock, m.notes
           FROM inventory_movements m
           INNER JOIN products p ON m.product_id = p.id
           WHERE m.ref_no = ? AND m.company_id = ? AND m.deleted_at IS NULL;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'حركة المخازن',
          titleEn: 'Inventory Movements',
          headers: [
            { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
            { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
            { key: 'movement_type', labelAr: 'نوع الحركة', labelEn: 'Type', type: 'text' },
            { key: 'qty_out', labelAr: 'الكمية الخارجة', labelEn: 'Qty Out', type: 'number' },
            { key: 'qty_in', labelAr: 'الكمية الداخلة', labelEn: 'Qty In', type: 'number' },
            { key: 'cost_price', labelAr: 'التكلفة', labelEn: 'Cost Price', type: 'number' },
            { key: 'remaining_stock', labelAr: 'الرصيد المتبقي للمنتج', labelEn: 'Remaining Stock', type: 'number' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' }
          ],
          rows: movementRows
        });

        // Compute Warnings
        const pinv = headerRows[0];
        const hasJournal = journalRows.length > 0;
        if (!hasJournal) {
          warningsList.push('تحذير: لا توجد قيود يومية مقابلة لهذه الفاتورة (Missing Journal Entry)');
        } else {
          let deb = 0; let cred = 0;
          journalRows.forEach((r: any) => { deb += Number(r.debit || 0); cred += Number(r.credit || 0); });
          if (Math.abs(deb - cred) > 0.01) {
            warningsList.push('تحذير: قيد اليومية غير متوازن محاسبياً (Unbalanced Journal)');
          }
        }
        const hasMovement = movementRows.length > 0;
        if (!hasMovement) {
          warningsList.push('تحذير: لا توجد حركة مخازن لهذه الفاتورة (Missing Stock Movement)');
        }
        if (pinv && Number(pinv.paid_amount) > Number(pinv.grand_total)) {
          warningsList.push('تحذير: تم سداد مبلغ زائد عن قيمة الفاتورة الكلية (Overpaid Invoice)');
        }

        // Document Chain
        chainData.push({ labelAr: 'سند استلام بضائع', labelEn: 'Goods Receipt', refNo: hasMovement ? movementRows[0].ref_no : 'N/A', exists: hasMovement });
        chainData.push({ labelAr: 'فاتورة مشتريات', labelEn: 'Purchase Invoice', refNo: key, exists: true });
        chainData.push({ labelAr: 'سند صرف مالي', labelEn: 'Payment Voucher', refNo: paymentRows.length > 0 ? paymentRows[0].ref_no : 'N/A', exists: paymentRows.length > 0 });
        chainData.push({ labelAr: 'قيد محاسبي تفصيلي', labelEn: 'Journal Entry', refNo: hasJournal ? journalRows[0].journal_id : 'N/A', exists: hasJournal });

        // Financial Impact
        impactData = {
          balanceBefore: pinv ? Number(pinv.grand_total) : 0,
          balanceAfter: pinv ? Number(pinv.remaining_amount) : 0,
          inventoryBefore: hasMovement ? Number(movementRows[0].remaining_stock) - Number(movementRows[0].qty_in) : 0,
          inventoryAfter: hasMovement ? Number(movementRows[0].remaining_stock) : 0,
          cogs: 0,
          revenue: 0,
          vat: pinv ? Number(pinv.tax) : 0
        };

        // Audit Trail
        auditData = {
          createdBy: pinv ? pinv.created_by || 'System' : 'System',
          createdAt: pinv ? pinv.created_at : null,
          updatedBy: pinv ? pinv.updated_by || 'None' : 'None',
          updatedAt: pinv ? pinv.updated_at : null,
          postedBy: pinv ? pinv.created_by || 'System' : 'System',
          postedAt: pinv ? pinv.created_at : null,
          status: pinv ? (pinv.remaining_amount === 0 ? 'Fully Paid / مسددة بالكامل' : pinv.paid_amount > 0 ? 'Partially Paid / مسددة جزئياً' : 'Unpaid / غير مسددة') : 'Draft',
          refNo: key,
          sourceModule: 'Purchases / المشتريات'
        };

      } else if (type === 'journal_entry') {
        // Section 1: Detailed lines
        const lineRows = await dbService.query<any>(
          `SELECT l.journal_id, e.entry_date, l.account_code, a.name_ar as account_name, l.notes, l.debit, l.credit
           FROM journal_entry_lines l
           INNER JOIN journal_entries e ON l.journal_id = e.journal_id
           INNER JOIN accounts a ON l.account_code = a.account_code
           WHERE l.journal_id = ? AND e.company_id = ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
           ORDER BY l.id ASC;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'تفاصيل القيد المحاسبي',
          titleEn: 'Journal Entry Lines',
          headers: [
            { key: 'journal_id', labelAr: 'رقم القيد', labelEn: 'Journal ID', type: 'text' },
            { key: 'entry_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
            { key: 'account_code', labelAr: 'كود الحساب', labelEn: 'Account Code', type: 'text' },
            { key: 'account_name', labelAr: 'اسم الحساب', labelEn: 'Account Name', type: 'text' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
            { key: 'debit', labelAr: 'مدين', labelEn: 'Debit', type: 'number' },
            { key: 'credit', labelAr: 'دائن', labelEn: 'Credit', type: 'number' }
          ],
          rows: lineRows
        });

        // Resolve linked document reference
        const entries = await dbService.query<any>(
          `SELECT ref_no, ref_type, created_by, created_at, updated_by, updated_at, authorized_operator FROM journal_entries WHERE journal_id = ? AND company_id = ? AND deleted_at IS NULL LIMIT 1;`,
          [key, companyId]
        );
        
        if (entries.length > 0 && entries[0].ref_no) {
          const refNo = entries[0].ref_no;

          // Check if refNo is a sales invoice
          const salesHeader = await dbService.query<any>(
            `SELECT s.invoice_no, s.invoice_date, c.name as customer_name, s.payment_type, s.currency, 
                    s.exchange_rate, s.subtotal, s.discount, s.tax, s.grand_total, s.paid_amount, 
                    s.remaining_amount, s.payment_status as status, s.notes, s.created_by
             FROM sales_invoices s
             LEFT JOIN customers c ON s.customer_id = c.id
             WHERE s.invoice_no = ? AND s.company_id = ? AND s.deleted_at IS NULL;`,
            [refNo, companyId]
          );

          if (salesHeader.length > 0) {
            // Push Sales Invoice Header
            sections.push({
              titleAr: 'بيانات فاتورة المبيعات المرتبطة',
              titleEn: 'Related Sales Invoice Details',
              headers: [
                { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No', type: 'text' },
                { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
                { key: 'customer_name', labelAr: 'العميل', labelEn: 'Customer', type: 'text' },
                { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type', type: 'text' },
                { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
                { key: 'grand_total', labelAr: 'المجموع النهائي', labelEn: 'Net Total', type: 'currency' },
                { key: 'paid_amount', labelAr: 'المدفوع', labelEn: 'Paid', type: 'number' },
                { key: 'remaining_amount', labelAr: 'المتبقي', labelEn: 'Remaining', type: 'number' },
                { key: 'status', labelAr: 'الحالة', labelEn: 'Status', type: 'text' }
              ],
              rows: salesHeader
            });

            // Push Sales Invoice Items
            const salesLines = await dbService.query<any>(
              `SELECT p.code as item_code, p.barcode, p.name_ar as item_name, i.quantity, p.base_unit as unit, 
                      i.unit_price, i.cost_price, (i.subtotal - (i.quantity * i.cost_price)) as profit, 
                      i.subtotal as line_total, i.batch_no, i.expiry_date
               FROM sales_invoice_items i
               INNER JOIN products p ON i.product_id = p.id
               WHERE i.invoice_no = ? AND i.deleted_at IS NULL;`,
              [refNo]
            );
            sections.push({
              titleAr: 'أصناف الفاتورة المرتبطة',
              titleEn: 'Related Invoice Lines',
              headers: [
                { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
                { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
                { key: 'quantity', labelAr: 'الكمية', labelEn: 'Qty', type: 'number' },
                { key: 'unit_price', labelAr: 'سعر الوحدة', labelEn: 'Unit Price', type: 'number' },
                { key: 'line_total', labelAr: 'الإجمالي', labelEn: 'Line Total', type: 'currency' }
              ],
              rows: salesLines
            });

            // Push Sales Invoice Payments
            const salesPayments = await dbService.query<any>(
              `SELECT ref_no, transaction_date, amount, currency, notes, created_by
               FROM cashbox_transactions
               WHERE invoice_no = ? AND company_id = ? AND deleted_at IS NULL;`,
              [refNo, companyId]
            );
            sections.push({
              titleAr: 'سندات الدفع الفاتورة',
              titleEn: 'Invoice Payments',
              headers: [
                { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Voucher No', type: 'text' },
                { key: 'transaction_date', labelAr: 'تاريخ السند', labelEn: 'Date', type: 'date' },
                { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' },
                { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' }
              ],
              rows: salesPayments
            });

            // Push Sales Invoice Inventory Movements
            const salesMovements = await dbService.query<any>(
              `SELECT m.ref_no, p.code as item_code, p.name_ar as item_name, m.movement_type, 
                      CASE WHEN m.movement_type = 'OUT' THEN m.quantity ELSE 0 END as qty_out,
                      CASE WHEN m.movement_type = 'IN' THEN m.quantity ELSE 0 END as qty_in,
                      m.cost_price, p.current_stock as remaining_stock, m.notes
               FROM inventory_movements m
               INNER JOIN products p ON m.product_id = p.id
               WHERE m.ref_no = ? AND m.company_id = ? AND m.deleted_at IS NULL;`,
              [refNo, companyId]
            );
            sections.push({
              titleAr: 'حركة المخازن للفاتورة المرتبطة',
              titleEn: 'Related Invoice Inventory Movements',
              headers: [
                { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
                { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
                { key: 'qty_out', labelAr: 'الكمية الخارجة', labelEn: 'Qty Out', type: 'number' },
                { key: 'qty_in', labelAr: 'الكمية الداخلة', labelEn: 'Qty In', type: 'number' },
                { key: 'cost_price', labelAr: 'التكلفة', labelEn: 'Cost Price', type: 'number' },
                { key: 'remaining_stock', labelAr: 'الرصيد المتبقي للمنتج', labelEn: 'Remaining Stock', type: 'number' }
              ],
              rows: salesMovements
            });
          }

          // Check if refNo is a purchase invoice
          const purchaseHeader = await dbService.query<any>(
            `SELECT p.invoice_no, p.invoice_date, s.name as supplier_name, p.payment_type, p.currency, 
                    p.exchange_rate, p.subtotal, p.discount, p.tax, p.grand_total, p.paid_amount, 
                    p.remaining_amount, p.payment_status as status, p.notes, p.created_by
             FROM purchase_invoices p
             LEFT JOIN suppliers s ON p.supplier_id = s.id
             WHERE p.invoice_no = ? AND p.company_id = ? AND p.deleted_at IS NULL;`,
            [refNo, companyId]
          );

          if (purchaseHeader.length > 0) {
            // Push Purchase Invoice Header
            sections.push({
              titleAr: 'بيانات فاتورة المشتريات المرتبطة',
              titleEn: 'Related Purchase Invoice Details',
              headers: [
                { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No', type: 'text' },
                { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
                { key: 'supplier_name', labelAr: 'المورد', labelEn: 'Supplier', type: 'text' },
                { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type', type: 'text' },
                { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
                { key: 'grand_total', labelAr: 'المجموع النهائي', labelEn: 'Net Total', type: 'currency' },
                { key: 'paid_amount', labelAr: 'المدفوع', labelEn: 'Paid', type: 'number' },
                { key: 'remaining_amount', labelAr: 'المتبقي', labelEn: 'Remaining', type: 'number' },
                { key: 'status', labelAr: 'الحالة', labelEn: 'Status', type: 'text' }
              ],
              rows: purchaseHeader
            });

            // Push Purchase Invoice Items
            const purchaseLines = await dbService.query<any>(
              `SELECT pr.code as item_code, pr.barcode, pr.name_ar as item_name, i.quantity, pr.base_unit as unit, 
                      i.unit_price, i.cost_price, i.subtotal as line_total, i.batch_no, i.expiry_date
               FROM purchase_invoice_items i
               INNER JOIN products pr ON i.product_id = pr.id
               WHERE i.invoice_no = ? AND i.deleted_at IS NULL;`,
              [refNo]
            );
            sections.push({
              titleAr: 'أصناف فاتورة المشتريات المرتبطة',
              titleEn: 'Related Purchase Invoice Lines',
              headers: [
                { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
                { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
                { key: 'quantity', labelAr: 'الكمية', labelEn: 'Qty', type: 'number' },
                { key: 'unit_price', labelAr: 'سعر الوحدة', labelEn: 'Unit Price', type: 'number' },
                { key: 'line_total', labelAr: 'الإجمالي', labelEn: 'Line Total', type: 'currency' }
              ],
              rows: purchaseLines
            });

            // Push Purchase Invoice Payments
            const purchasePayments = await dbService.query<any>(
              `SELECT ref_no, transaction_date, amount, currency, notes, created_by
               FROM cashbox_transactions
               WHERE invoice_no = ? AND company_id = ? AND deleted_at IS NULL;`,
              [refNo, companyId]
            );
            sections.push({
              titleAr: 'سندات الدفع الفاتورة',
              titleEn: 'Invoice Payments',
              headers: [
                { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Voucher No', type: 'text' },
                { key: 'transaction_date', labelAr: 'تاريخ السند', labelEn: 'Date', type: 'date' },
                { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' },
                { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' }
              ],
              rows: purchasePayments
            });

            // Push Purchase Invoice Inventory Movements
            const purchaseMovements = await dbService.query<any>(
              `SELECT m.ref_no, p.code as item_code, p.name_ar as item_name, m.movement_type, 
                      CASE WHEN m.movement_type = 'OUT' THEN m.quantity ELSE 0 END as qty_out,
                      CASE WHEN m.movement_type = 'IN' THEN m.quantity ELSE 0 END as qty_in,
                      m.cost_price, p.current_stock as remaining_stock, m.notes
               FROM inventory_movements m
               INNER JOIN products p ON m.product_id = p.id
               WHERE m.ref_no = ? AND m.company_id = ? AND m.deleted_at IS NULL;`,
              [refNo, companyId]
            );
            sections.push({
              titleAr: 'حركة المخازن للفاتورة المرتبطة',
              titleEn: 'Related Invoice Inventory Movements',
              headers: [
                { key: 'item_code', labelAr: 'كود الصنف', labelEn: 'Item Code', type: 'text' },
                { key: 'item_name', labelAr: 'اسم الصنف', labelEn: 'Item Name', type: 'text' },
                { key: 'qty_out', labelAr: 'الكمية الخارجة', labelEn: 'Qty Out', type: 'number' },
                { key: 'qty_in', labelAr: 'الكمية الداخلة', labelEn: 'Qty In', type: 'number' },
                { key: 'cost_price', labelAr: 'التكلفة', labelEn: 'Cost Price', type: 'number' },
                { key: 'remaining_stock', labelAr: 'الرصيد المتبقي للمنتج', labelEn: 'Remaining Stock', type: 'number' }
              ],
              rows: purchaseMovements
            });
          }

          // Check if refNo is a cashbox transaction
          const cashboxVoucher = await dbService.query<any>(
            `SELECT ref_no, transaction_date, account_code, party_type, amount, transaction_type, 
                    invoice_no, notes, currency, exchange_rate, created_by
             FROM cashbox_transactions
             WHERE ref_no = ? AND company_id = ? AND deleted_at IS NULL;`,
            [refNo, companyId]
          );

          if (cashboxVoucher.length > 0) {
            sections.push({
              titleAr: 'سند الصندوق المرتبط',
              titleEn: 'Related Cashbox Voucher',
              headers: [
                { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Voucher No', type: 'text' },
                { key: 'transaction_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
                { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' },
                { key: 'transaction_type', labelAr: 'نوع السند', labelEn: 'Voucher Type', type: 'text' },
                { key: 'invoice_no', labelAr: 'الفاتورة المرتبطة', labelEn: 'Invoice Ref', type: 'text' },
                { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' }
              ],
              rows: cashboxVoucher
            });
          }
        }

        // Warnings
        const jv = entries[0];
        let totalDebit = 0; let totalCredit = 0;
        lineRows.forEach((r: any) => { totalDebit += Number(r.debit || 0); totalCredit += Number(r.credit || 0); });
        if (Math.abs(totalDebit - totalCredit) > 0.01) {
          warningsList.push('تحذير: قيد اليومية غير متوازن محاسبياً (Unbalanced Journal)');
        }

        // Document Chain
        if (jv && jv.ref_no) {
          chainData.push({ labelAr: 'سند المصدر المرتبط', labelEn: 'Linked Source Doc', refNo: jv.ref_no, exists: true });
        }
        chainData.push({ labelAr: 'قيد اليومية التفصيلي', labelEn: 'Journal Entry', refNo: key, exists: true });

        // Financial Impact
        impactData = {
          balanceBefore: totalDebit,
          balanceAfter: totalCredit,
          cogs: 0,
          revenue: 0,
          vat: 0
        };

        // Audit Trail
        auditData = {
          createdBy: jv ? jv.created_by || 'System' : 'System',
          createdAt: jv ? jv.created_at : null,
          updatedBy: jv ? jv.updated_by || 'None' : 'None',
          updatedAt: jv ? jv.updated_at : null,
          postedBy: jv ? jv.authorized_operator || jv.created_by || 'System' : 'System',
          postedAt: jv ? jv.created_at : null,
          status: 'Posted / مرحل',
          refNo: key,
          sourceModule: 'General Ledger / الدفتر العام'
        };

      } else if (type === 'cashbox_transaction') {
        // Section 1: Voucher detail
        const details = await dbService.query<any>(
          `SELECT ref_no, transaction_date, account_code, party_type, amount, transaction_type, 
                  invoice_no, notes, currency, exchange_rate, created_by, created_at, updated_at, updated_by
           FROM cashbox_transactions
           WHERE ref_no = ? AND company_id = ? AND deleted_at IS NULL;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'تفاصيل حركة النقدية',
          titleEn: 'Voucher Details',
          headers: [
            { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Voucher No', type: 'text' },
            { key: 'transaction_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
            { key: 'account_code', labelAr: 'الحساب الرئيسي', labelEn: 'Ledger Account', type: 'text' },
            { key: 'party_type', labelAr: 'الجهة المستلمة/الدافعة', labelEn: 'Party Type', type: 'text' },
            { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', type: 'currency' },
            { key: 'transaction_type', labelAr: 'نوع السند', labelEn: 'Voucher Type', type: 'text' },
            { key: 'invoice_no', labelAr: 'الفاتورة المرتبطة', labelEn: 'Invoice Ref', type: 'text' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
            { key: 'currency', labelAr: 'العملة', labelEn: 'Currency', type: 'text' },
            { key: 'exchange_rate', labelAr: 'سعر الصرف', labelEn: 'Rate', type: 'number' },
            { key: 'created_by', labelAr: 'المستخدم', labelEn: 'Created By', type: 'text' }
          ],
          rows: details
        });

        // Section 1.5: Applied Invoices
        const voucher = details[0];
        let appliedRows: any[] = [];
        if (voucher) {
          if (voucher.transaction_type === 'Receipt' && voucher.invoice_no) {
            appliedRows = await dbService.query<any>(
              `SELECT invoice_no, grand_total, paid_amount, remaining_amount, payment_status
               FROM sales_invoices
               WHERE invoice_no = ? AND company_id = ? AND deleted_at IS NULL;`,
              [voucher.invoice_no, companyId]
            );
          } else if (voucher.transaction_type === 'Payment' && voucher.invoice_no) {
            appliedRows = await dbService.query<any>(
              `SELECT invoice_no, grand_total, paid_amount, remaining_amount, payment_status
               FROM purchase_invoices
               WHERE invoice_no = ? AND company_id = ? AND deleted_at IS NULL;`,
              [voucher.invoice_no, companyId]
            );
          }
        }
        sections.push({
          titleAr: 'الفواتير المسددة',
          titleEn: 'Applied Invoices',
          headers: [
            { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No', type: 'text' },
            { key: 'grand_total', labelAr: 'قيمة الفاتورة', labelEn: 'Net Total', type: 'currency' },
            { key: 'paid_amount', labelAr: 'المدفوع', labelEn: 'Paid', type: 'number' },
            { key: 'remaining_amount', labelAr: 'المتبقي', labelEn: 'Remaining', type: 'number' },
            { key: 'payment_status', labelAr: 'حالة السداد', labelEn: 'Payment Status', type: 'text' }
          ],
          rows: appliedRows
        });


        // Section 2: Journal impact
        const journalRows = await dbService.query<any>(
          `SELECT l.journal_id, e.entry_date, l.account_code, a.name_ar as account_name, l.notes, l.debit, l.credit
           FROM journal_entry_lines l
           INNER JOIN journal_entries e ON l.journal_id = e.journal_id
           INNER JOIN accounts a ON l.account_code = a.account_code
           WHERE e.ref_no = ? AND e.company_id = ? AND e.deleted_at IS NULL AND l.deleted_at IS NULL
           ORDER BY l.id ASC;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'الأثر المحاسبي والقيود',
          titleEn: 'Journal Entry Impact',
          headers: [
            { key: 'journal_id', labelAr: 'رقم القيد', labelEn: 'Journal ID', type: 'text' },
            { key: 'entry_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
            { key: 'account_code', labelAr: 'كود الحساب', labelEn: 'Account Code', type: 'text' },
            { key: 'account_name', labelAr: 'اسم الحساب', labelEn: 'Account Name', type: 'text' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
            { key: 'debit', labelAr: 'مدين', labelEn: 'Debit', type: 'number' },
            { key: 'credit', labelAr: 'دائن', labelEn: 'Credit', type: 'number' }
          ],
          rows: journalRows
        });

        // Warnings
        const hasJournal = journalRows.length > 0;
        if (!hasJournal) {
          warningsList.push('تحذير: السند ليس له قيد محاسبي توليدي (No Journal Entry)');
        }
        if (voucher && !voucher.invoice_no) {
          warningsList.push('تحذير: هذا السند غير مخصص لأي فاتورة (Unallocated Voucher)');
        }

        // Document Chain
        if (voucher && voucher.invoice_no) {
          chainData.push({ labelAr: voucher.transaction_type === 'Receipt' ? 'فاتورة مبيعات مرتبطة' : 'فاتورة مشتريات مرتبطة', labelEn: 'Linked Invoice', refNo: voucher.invoice_no, exists: true });
        }
        chainData.push({ labelAr: voucher?.transaction_type === 'Receipt' ? 'سند قبض مالي' : 'سند صرف مالي', labelEn: voucher?.transaction_type === 'Receipt' ? 'Receipt Voucher' : 'Payment Voucher', refNo: key, exists: true });
        chainData.push({ labelAr: 'قيد محاسبي تفصيلي', labelEn: 'Journal Entry', refNo: hasJournal ? journalRows[0].journal_id : 'N/A', exists: hasJournal });

        // Financial Impact
        impactData = {
          balanceBefore: voucher ? Number(voucher.amount) : 0,
          balanceAfter: 0,
          cogs: 0,
          revenue: 0,
          vat: 0
        };

        // Audit Trail
        auditData = {
          createdBy: voucher ? voucher.created_by || 'System' : 'System',
          createdAt: voucher ? voucher.created_at : null,
          updatedBy: voucher ? voucher.updated_by || 'None' : 'None',
          updatedAt: voucher ? voucher.updated_at : null,
          postedBy: voucher ? voucher.created_by || 'System' : 'System',
          postedAt: voucher ? voucher.created_at : null,
          status: voucher?.invoice_no ? 'Fully Allocated / مخصص بالكامل' : 'Unallocated / غير مخصص',
          refNo: key,
          sourceModule: 'Treasury & Cashbox / الخزينة والصندوق'
        };

      } else if (type === 'account') {
        // Section 1: Opening balance & general card details
        const info = await dbService.query<any>(
          `SELECT account_code, name_ar, nature, opening_balance, current_balance, notes
           FROM accounts
           WHERE account_code = ? AND company_id = ? AND deleted_at IS NULL;`,
          [key, companyId]
        );
        sections.push({
          titleAr: 'بطاقة الحساب والرصيد الافتتاحي',
          titleEn: 'Account Information',
          headers: [
            { key: 'account_code', labelAr: 'كود الحساب', labelEn: 'Account Code', type: 'text' },
            { key: 'name_ar', labelAr: 'الاسم العربي', labelEn: 'Arabic Name', type: 'text' },
            { key: 'nature', labelAr: 'الطبيعة', labelEn: 'Nature', type: 'text' },
            { key: 'opening_balance', labelAr: 'الرصيد الافتتاحي', labelEn: 'Opening Bal', type: 'number' },
            { key: 'current_balance', labelAr: 'الرصيد الجاري', labelEn: 'Current Bal', type: 'currency' },
            { key: 'notes', labelAr: 'البيان / ملاحظات', labelEn: 'Notes', type: 'text' }
          ],
          rows: info
        });

        // Section 2: Ledger Movements in Date Range
        const startD = filters.startDate || '1970-01-01';
        const endD = filters.endDate || '2099-12-31';
        const movements = await dbService.query<any>(
          `SELECT l.journal_id, e.entry_date, e.ref_type, e.ref_no, l.notes, l.debit, l.credit
           FROM journal_entry_lines l
           INNER JOIN journal_entries e ON l.journal_id = e.journal_id
           WHERE l.account_code = ? AND e.company_id = ? AND e.entry_date BETWEEN ? AND ? 
             AND e.deleted_at IS NULL AND l.deleted_at IS NULL
           ORDER BY e.entry_date ASC, l.journal_id ASC, l.id ASC;`,
          [key, companyId, startD, endD]
        );
        sections.push({
          titleAr: 'حركات دفتر الأستاذ التفصيلية',
          titleEn: 'Ledger Movements',
          headers: [
            { key: 'journal_id', labelAr: 'رقم القيد', labelEn: 'Journal ID', type: 'text' },
            { key: 'entry_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
            { key: 'ref_type', labelAr: 'المرجع', labelEn: 'Ref Type', type: 'text' },
            { key: 'ref_no', labelAr: 'رقم المرجع', labelEn: 'Ref No', type: 'text' },
            { key: 'notes', labelAr: 'البيان', labelEn: 'Notes', type: 'text' },
            { key: 'debit', labelAr: 'مدين', labelEn: 'Debit', type: 'number' },
            { key: 'credit', labelAr: 'دائن', labelEn: 'Credit', type: 'number' }
          ],
          rows: movements
        });

      } else if (type === 'product') {
        // Section 1: Card movements
        const startD = filters.startDate || '1970-01-01';
        const endD = filters.endDate || '2099-12-31';
        const movements = await dbService.query<any>(
          `SELECT ref_no, movement_type, movement_date, quantity, cost_price, sales_price, 
                  batch_no, expiry_date, notes
           FROM inventory_movements
           WHERE product_id = (SELECT id FROM products WHERE (code = ? OR id::text = ?) AND company_id = ? AND deleted_at IS NULL LIMIT 1)
             AND company_id = ? AND movement_date BETWEEN ? AND ? AND deleted_at IS NULL
           ORDER BY movement_date ASC, id ASC;`,
          [key, key, companyId, companyId, startD, endD]
        );
        sections.push({
          titleAr: 'بطاقة حركة الصنف المخزنية',
          titleEn: 'Stock Ledger Movements',
          headers: [
            { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Ref No', type: 'text' },
            { key: 'movement_type', labelAr: 'نوع الحركة', labelEn: 'Type', type: 'text' },
            { key: 'movement_date', labelAr: 'تاريخ الحركة', labelEn: 'Date', type: 'date' },
            { key: 'quantity', labelAr: 'الكمية', labelEn: 'Quantity', type: 'number' },
            { key: 'cost_price', labelAr: 'تكلفة الوحدة', labelEn: 'Cost Price', type: 'number' },
            { key: 'sales_price', labelAr: 'سعر البيع', labelEn: 'Sales Price', type: 'number' },
            { key: 'batch_no', labelAr: 'رقم التشغيلة', labelEn: 'Batch No', type: 'text' },
            { key: 'expiry_date', labelAr: 'تاريخ الانتهاء', labelEn: 'Expiry', type: 'date' },
            { key: 'notes', labelAr: 'ملاحظات الحركة', labelEn: 'Notes', type: 'text' }
          ],
          rows: movements
        });
      }

      result[key] = {
        sections,
        audit: auditData,
        warnings: warningsList,
        documentChain: chainData,
        financialImpact: impactData
      };
    }

    return result;
  }
}
