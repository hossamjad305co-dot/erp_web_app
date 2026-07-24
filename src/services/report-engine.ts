import { dbService } from './db';

export interface ReportFilterParams {
  startDate?: string;
  endDate?: string;
  accountCode?: string;
  customerId?: number;
  supplierId?: number;
  productId?: number;
  username?: string;
  movementType?: string;
}

export interface ReportHeader {
  key: string;
  labelAr: string;
  labelEn: string;
  type?: 'text' | 'number' | 'date' | 'currency';
}

export interface ReportOutput {
  titleAr: string;
  titleEn: string;
  headers: ReportHeader[];
  rows: any[];
  summary: Record<string, any>;
}

export class ReportEngine {
  static async compileReport(companyId: number, reportType: string, params: ReportFilterParams): Promise<ReportOutput> {
    await dbService.initialize();

    const start = params.startDate ? `${params.startDate} 00:00:00` : '1970-01-01 00:00:00';
    const end = params.endDate ? `${params.endDate} 23:59:59` : '2099-12-31 23:59:59';

    switch (reportType) {
      case 'sales':
        return this.getSalesReport(companyId, start, end, params.customerId);
      case 'purchase':
        return this.getPurchaseReport(companyId, start, end, params.supplierId);
      case 'inventory':
        return this.getInventoryReport(companyId);
      case 'customer_statement':
        return this.getCustomerStatement(companyId, params.customerId || 0, start, end);
      case 'supplier_statement':
        return this.getSupplierStatement(companyId, params.supplierId || 0, start, end);
      case 'cashbox':
        return this.getCashboxReport(companyId, start, end);
      case 'expenses':
        return this.getExpensesReport(companyId, start, end, params.accountCode);
      case 'general_ledger':
        return this.getGeneralLedgerReport(companyId, start, end, params.accountCode);
      case 'trial_balance':
        return this.getTrialBalance(companyId);
      case 'profit_loss':
        return this.getProfitLoss(companyId, start, end);
      case 'balance_sheet':
        return this.getBalanceSheet(companyId);
      case 'low_stock':
        return this.getLowStockReport(companyId);
      case 'best_selling':
        return this.getBestSellingProducts(companyId, start, end);
      case 'profit_by_product':
        return this.getProfitByProduct(companyId, start, end);
      case 'sales_by_user':
        return this.getSalesByUser(companyId, start, end);
      case 'stock_card':
        return this.getProductStockCard(companyId, params.productId || 0, start, end, params);
      case 'fixed_assets':
        return this.getFixedAssetsReport(companyId);
      case 'waste':
        return this.getWasteReport(companyId, start, end);
      case 'dashboard_kpis':
        return this.getDashboardKpisReport(companyId);
      case 'sales_dashboard':
        return this.getSalesDashboardReport(companyId);
      case 'chart_data':
        return this.getChartDataReport(companyId, params);
      case 'sales_returns':
        return this.getSalesReturnsReport(companyId, start, end);
      case 'purchase_returns':
        return this.getPurchaseReturnsReport(companyId, start, end);
      case 'customer_debts':
        return this.getCustomerDebtsReport(companyId);
      case 'supplier_debts':
        return this.getSupplierDebtsReport(companyId);

      // Phase 10 CRM & Sales Reports
      case 'crm_pipeline_by_stage':
        return this.getCrmPipelineByStageReport(companyId);
      case 'opportunity_forecast':
        return this.getOpportunityForecastReport(companyId);
      case 'lead_conversion_summary':
        return this.getLeadConversionSummaryReport(companyId);
      case 'won_lost_opportunities':
        return this.getWonLostOpportunitiesReport(companyId);
      case 'sales_activities_by_owner':
        return this.getSalesActivitiesByOwnerReport(companyId);
      case 'followup_overdue_tasks':
        return this.getFollowupOverdueTasksReport(companyId);
      case 'crm_quote_conversion':
        return this.getCrmQuoteConversionReport(companyId);
      case 'customer_360_summary':
        return this.getCustomer360SummaryReport(companyId, params.customerId || 0);
      case 'estimates_progress_invoicing':
        return this.getEstimatesProgressInvoicingReport(companyId);
      case 'customer_contact_list':
        return this.getCustomerContactListReport(companyId);
      case 'sales_by_customer_summary':
        return this.getSalesByCustomerSummaryReport(companyId, start, end);
      case 'deposit_detail':
        return this.getDepositDetailReport(companyId, start, end);
      case 'estimates_by_customer':
        return this.getEstimatesByCustomerReport(companyId, start, end);
      case 'product_service_list':
        return this.getProductServiceListReport(companyId);
      case 'sales_by_product_summary':
        return this.getSalesByProductSummaryReport(companyId, start, end);
      case 'transactions_by_tag_group':
        return this.getTransactionsByTagGroupReport(companyId);
      case 'sales_by_customer_detailed':
        return this.getSalesByCustomerDetailedReport(companyId, start, end);
      case 'sales_by_item_detailed':
        return this.getSalesByItemDetailedReport(companyId, start, end);
      case 'sales_by_salesperson':
        return this.getSalesBySalespersonReport(companyId, start, end);
      case 'sales_summary_overall':
        return this.getSalesSummaryOverallReport(companyId, start, end);
      case 'profit_by_item':
        return this.getProfitByItemReport(companyId, start, end);

      default:
        throw new Error(`Report type '${reportType}' is not supported.`);
    }
  }

  // 1. Sales Report
  private static async getSalesReport(companyId: number, start: string, end: string, customerId?: number): Promise<ReportOutput> {
    let sql = `
      SELECT s.invoice_no, s.invoice_date, c.name as customer_name, s.payment_type, 
             s.currency, s.exchange_rate, s.grand_total, s.paid_amount, s.remaining_amount, 
             s.created_by, (s.grand_total * s.exchange_rate) as grand_total_ils,
             (s.paid_amount * s.exchange_rate) as paid_amount_ils,
             (s.remaining_amount * s.exchange_rate) as remaining_amount_ils
      FROM sales_invoices s 
      LEFT JOIN customers c ON s.customer_id = c.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
    `;
    const queryParams: any[] = [companyId, start, end];
    if (customerId) {
      sql += ` AND s.customer_id = ?`;
      queryParams.push(customerId);
    }
    sql += ` ORDER BY s.invoice_date DESC`;

    const rows = await dbService.query<any>(sql, queryParams);
    
    let totalILS = 0;
    let totalPaidILS = 0;
    let totalRemainingILS = 0;
    for (const r of rows) {
      totalILS += Number(r.grand_total_ils || 0);
      totalPaidILS += Number(r.paid_amount_ils || 0);
      totalRemainingILS += Number(r.remaining_amount_ils || 0);
    }

    return {
      titleAr: 'تقرير المبيعات التفصيلي',
      titleEn: 'Detailed Sales Report',
      headers: [
        { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No' },
        { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'customer_name', labelAr: 'العميل', labelEn: 'Customer' },
        { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type' },
        { key: 'currency', labelAr: 'العملة', labelEn: 'Currency' },
        { key: 'grand_total', labelAr: 'المجموع الأصلي', labelEn: 'Original Total', type: 'number' },
        { key: 'grand_total_ils', labelAr: 'المجموع بالشيكل', labelEn: 'Total (ILS)', type: 'currency' },
        { key: 'paid_amount', labelAr: 'المدفوع الأصلي', labelEn: 'Original Paid', type: 'number' },
        { key: 'paid_amount_ils', labelAr: 'المدفوع (شيكل)', labelEn: 'Paid (ILS)', type: 'currency' },
        { key: 'remaining_amount', labelAr: 'المتبقي الأصلي', labelEn: 'Original Remaining', type: 'number' },
        { key: 'remaining_amount_ils', labelAr: 'المتبقي (شيكل)', labelEn: 'Remaining (ILS)', type: 'currency' },
        { key: 'created_by', labelAr: 'الموظف', labelEn: 'User' }
      ],
      rows,
      summary: { totalILS, totalPaidILS, totalRemainingILS }
    };
  }

  // 2. Purchase Report
  private static async getPurchaseReport(companyId: number, start: string, end: string, supplierId?: number): Promise<ReportOutput> {
    let sql = `
      SELECT p.invoice_no, p.invoice_date, s.name as supplier_name, p.payment_type, 
             p.currency, p.exchange_rate, p.grand_total, p.paid_amount, p.remaining_amount, 
             p.created_by, (p.grand_total * p.exchange_rate) as grand_total_ils
      FROM purchase_invoices p 
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.company_id = ? AND p.invoice_date BETWEEN ? AND ? AND p.deleted_at IS NULL
    `;
    const queryParams: any[] = [companyId, start, end];
    if (supplierId) {
      sql += ` AND p.supplier_id = ?`;
      queryParams.push(supplierId);
    }
    sql += ` ORDER BY p.invoice_date DESC`;

    const rows = await dbService.query<any>(sql, queryParams);
    
    let totalILS = 0;
    for (const r of rows) {
      totalILS += r.grand_total_ils || 0;
    }

    return {
      titleAr: 'تقرير المشتريات التفصيلي',
      titleEn: 'Detailed Purchase Report',
      headers: [
        { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No' },
        { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'supplier_name', labelAr: 'المورد', labelEn: 'Supplier' },
        { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type' },
        { key: 'currency', labelAr: 'العملة', labelEn: 'Currency' },
        { key: 'grand_total', labelAr: 'المجموع الأصلي', labelEn: 'Original Total', type: 'number' },
        { key: 'grand_total_ils', labelAr: 'المجموع بالشيكل', labelEn: 'Total (ILS)', type: 'currency' },
        { key: 'paid_amount', labelAr: 'المدفوع', labelEn: 'Paid', type: 'number' },
        { key: 'remaining_amount', labelAr: 'المتبقي', labelEn: 'Remaining', type: 'number' },
        { key: 'created_by', labelAr: 'الموظف', labelEn: 'User' }
      ],
      rows,
      summary: { totalILS }
    };
  }

  // 3. Inventory Valuation Report
  private static async getInventoryReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT code, barcode, name_ar, name_en, category, base_unit, 
             purchase_price, retail_price, current_stock,
             (purchase_price * current_stock) as valuation_cost_ils,
             (retail_price * current_stock) as valuation_retail_ils
      FROM products
      WHERE company_id = ? AND deleted_at IS NULL
      ORDER BY code
    `;

    const rows = await dbService.query<any>(sql, [companyId]);
    
    let totalCostValuation = 0;
    let totalItemsStock = 0;
    for (const r of rows) {
      totalCostValuation += r.valuation_cost_ils || 0;
      totalItemsStock += r.current_stock || 0;
    }

    return {
      titleAr: 'تقرير تقييم المخزون العام',
      titleEn: 'General Inventory Valuation Report',
      headers: [
        { key: 'code', labelAr: 'رمز المنتج', labelEn: 'Product Code' },
        { key: 'barcode', labelAr: 'الباركود', labelEn: 'Barcode' },
        { key: 'name_ar', labelAr: 'الاسم (عربي)', labelEn: 'Name (AR)' },
        { key: 'name_en', labelAr: 'الاسم (إنجليزي)', labelEn: 'Name (EN)' },
        { key: 'category', labelAr: 'الفئة', labelEn: 'Category' },
        { key: 'base_unit', labelAr: 'الوحدة الأساسية', labelEn: 'UoM' },
        { key: 'purchase_price', labelAr: 'تكلفة الشراء', labelEn: 'Cost Price', type: 'number' },
        { key: 'retail_price', labelAr: 'سعر البيع', labelEn: 'Retail Price', type: 'number' },
        { key: 'current_stock', labelAr: 'الكمية المتوفرة', labelEn: 'Stock Level', type: 'number' },
        { key: 'valuation_cost_ils', labelAr: 'قيمة المخزون (بالتكلفة)', labelEn: 'Valuation (Cost ILS)', type: 'currency' }
      ],
      rows,
      summary: { totalCostValuation, totalItemsStock }
    };
  }

  // 4. Customer Statement
  private static async getCustomerStatement(companyId: number, customerId: number, start: string, end: string): Promise<ReportOutput> {
    // 1. Get customer info
    const customer = await dbService.query<any>(
      `SELECT name, opening_balance, code FROM customers WHERE id = ? AND company_id = ?`,
      [customerId, companyId]
    );

    if (customer.length === 0) {
      return {
        titleAr: 'كشف حساب عميل',
        titleEn: 'Customer Account Statement',
        headers: [],
        rows: [],
        summary: { openingBalance: 0, endingBalance: 0 }
      };
    }

    const { name, opening_balance, code } = customer[0];

    // 2. Fetch credit sales invoices and receipt vouchers
    const invoices = await dbService.query<any>(
      `SELECT invoice_date as op_date, 'Credit Sale / فاتورة بيع آجل' as op_type, invoice_no as ref_no, 
              (grand_total * exchange_rate) as debit, (paid_amount * exchange_rate) as credit, notes 
       FROM sales_invoices 
       WHERE company_id = ? AND customer_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL`,
      [companyId, customerId, start, end]
    );

    const receipts = await dbService.query<any>(
      `SELECT transaction_date as op_date, 'Receipt Voucher / سند قبض' as op_type, ref_no, 
              0.0 as debit, (amount * exchange_rate) as credit, notes 
       FROM cashbox_transactions 
       WHERE company_id = ? AND party_type = 'Customer' AND party_id = ? AND transaction_type = 'Receipt'
       AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL`,
      [companyId, customerId, start, end]
    );

    // Merge and sort chronologically
    const allOps = [...invoices, ...receipts].sort((a, b) => new Date(a.op_date).getTime() - new Date(b.op_date).getTime());

    // Compute cumulative balance
    let currentBal = opening_balance;
    const finalRows = allOps.map((op) => {
      currentBal = currentBal + op.debit - op.credit;
      return {
        ...op,
        op_date: new Date(op.op_date).toISOString().split('T')[0],
        balance: currentBal
      };
    });

    return {
      titleAr: `كشف حساب العميل: ${name} (${code})`,
      titleEn: `Account Statement for Customer: ${name} (${code})`,
      headers: [
        { key: 'op_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'op_type', labelAr: 'نوع العملية', labelEn: 'Operation Type' },
        { key: 'ref_no', labelAr: 'المرجع', labelEn: 'Reference' },
        { key: 'debit', labelAr: 'مدين (+)', labelEn: 'Debit (+)', type: 'number' },
        { key: 'credit', labelAr: 'دائن (-)', labelEn: 'Credit (-)', type: 'number' },
        { key: 'balance', labelAr: 'الرصيد التراكمي', labelEn: 'Cumulative Balance', type: 'currency' },
        { key: 'notes', labelAr: 'البيان', labelEn: 'Notes' }
      ],
      rows: finalRows,
      summary: { openingBalance: opening_balance, endingBalance: currentBal }
    };
  }

  // 5. Supplier Statement
  private static async getSupplierStatement(companyId: number, supplierId: number, start: string, end: string): Promise<ReportOutput> {
    const supplier = await dbService.query<any>(
      `SELECT name, opening_balance, code FROM suppliers WHERE id = ? AND company_id = ?`,
      [supplierId, companyId]
    );

    if (supplier.length === 0) {
      return {
        titleAr: 'كشف حساب مورد',
        titleEn: 'Supplier Account Statement',
        headers: [],
        rows: [],
        summary: { openingBalance: 0, endingBalance: 0 }
      };
    }

    const { name, opening_balance, code } = supplier[0];

    const invoices = await dbService.query<any>(
      `SELECT invoice_date as op_date, 'Purchase / فاتورة مشتريات' as op_type, invoice_no as ref_no, 
              (grand_total * exchange_rate) as credit, (paid_amount * exchange_rate) as debit, notes 
       FROM purchase_invoices 
       WHERE company_id = ? AND supplier_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL`,
      [companyId, supplierId, start, end]
    );

    const payments = await dbService.query<any>(
      `SELECT transaction_date as op_date, 'Payment Voucher / سند صرف' as op_type, ref_no, 
              (amount * exchange_rate) as debit, 0.0 as credit, notes 
       FROM cashbox_transactions 
       WHERE company_id = ? AND party_type = 'Supplier' AND party_id = ? AND transaction_type = 'Payment'
       AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL`,
      [companyId, supplierId, start, end]
    );

    const allOps = [...invoices, ...payments].sort((a, b) => new Date(a.op_date).getTime() - new Date(b.op_date).getTime());

    let currentBal = opening_balance;
    const finalRows = allOps.map((op) => {
      currentBal = currentBal + op.credit - op.debit;
      return {
        ...op,
        op_date: new Date(op.op_date).toISOString().split('T')[0],
        balance: currentBal
      };
    });

    return {
      titleAr: `كشف حساب المورد: ${name} (${code})`,
      titleEn: `Account Statement for Supplier: ${name} (${code})`,
      headers: [
        { key: 'op_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'op_type', labelAr: 'نوع العملية', labelEn: 'Operation Type' },
        { key: 'ref_no', labelAr: 'المرجع', labelEn: 'Reference' },
        { key: 'credit', labelAr: 'دائن (+)', labelEn: 'Credit (+)', type: 'number' },
        { key: 'debit', labelAr: 'مدين (-)', labelEn: 'Debit (-)', type: 'number' },
        { key: 'balance', labelAr: 'الرصيد التراكمي', labelEn: 'Cumulative Balance', type: 'currency' },
        { key: 'notes', labelAr: 'البيان', labelEn: 'Notes' }
      ],
      rows: finalRows,
      summary: { openingBalance: opening_balance, endingBalance: currentBal }
    };
  }

  // 6. Cashbox Report
  private static async getCashboxReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT ref_no, transaction_date, transaction_type, notes, currency, amount, exchange_rate,
             (amount * exchange_rate) as amount_ils, created_by
      FROM cashbox_transactions
      WHERE company_id = ? AND transaction_date BETWEEN ? AND ? AND deleted_at IS NULL
      ORDER BY transaction_date DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    
    let totalReceived = 0;
    let totalPaid = 0;
    for (const r of rows) {
      if (r.transaction_type === 'Receipt') {
        totalReceived += r.amount_ils || 0;
      } else {
        totalPaid += r.amount_ils || 0;
      }
    }

    return {
      titleAr: 'تقرير حركة الصندوق',
      titleEn: 'Cashbox Transactions Report',
      headers: [
        { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Voucher No' },
        { key: 'transaction_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'transaction_type', labelAr: 'نوع الحركة', labelEn: 'Type' },
        { key: 'currency', labelAr: 'العملة', labelEn: 'Currency' },
        { key: 'amount', labelAr: 'المبلغ الأصلي', labelEn: 'Original Amount', type: 'number' },
        { key: 'amount_ils', labelAr: 'المبلغ بالشيكل', labelEn: 'Amount (ILS)', type: 'currency' },
        { key: 'notes', labelAr: 'البيان', labelEn: 'Notes' },
        { key: 'created_by', labelAr: 'بواسطة', labelEn: 'User' }
      ],
      rows,
      summary: { totalReceived, totalPaid, netFlow: totalReceived - totalPaid }
    };
  }

  // 7. Expenses Report
  private static async getExpensesReport(companyId: number, start: string, end: string, accountCode?: string): Promise<ReportOutput> {
    let sql = `
      SELECT e.voucher_no, e.expense_date, e.account_code, a.name_ar as account_name, e.amount, e.notes, e.created_by
      FROM expenses e
      INNER JOIN accounts a ON e.account_code = a.account_code
      WHERE e.company_id = ? AND e.expense_date BETWEEN ? AND ? AND e.deleted_at IS NULL
    `;
    const queryParams: any[] = [companyId, start, end];
    if (accountCode) {
      sql += ` AND e.account_code = ?`;
      queryParams.push(accountCode);
    }
    sql += ` ORDER BY e.expense_date DESC`;

    const rows = await dbService.query<any>(sql, queryParams);
    
    let totalExpenses = 0;
    for (const r of rows) {
      totalExpenses += r.amount || 0;
    }

    return {
      titleAr: 'تقرير المصاريف التشغيلية التفصيلي',
      titleEn: 'Operating Expenses Report',
      headers: [
        { key: 'voucher_no', labelAr: 'رقم السند', labelEn: 'Voucher No' },
        { key: 'expense_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'account_code', labelAr: 'رقم الحساب', labelEn: 'Account Code' },
        { key: 'account_name', labelAr: 'اسم المصروف', labelEn: 'Expense Item' },
        { key: 'amount', labelAr: 'المبلغ (شيكل)', labelEn: 'Amount (ILS)', type: 'currency' },
        { key: 'notes', labelAr: 'البيان والتفاصيل', labelEn: 'Details' },
        { key: 'created_by', labelAr: 'بواسطة', labelEn: 'User' }
      ],
      rows,
      summary: { totalExpenses }
    };
  }

  // 8. General Ledger
  private static async getGeneralLedgerReport(companyId: number, start: string, end: string, accountCode?: string): Promise<ReportOutput> {
    let sql = `
      SELECT l.id, e.entry_date, l.journal_id, e.ref_type, e.ref_no, l.account_code, 
             a.name_ar as account_name, l.debit, l.credit, l.notes, e.authorized_operator, e.created_at,
             l.currency_code, l.exchange_rate, l.original_debit, l.original_credit
      FROM journal_entry_lines l
      INNER JOIN journal_entries e ON l.journal_id = e.journal_id
      INNER JOIN accounts a ON l.account_code = a.account_code
      WHERE e.company_id = ? AND e.entry_date BETWEEN ? AND ? AND e.deleted_at IS NULL
    `;
    const queryParams: any[] = [companyId, start, end];
    if (accountCode) {
      sql += ` AND l.account_code = ?`;
      queryParams.push(accountCode);
    }
    sql += ` ORDER BY e.entry_date ASC, l.journal_id ASC, l.id ASC`;

    const rows = await dbService.query<any>(sql, queryParams);
    
    let totalDebit = 0;
    let totalCredit = 0;
    for (const r of rows) {
      totalDebit += r.debit || 0;
      totalCredit += r.credit || 0;
    }

    let openingBalance = 0;
    let endingBalance = 0;
    let accountMeta: any = null;

    if (accountCode) {
      // 1. Get account opening balance and nature with exchange rate
      const accDetails = await dbService.query<any>(
        `SELECT a.account_code, a.name_ar, a.name_en, a.account_type, a.nature, a.currency, a.opening_balance,
                COALESCE(c.exchange_rate, 1.0) as exchange_rate
         FROM accounts a
         LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
         WHERE a.account_code = ? AND a.company_id = ?`,
        [accountCode, companyId]
      );

      if (accDetails.length > 0) {
        accountMeta = accDetails[0];
        const { nature, opening_balance, exchange_rate } = accDetails[0];
        const rate = parseFloat(exchange_rate || 1.0);
        const openingBalanceILS = (opening_balance || 0) * rate;
        
        // 2. Fetch all debits and credits BEFORE the start date
        const priorTotals = await dbService.query<any>(
          `SELECT SUM(l.debit) as debits, SUM(l.credit) as credits 
           FROM journal_entry_lines l 
           INNER JOIN journal_entries e ON l.journal_id = e.journal_id
           WHERE l.account_code = ? AND e.company_id = ? AND e.entry_date < ? AND e.deleted_at IS NULL`,
          [accountCode, companyId, start]
        );

        const debitsBefore = priorTotals[0]?.debits || 0;
        const creditsBefore = priorTotals[0]?.credits || 0;
        
        const isDebit = nature.toLowerCase().includes('debit');
        const priorBalance = (isDebit ? (debitsBefore - creditsBefore) : (creditsBefore - debitsBefore));
        openingBalance = openingBalanceILS + priorBalance;

        // 3. Compute running balance for each row
        let currentBalance = openingBalance;
        for (const row of rows) {
          if (isDebit) {
            currentBalance += (row.debit || 0) - (row.credit || 0);
          } else {
            currentBalance += (row.credit || 0) - (row.debit || 0);
          }
          row.running_balance = currentBalance;
        }
        endingBalance = currentBalance;
      }
    }

    // Standardize headers
    const headers: ReportHeader[] = [
      { key: 'entry_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
      { key: 'journal_id', labelAr: 'رقم القيد', labelEn: 'JV ID' },
      { key: 'ref_type', labelAr: 'نوع الحركة', labelEn: 'Ref Type' },
      { key: 'ref_no', labelAr: 'رقم المرجع', labelEn: 'Ref No' },
      { key: 'account_code', labelAr: 'حساب', labelEn: 'Acc Code' },
      { key: 'account_name', labelAr: 'اسم الحساب', labelEn: 'Account Name' },
      { key: 'debit', labelAr: 'مدين (ILS)', labelEn: 'Debit (ILS)', type: 'number' },
      { key: 'credit', labelAr: 'دائن (ILS)', labelEn: 'Credit (ILS)', type: 'number' },
      { key: 'currency_code', labelAr: 'العملة الأصلية', labelEn: 'Orig Currency' },
      { key: 'exchange_rate', labelAr: 'سعر الصرف', labelEn: 'Ex Rate', type: 'number' },
      { key: 'original_debit', labelAr: 'مدين بالعملة', labelEn: 'Orig Debit', type: 'number' },
      { key: 'original_credit', labelAr: 'دائن بالعملة', labelEn: 'Orig Credit', type: 'number' },
      ...(accountCode ? [{ key: 'running_balance', labelAr: 'الرصيد الجاري', labelEn: 'Running Balance', type: 'number' } as ReportHeader] : []),
      { key: 'notes', labelAr: 'البيان التفصيلي', labelEn: 'Description' },
      { key: 'authorized_operator', labelAr: 'المحاسب', labelEn: 'Operator' },
      { key: 'created_at', labelAr: 'تاريخ الإنشاء', labelEn: 'Created At', type: 'date' }
    ];

    return {
      titleAr: accountCode ? `دفتر الأستاذ للحساب: ${accountCode}` : 'دفتر الأستاذ العام',
      titleEn: accountCode ? `Account Ledger: ${accountCode}` : 'General Ledger Report',
      headers,
      rows,
      summary: accountCode 
        ? { 
            openingBalance, 
            totalDebit, 
            totalCredit, 
            endingBalance,
            account_code: accountMeta?.account_code,
            name_ar: accountMeta?.name_ar,
            name_en: accountMeta?.name_en,
            account_type: accountMeta?.account_type,
            nature: accountMeta?.nature,
            currency: accountMeta?.currency
          } 
        : { totalDebit, totalCredit }
    };
  }

  // 9. Trial Balance
  private static async getTrialBalance(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT a.account_code, a.name_ar, a.name_en, a.account_type, a.nature, a.opening_balance,
             (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as current_balance
      FROM accounts a
      LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
      WHERE a.company_id = ? AND a.deleted_at IS NULL
      ORDER BY a.account_code
    `;
    const accounts = await dbService.query<any>(sql, [companyId]);
    
    let totalDebit = 0;
    let totalCredit = 0;

    const rows = accounts.map((acc) => {
      const isDebitNature = acc.nature.toLowerCase() === 'debit';
      const bal = acc.current_balance || 0;

      let debitBal = 0;
      let creditBal = 0;

      // In trial balance, positive balance shows in its natural side, negative shows opposite
      if (isDebitNature) {
        if (bal >= 0) debitBal = bal;
        else creditBal = Math.abs(bal);
      } else {
        if (bal >= 0) creditBal = bal;
        else debitBal = Math.abs(bal);
      }

      totalDebit += debitBal;
      totalCredit += creditBal;

      return {
        account_code: acc.account_code,
        name_ar: acc.name_ar,
        name_en: acc.name_en,
        account_type: acc.account_type,
        debit: debitBal,
        credit: creditBal
      };
    });

    return {
      titleAr: 'ميزان المراجعة بالأرصدة',
      titleEn: 'Trial Balance Sheet',
      headers: [
        { key: 'account_code', labelAr: 'رقم الحساب', labelEn: 'Account Code' },
        { key: 'name_ar', labelAr: 'اسم الحساب (عربي)', labelEn: 'Account Name (AR)' },
        { key: 'name_en', labelAr: 'اسم الحساب (إنجليزي)', labelEn: 'Account Name (EN)' },
        { key: 'account_type', labelAr: 'نوع الحساب', labelEn: 'Type' },
        { key: 'debit', labelAr: 'أرصدة مدينة', labelEn: 'Debit Balance', type: 'currency' },
        { key: 'credit', labelAr: 'أرصدة دائنة', labelEn: 'Credit Balance', type: 'currency' }
      ],
      rows,
      summary: { totalDebit, totalCredit }
    };
  }

  // 10. Profit & Loss
  private static async getProfitLoss(companyId: number, start: string, end: string): Promise<ReportOutput> {
    // 1. Get sales revenue (accounts under Revenue type)
    const revenues = await dbService.query<any>(
      `SELECT a.name_ar, 
              (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as current_balance 
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.account_type = 'Revenue' AND a.deleted_at IS NULL`,
      [companyId]
    );

    // 2. Get cost of sales (COGS account 5003)
    const cogsRows = await dbService.query<any>(
      `SELECT a.name_ar, 
              (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as current_balance 
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.account_code = '5003' AND a.deleted_at IS NULL`,
      [companyId]
    );

    // 3. Get operating expenses (type Expense except COGS)
    const expenses = await dbService.query<any>(
      `SELECT a.name_ar, 
              (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as current_balance 
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.account_type = 'Expense' AND a.account_code != '5003' AND a.deleted_at IS NULL`,
      [companyId]
    );

    let totalRevenue = 0;
    for (const r of revenues) {
      totalRevenue += r.current_balance || 0;
    }
    const cogs = cogsRows.length > 0 ? (cogsRows[0].current_balance || 0) : 0;
    const grossProfit = totalRevenue - cogs;

    let totalExpenses = 0;
    for (const e of expenses) {
      totalExpenses += e.current_balance || 0;
    }
    const netProfit = grossProfit - totalExpenses;

    const rows = [
      { item: 'Operating Revenues / المبيعات والإيرادات التشغيلية', amount: totalRevenue, is_header: true },
      ...revenues.map((r: any) => ({ item: `  ${r.name_ar}`, amount: r.current_balance, is_header: false })),
      { item: 'Cost of Goods Sold (COGS) / تكلفة البضاعة المباعة', amount: -cogs, is_header: false },
      { item: 'Gross Profit / مجمل الربح', amount: grossProfit, is_header: true },
      { item: 'Operating Expenses / المصاريف الإدارية والتشغيلية', amount: totalExpenses, is_header: true },
      ...expenses.map((e: any) => ({ item: `  ${e.name_ar}`, amount: e.current_balance, is_header: false })),
      { item: 'Net Profit / (Loss) / صافي الربح (الخسارة)', amount: netProfit, is_header: true }
    ];

    return {
      titleAr: 'قائمة الأرباح والخسائر (الدخل)',
      titleEn: 'Profit & Loss Statement (Income)',
      headers: [
        { key: 'item', labelAr: 'البند المالي', labelEn: 'Financial Item' },
        { key: 'amount', labelAr: 'المبلغ بالشيكل', labelEn: 'Amount (ILS)', type: 'currency' }
      ],
      rows,
      summary: { totalRevenue, cogs, grossProfit, totalExpenses, netProfit }
    };
  }

  // 11. Balance Sheet
  private static async getBalanceSheet(companyId: number): Promise<ReportOutput> {
    // Assets
    const assets = await dbService.query<any>(
      `SELECT a.name_ar, 
              (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as current_balance
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.account_type = 'Asset' AND a.deleted_at IS NULL
         AND ABS(COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) > 0.001`,
      [companyId]
    );

    // Liabilities
    const liabilities = await dbService.query<any>(
      `SELECT a.name_ar, 
              (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as current_balance
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.account_type = 'Liability' AND a.deleted_at IS NULL
         AND ABS(COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) > 0.001`,
      [companyId]
    );

    // Equity
    const equities = await dbService.query<any>(
      `SELECT a.name_ar, 
              (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as current_balance
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.account_type = 'Equity' AND a.deleted_at IS NULL
         AND ABS(COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) > 0.001`,
      [companyId]
    );

    // Calculate YTD Net Profit for equity incorporation
    const revSum = await dbService.query<any>(
      `SELECT SUM(COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as val 
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.account_type = 'Revenue' AND a.deleted_at IS NULL`, 
      [companyId]
    );
    const expSum = await dbService.query<any>(
      `SELECT SUM(COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) as val 
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.account_type = 'Expense' AND a.deleted_at IS NULL`, 
      [companyId]
    );
    const netProfitYTD = (revSum[0].val || 0) - (expSum[0].val || 0);

    let totalAssets = 0;
    for (const a of assets) {
      totalAssets += a.current_balance || 0;
    }

    let totalLiabs = 0;
    for (const l of liabilities) {
      totalLiabs += l.current_balance || 0;
    }

    let totalEquity = netProfitYTD;
    for (const e of equities) {
      totalEquity += e.current_balance || 0;
    }

    const rows = [
      { section: 'ASSETS / الأصول', name: '', amount: 0, is_header: true },
      ...assets.map((a: any) => ({ section: 'Assets', name: a.name_ar, amount: a.current_balance, is_header: false })),
      { section: 'Total Assets / إجمالي الأصول', name: '', amount: totalAssets, is_header: true },
      
      { section: 'LIABILITIES / الالتزامات', name: '', amount: 0, is_header: true },
      ...liabilities.map((l: any) => ({ section: 'Liabilities', name: l.name_ar, amount: l.current_balance, is_header: false })),
      { section: 'Total Liabilities / إجمالي الالتزامات', name: '', amount: totalLiabs, is_header: true },
      
      { section: 'EQUITY / حقوق الملكية', name: '', amount: 0, is_header: true },
      ...equities.map((e: any) => ({ section: 'Equity', name: e.name_ar, amount: e.current_balance, is_header: false })),
      { section: 'Equity', name: 'صافي أرباح العام الحالي YTD', amount: netProfitYTD, is_header: false },
      { section: 'Total Equity / إجمالي حقوق الملكية', name: '', amount: totalEquity, is_header: true },
      
      { section: 'Total Liab & Equity / إجمالي الالتزامات وحقوق الملكية', name: '', amount: totalLiabs + totalEquity, is_header: true }
    ];

    return {
      titleAr: 'الميزانية العمومية',
      titleEn: 'Balance Sheet Statement',
      headers: [
        { key: 'section', labelAr: 'القسم', labelEn: 'Section' },
        { key: 'name', labelAr: 'اسم الحساب', labelEn: 'Account Name' },
        { key: 'amount', labelAr: 'المبلغ (ILS)', labelEn: 'Amount (ILS)', type: 'currency' }
      ],
      rows,
      summary: { totalAssets, totalLiabs, totalEquity, balanced: Math.abs(totalAssets - (totalLiabs + totalEquity)) < 0.05 }
    };
  }

  // 12. Low Stock Report
  private static async getLowStockReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT code, barcode, name_ar, name_en, category, base_unit, 
             purchase_price, current_stock, min_stock_level, preferred_supplier
      FROM products
      WHERE company_id = ? AND current_stock <= min_stock_level AND deleted_at IS NULL
      ORDER BY current_stock ASC
    `;
    const rows = await dbService.query<any>(sql, [companyId]);

    return {
      titleAr: 'تقرير المواد تحت حد الطلب (نواقص المخزون)',
      titleEn: 'Low Stock Items Report',
      headers: [
        { key: 'code', labelAr: 'رمز المنتج', labelEn: 'Product Code' },
        { key: 'barcode', labelAr: 'الباركود', labelEn: 'Barcode' },
        { key: 'name_ar', labelAr: 'الاسم العربي', labelEn: 'Name (AR)' },
        { key: 'name_en', labelAr: 'الاسم الإنجليزي', labelEn: 'Name (EN)' },
        { key: 'category', labelAr: 'الفئة', labelEn: 'Category' },
        { key: 'base_unit', labelAr: 'الوحدة', labelEn: 'UoM' },
        { key: 'purchase_price', labelAr: 'سعر التكلفة', labelEn: 'Cost Price', type: 'number' },
        { key: 'current_stock', labelAr: 'الكمية المتوفرة', labelEn: 'Current Stock', type: 'number' },
        { key: 'min_stock_level', labelAr: 'الحد الأدنى', labelEn: 'Min Level', type: 'number' },
        { key: 'preferred_supplier', labelAr: 'المورد المفضل', labelEn: 'Supplier' }
      ],
      rows,
      summary: { lowStockCount: rows.length }
    };
  }

  // 13. Best Selling Products
  private static async getBestSellingProducts(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT p.code, p.name_ar, p.name_en, p.category, 
             SUM(i.quantity) as total_qty_sold, 
             SUM(i.subtotal) as total_sales_revenue_ils,
             SUM(i.profit) as total_profit_ils
      FROM sales_invoice_items i
      INNER JOIN sales_invoices s ON i.invoice_no = s.invoice_no
      INNER JOIN products p ON i.product_id = p.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL AND p.deleted_at IS NULL
      GROUP BY p.id
      ORDER BY total_qty_sold DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);

    return {
      titleAr: 'تقرير المنتجات الأكثر مبيعاً ونشاطاً',
      titleEn: 'Best Selling Products Report',
      headers: [
        { key: 'code', labelAr: 'رمز المنتج', labelEn: 'Product Code' },
        { key: 'name_ar', labelAr: 'اسم المنتج (AR)', labelEn: 'Name (AR)' },
        { key: 'name_en', labelAr: 'اسم المنتج (EN)', labelEn: 'Name (EN)' },
        { key: 'category', labelAr: 'الفئة', labelEn: 'Category' },
        { key: 'total_qty_sold', labelAr: 'الكمية المباعة', labelEn: 'Qty Sold', type: 'number' },
        { key: 'total_sales_revenue_ils', labelAr: 'إجمالي المبيعات (ILS)', labelEn: 'Total Revenue (ILS)', type: 'currency' },
        { key: 'total_profit_ils', labelAr: 'صافي الربح الإجمالي', labelEn: 'Total Profit (ILS)', type: 'currency' }
      ],
      rows,
      summary: {}
    };
  }

  // 14. Profit by Product
  private static async getProfitByProduct(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT p.code, p.name_ar, p.name_en, 
             SUM(i.quantity) as qty_sold, 
             SUM(i.subtotal) as sales_revenue_ils,
             SUM(i.cost_price * i.quantity) as cost_valuation_ils,
             SUM(i.profit) as net_profit_ils
      FROM sales_invoice_items i
      INNER JOIN sales_invoices s ON i.invoice_no = s.invoice_no
      INNER JOIN products p ON i.product_id = p.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL AND p.deleted_at IS NULL
      GROUP BY p.id
      ORDER BY net_profit_ils DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);

    return {
      titleAr: 'تقرير ربحية المنتجات بالتفصيل',
      titleEn: 'Profitability by Product Report',
      headers: [
        { key: 'code', labelAr: 'رمز المنتج', labelEn: 'Product Code' },
        { key: 'name_ar', labelAr: 'اسم المنتج', labelEn: 'Product Name' },
        { key: 'qty_sold', labelAr: 'الكمية المباعة', labelEn: 'Qty Sold', type: 'number' },
        { key: 'sales_revenue_ils', labelAr: 'المبيعات بالشيكل', labelEn: 'Sales (ILS)', type: 'number' },
        { key: 'cost_valuation_ils', labelAr: 'تكلفة البضاعة المباعة', labelEn: 'COGS Cost (ILS)', type: 'number' },
        { key: 'net_profit_ils', labelAr: 'صافي الربح المحقق', labelEn: 'Net Profit (ILS)', type: 'currency' }
      ],
      rows,
      summary: {}
    };
  }

  // 15. Sales by User
  private static async getSalesByUser(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT created_by as username, COUNT(invoice_no) as invoices_count, 
             SUM(grand_total * exchange_rate) as total_sales_ils
      FROM sales_invoices
      WHERE company_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL
      GROUP BY created_by
      ORDER BY total_sales_ils DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);

    return {
      titleAr: 'تقرير مبيعات موظفي المبيعات والمدخلين',
      titleEn: 'Sales Activity by Operator Report',
      headers: [
        { key: 'username', labelAr: 'الموظف / مدخل البيانات', labelEn: 'User Operator' },
        { key: 'invoices_count', labelAr: 'عدد الفواتير الصادرة', labelEn: 'Invoices Count', type: 'number' },
        { key: 'total_sales_ils', labelAr: 'قيمة المبيعات الإجمالية', labelEn: 'Total Sales (ILS)', type: 'currency' }
      ],
      rows,
      summary: {}
    };
  }

  // 16. Product Stock Card
  private static async getProductStockCard(
    companyId: number,
    productId: number,
    start: string,
    end: string,
    params: ReportFilterParams
  ): Promise<ReportOutput> {
    // 1. Fetch product basic info
    const products = await dbService.query<any>(
      `SELECT code, name_ar, name_en, base_unit, current_stock FROM products WHERE id = ? AND company_id = ? AND deleted_at IS NULL`,
      [productId, companyId]
    );

    if (products.length === 0) {
      return {
        titleAr: 'كارت حركة صنف / مخزون',
        titleEn: 'Product Stock Card Report',
        headers: [],
        rows: [],
        summary: { openingStock: 0, totalQtyIn: 0, totalQtyOut: 0, closingStock: 0 }
      };
    }

    const { code, name_ar, name_en, base_unit } = products[0];

    // 2. Fetch ALL inventory movements for this product sorted chronologically
    const movements = await dbService.query<any>(
      `SELECT 
        im.id,
        im.movement_type,
        im.ref_no,
        im.movement_date,
        im.quantity,
        im.cost_price,
        im.sales_price,
        im.notes,
        im.created_by,
        CASE 
          WHEN im.movement_type IN ('Sale', 'Sale Return') THEN c.name
          WHEN im.movement_type IN ('Purchase', 'Purchase Return') THEN s.name
          ELSE NULL
        END as partner_name,
        CASE 
          WHEN im.movement_type IN ('Sale', 'Sale Return') THEN c.id
          WHEN im.movement_type IN ('Purchase', 'Purchase Return') THEN s.id
          ELSE NULL
        END as partner_id,
        CASE 
          WHEN im.movement_type IN ('Sale', 'Sale Return') THEN 'Customer'
          WHEN im.movement_type IN ('Purchase', 'Purchase Return') THEN 'Supplier'
          ELSE NULL
        END as partner_type
       FROM inventory_movements im
       LEFT JOIN sales_invoices si ON si.invoice_no = im.ref_no AND si.company_id = im.company_id AND si.deleted_at IS NULL
       LEFT JOIN customers c ON si.customer_id = c.id
       LEFT JOIN purchase_invoices pi ON pi.invoice_no = im.ref_no AND pi.company_id = im.company_id AND pi.deleted_at IS NULL
       LEFT JOIN suppliers s ON pi.supplier_id = s.id
       WHERE im.product_id = ? AND im.company_id = ? AND im.deleted_at IS NULL
       ORDER BY im.movement_date ASC, im.id ASC`,
      [productId, companyId]
    );

    let openingStock = 0;
    let currentBalance = 0;
    let totalQtyIn = 0;
    let totalQtyOut = 0;
    const finalRows: any[] = [];

    const additionTypes = ['Purchase', 'Sale Return', 'Adjustment In', 'Opening Stock'];

    // We process chronologically
    for (const mov of movements) {
      const isAddition = additionTypes.includes(mov.movement_type);
      const qty = mov.quantity || 0;

      // Update currentBalance
      if (isAddition) {
        currentBalance += qty;
      } else {
        currentBalance -= qty;
      }

      // Check dates to decide if it's opening stock or movement
      const movDate = mov.movement_date; // standard datetime format
      
      if (movDate < start) {
        openingStock = currentBalance;
      } else if (movDate <= end) {
        // Apply filters
        const filterMovementType = params.movementType;
        const filterCustomerId = params.customerId;
        const filterSupplierId = params.supplierId;

        if (filterMovementType && mov.movement_type !== filterMovementType) {
          continue;
        }
        if (filterCustomerId && (mov.partner_type !== 'Customer' || mov.partner_id !== Number(filterCustomerId))) {
          continue;
        }
        if (filterSupplierId && (mov.partner_type !== 'Supplier' || mov.partner_id !== Number(filterSupplierId))) {
          continue;
        }

        const qtyIn = isAddition ? qty : 0;
        const qtyOut = !isAddition ? qty : 0;

        totalQtyIn += qtyIn;
        totalQtyOut += qtyOut;

        finalRows.push({
          movement_date: movDate.split(' ')[0], // only show date
          movement_type: mov.movement_type,
          ref_no: mov.ref_no,
          partner_name: mov.partner_name || '-',
          qty_in: qtyIn,
          qty_out: qtyOut,
          balance: currentBalance,
          price: isAddition ? mov.cost_price : mov.sales_price,
          notes: mov.notes || '-',
          created_by: mov.created_by
        });
      }
    }

    const closingStock = openingStock + totalQtyIn - totalQtyOut;

    return {
      titleAr: `كارت حركة الصنف: ${name_ar} (${code})`,
      titleEn: `Stock Card for Product: ${name_en} (${code})`,
      headers: [
        { key: 'movement_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'movement_type', labelAr: 'نوع الحركة', labelEn: 'Movement Type' },
        { key: 'ref_no', labelAr: 'رقم السند', labelEn: 'Ref No' },
        { key: 'partner_name', labelAr: 'الطرف الآخر', labelEn: 'Partner' },
        { key: 'qty_in', labelAr: 'وارد (+)', labelEn: 'Qty In (+)', type: 'number' },
        { key: 'qty_out', labelAr: 'صادر (-)', labelEn: 'Qty Out (-)', type: 'number' },
        { key: 'balance', labelAr: 'الرصيد التراكمي', labelEn: 'Stock Balance', type: 'number' },
        { key: 'price', labelAr: 'السعر', labelEn: 'Price', type: 'number' },
        { key: 'notes', labelAr: 'البيان / ملاحظات', labelEn: 'Notes' },
        { key: 'created_by', labelAr: 'بواسطة', labelEn: 'Created By' }
      ],
      rows: finalRows,
      summary: {
        productCode: code,
        productNameAr: name_ar,
        productNameEn: name_en,
        baseUnit: base_unit,
        openingStock,
        totalQtyIn,
        totalQtyOut,
        closingStock
      }
    };
  }

  // 17. Fixed Assets Report
  private static async getFixedAssetsReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT code, name_ar, name_en, category, purchase_date, purchase_cost, currency,
             useful_life_months, accumulated_depreciation, net_book_value, status
      FROM fixed_assets
      WHERE company_id = ? AND deleted_at IS NULL
      ORDER BY code
    `;

    const rows = await dbService.query<any>(sql, [companyId]);

    let totalCost = 0;
    let totalDeprec = 0;
    let totalNBV = 0;
    for (const r of rows) {
      totalCost += r.purchase_cost || 0;
      totalDeprec += r.accumulated_depreciation || 0;
      totalNBV += r.net_book_value || 0;
    }

    return {
      titleAr: 'تقرير الأصول الثابتة والاهلاكات',
      titleEn: 'Fixed Assets & Depreciation Report',
      headers: [
        { key: 'code', labelAr: 'رمز الأصل', labelEn: 'Asset Code' },
        { key: 'name_ar', labelAr: 'الاسم (عربي)', labelEn: 'Name (AR)' },
        { key: 'name_en', labelAr: 'الاسم (إنجليزي)', labelEn: 'Name (EN)' },
        { key: 'category', labelAr: 'التصنيف', labelEn: 'Category' },
        { key: 'purchase_date', labelAr: 'تاريخ الشراء', labelEn: 'Purchase Date', type: 'date' },
        { key: 'purchase_cost', labelAr: 'تكلفة الشراء', labelEn: 'Purchase Cost', type: 'number' },
        { key: 'useful_life_months', labelAr: 'العمر الإنتاجي (أشهر)', labelEn: 'Useful Life (Months)', type: 'number' },
        { key: 'accumulated_depreciation', labelAr: 'مجمع الاستهلاك', labelEn: 'Acc. Depreciation', type: 'number' },
        { key: 'net_book_value', labelAr: 'القيمة الدفترية', labelEn: 'Net Book Value', type: 'number' },
        { key: 'status', labelAr: 'الحالة', labelEn: 'Status' }
      ],
      rows,
      summary: { totalCost, totalDeprec, totalNBV }
    };
  }

  // 18. Waste Report
  private static async getWasteReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT w.id, w.transaction_date, p.code as product_code, p.name_ar as product_name_ar, p.name_en as product_name_en,
             w.quantity, w.unit, p.purchase_price as unit_cost, (w.quantity * p.purchase_price) as total_loss, w.reason, w.notes, w.approved_by
      FROM waste_transactions w
      LEFT JOIN products p ON w.product_id = p.id
      WHERE w.company_id = ? AND w.transaction_date BETWEEN ? AND ? AND w.deleted_at IS NULL
      ORDER BY w.transaction_date DESC
    `;

    const rows = await dbService.query<any>(sql, [companyId, start, end]);

    let totalLossCount = 0;
    let totalLossValuation = 0;
    for (const r of rows) {
      totalLossCount += r.quantity || 0;
      totalLossValuation += r.total_loss || 0;
    }

    return {
      titleAr: 'تقرير تالف ومفقودات المخزون',
      titleEn: 'Inventory Waste & Loss Report',
      headers: [
        { key: 'id', labelAr: 'رقم الحركة', labelEn: 'ID' },
        { key: 'transaction_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'product_code', labelAr: 'رمز المنتج', labelEn: 'Product Code' },
        { key: 'product_name_ar', labelAr: 'اسم المنتج', labelEn: 'Product Name' },
        { key: 'quantity', labelAr: 'الكمية التالفة', labelEn: 'Qty Wasted', type: 'number' },
        { key: 'unit', labelAr: 'الوحدة', labelEn: 'Unit' },
        { key: 'unit_cost', labelAr: 'تكلفة الوحدة', labelEn: 'Unit Cost', type: 'number' },
        { key: 'total_loss', labelAr: 'إجمالي الخسارة', labelEn: 'Total Loss (ILS)', type: 'currency' },
        { key: 'reason', labelAr: 'السبب', labelEn: 'Reason' },
        { key: 'approved_by', labelAr: 'بواسطة', labelEn: 'Approved By' }
      ],
      rows,
      summary: { totalLossCount, totalLossValuation }
    };
  }

  // 19. Sales Dashboard KPIs
  private static async getSalesDashboardReport(companyId: number): Promise<ReportOutput> {
    const tzOffset = new Date().getTimezoneOffset() * 60000;
    const localISOTime = new Date(Date.now() - tzOffset).toISOString();
    const todayStr = localISOTime.split('T')[0];
    const currentYear = new Date().getFullYear();
    const startOfYear = `${currentYear}-01-01 00:00:00`;

    // Fetch all sales metrics in a single consolidated query to optimize network latency
    const salesStats = await dbService.query<any>(
      `SELECT 
        SUM(CASE WHEN DATE(invoice_date) = DATE(?) THEN grand_total * exchange_rate ELSE 0 END) as today_sales,
        SUM(CASE WHEN to_char(invoice_date, 'YYYY-MM') = to_char(?::timestamp, 'YYYY-MM') THEN grand_total * exchange_rate ELSE 0 END) as month_sales,
        SUM(CASE WHEN invoice_date >= ? AND invoice_date <= ? THEN grand_total * exchange_rate ELSE 0 END) as year_sales,
        SUM(paid_amount * exchange_rate) as total_paid,
        SUM(remaining_amount * exchange_rate) as total_remaining
       FROM sales_invoices 
       WHERE company_id = ? AND deleted_at IS NULL`,
      [todayStr, todayStr, startOfYear, `${todayStr} 23:59:59`, companyId]
    );

    // 2. Sales Returns (from sales_returns)
    const salesReturns = await dbService.query<any>(
      `SELECT SUM(grand_total * exchange_rate) as total FROM sales_returns 
       WHERE company_id = ? AND deleted_at IS NULL`,
      [companyId]
    );

    const stats = salesStats[0] || {};

    return {
      titleAr: 'مؤشرات المبيعات',
      titleEn: 'Sales Dashboard KPIs',
      headers: [],
      rows: [],
      summary: {
        todaySales: Number(stats.today_sales || 0),
        monthSales: Number(stats.month_sales || 0),
        yearSales: Number(stats.year_sales || 0),
        totalPaid: Number(stats.total_paid || 0),
        totalRemaining: Number(stats.total_remaining || 0),
        salesReturns: Number(salesReturns[0]?.total || 0)
      }
    };
  }

  // 19b. Dashboard KPIs Summary (Consolidated for page load efficiency)
  private static async getDashboardKpisReport(companyId: number): Promise<ReportOutput> {
    const tzOffset = new Date().getTimezoneOffset() * 60000;
    const localISOTime = new Date(Date.now() - tzOffset).toISOString();
    const todayStr = localISOTime.split('T')[0];
    const currentYear = new Date().getFullYear();
    const startOfYear = `${currentYear}-01-01 00:00:00`;
    const endOfYear = `${currentYear}-12-31 23:59:59`;

    // 1. Sales stats
    const salesStats = await dbService.query<any>(
      `SELECT 
        SUM(CASE WHEN DATE(invoice_date) = DATE(?) THEN grand_total * exchange_rate ELSE 0 END) as today_sales,
        SUM(CASE WHEN to_char(invoice_date, 'YYYY-MM') = to_char(?::timestamp, 'YYYY-MM') THEN grand_total * exchange_rate ELSE 0 END) as month_sales,
        SUM(CASE WHEN invoice_date >= ? AND invoice_date <= ? THEN grand_total * exchange_rate ELSE 0 END) as year_sales,
        SUM(paid_amount * exchange_rate) as total_paid,
        SUM(remaining_amount * exchange_rate) as total_remaining
       FROM sales_invoices 
       WHERE company_id = ? AND deleted_at IS NULL`,
      [todayStr, todayStr, startOfYear, `${todayStr} 23:59:59`, companyId]
    );

    const salesReturns = await dbService.query<any>(
      `SELECT SUM(grand_total * exchange_rate) as total FROM sales_returns 
       WHERE company_id = ? AND deleted_at IS NULL`,
      [companyId]
    );

    // 2. Purchase stats (current year)
    const purchaseStats = await dbService.query<any>(
      `SELECT SUM(grand_total * exchange_rate) as total 
       FROM purchase_invoices 
       WHERE company_id = ? AND invoice_date >= ? AND invoice_date <= ? AND deleted_at IS NULL`,
      [companyId, startOfYear, endOfYear]
    );

    // 3. Accounts stats (Cash, Receivables, Payables, Revenue, Expense)
    const accountsStats = await dbService.query<any>(
      `SELECT 
        SUM(CASE WHEN a.account_code IN ('1001', '1002') THEN (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) ELSE 0 END) as cash_bal,
        SUM(CASE WHEN a.account_code = '1200' THEN (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) ELSE 0 END) as rec_bal,
        SUM(CASE WHEN a.account_code = '2100' THEN (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) ELSE 0 END) as pay_bal,
        SUM(CASE WHEN a.account_type = 'Revenue' THEN (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) ELSE 0 END) as total_rev,
        SUM(CASE WHEN a.account_type = 'Expense' THEN (COALESCE(a.opening_balance * c.exchange_rate, a.opening_balance) + (a.current_balance - a.opening_balance)) ELSE 0 END) as total_exp
       FROM accounts a
       LEFT JOIN currencies c ON a.currency = c.currency_code AND a.company_id = c.company_id
       WHERE a.company_id = ? AND a.status = 'Active' AND a.deleted_at IS NULL`,
      [companyId]
    );

    const stats = salesStats[0] || {};
    const purStats = purchaseStats[0] || {};
    const accStats = accountsStats[0] || {};

    const totalRev = Number(accStats.total_rev || 0);
    const totalExp = Number(accStats.total_exp || 0);
    const netProfit = totalRev - totalExp;

    return {
      titleAr: 'مؤشرات الأداء للوحة التحكم',
      titleEn: 'Dashboard KPI Summary',
      headers: [],
      rows: [],
      summary: {
        todaySales: Number(stats.today_sales || 0),
        monthSales: Number(stats.month_sales || 0),
        yearSales: Number(stats.year_sales || 0),
        totalPaid: Number(stats.total_paid || 0),
        totalRemaining: Number(stats.total_remaining || 0),
        salesReturns: Number(salesReturns[0]?.total || 0),
        totalPurchases: Number(purStats.total || 0),
        cashBalance: Number(accStats.cash_bal || 0),
        receivablesBalance: Number(accStats.rec_bal || 0),
        payablesBalance: Number(accStats.pay_bal || 0),
        netProfit: netProfit,
        totalExpenses: totalExp
      }
    };
  }


  // 20. Chart Data Report
  private static async getChartDataReport(companyId: number, params: any): Promise<any> {
    const year = params.year || new Date().getFullYear();
    const rangeType = params.rangeType || 'year'; // 'year', 'month', 'custom'
    
    let startDate = params.startDate;
    let endDate = params.endDate;

    if (rangeType === 'year') {
      startDate = `${year}-01-01 00:00:00`;
      endDate = `${year}-12-31 23:59:59`;
    } else if (rangeType === 'month') {
      const currentMonth = new Date().getMonth() + 1;
      const monthStr = String(currentMonth).padStart(2, '0');
      startDate = `${year}-${monthStr}-01 00:00:00`;
      const lastDay = new Date(year, currentMonth, 0).getDate();
      endDate = `${year}-${monthStr}-${lastDay} 23:59:59`;
    }

    if (!startDate || !endDate) {
      startDate = `${year}-01-01 00:00:00`;
      endDate = `${year}-12-31 23:59:59`;
    } else {
      if (!startDate.includes(' ')) startDate = `${startDate} 00:00:00`;
      if (!endDate.includes(' ')) endDate = `${endDate} 23:59:59`;
    }

    // 1. Fetch Sales Invoices
    const sales = await dbService.query<any>(
      `SELECT COALESCE(invoice_date, created_at) as doc_date, (grand_total * exchange_rate) as val 
       FROM sales_invoices 
       WHERE company_id = ? AND deleted_at IS NULL AND COALESCE(invoice_date, created_at) BETWEEN ? AND ?`,
      [companyId, startDate, endDate]
    );

    // 2. Fetch Purchase Invoices
    const purchases = await dbService.query<any>(
      `SELECT COALESCE(invoice_date, created_at) as doc_date, (grand_total * exchange_rate) as val 
       FROM purchase_invoices 
       WHERE company_id = ? AND deleted_at IS NULL AND COALESCE(invoice_date, created_at) BETWEEN ? AND ?`,
      [companyId, startDate, endDate]
    );

    // 3. Fetch Sales Returns
    const salesReturns = await dbService.query<any>(
      `SELECT COALESCE(return_date, created_at) as doc_date, (grand_total * exchange_rate) as val 
       FROM sales_returns 
       WHERE company_id = ? AND deleted_at IS NULL AND COALESCE(return_date, created_at) BETWEEN ? AND ?`,
      [companyId, startDate, endDate]
    );

    // 4. Fetch Purchase Returns
    const purchaseReturns = await dbService.query<any>(
      `SELECT COALESCE(return_date, created_at) as doc_date, (grand_total * exchange_rate) as val 
       FROM purchase_returns 
       WHERE company_id = ? AND deleted_at IS NULL AND COALESCE(return_date, created_at) BETWEEN ? AND ?`,
      [companyId, startDate, endDate]
    );

    const getMonthNameAr = (m: number) => {
      const months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
      return months[m];
    };
    const getMonthNameEn = (m: number) => {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return months[m];
    };

    const resultRows: any[] = [];

    if (rangeType === 'year') {
      for (let m = 0; m < 12; m++) {
        resultRows.push({
          key: m + 1,
          name: getMonthNameAr(m),
          nameEn: getMonthNameEn(m),
          sales: 0,
          purchases: 0,
          salesReturns: 0,
          purchaseReturns: 0
        });
      }

      const populate = (rows: any[], field: string) => {
        for (const r of rows) {
          if (!r.doc_date) continue;
          const docDateStr = typeof r.doc_date === 'string' ? r.doc_date : (r.doc_date instanceof Date ? r.doc_date.toISOString() : String(r.doc_date));
          const datePart = docDateStr.split(' ')[0] || docDateStr.split('T')[0];
          const m = parseInt(datePart.substring(5, 7), 10) - 1;
          if (m >= 0 && m < 12) {
            resultRows[m][field] += r.val || 0;
          }
        }
      };

      populate(sales, 'sales');
      populate(purchases, 'purchases');
      populate(salesReturns, 'salesReturns');
      populate(purchaseReturns, 'purchaseReturns');

    } else {
      const startDay = new Date(startDate.split(' ')[0]);
      const endDay = new Date(endDate.split(' ')[0]);
      const dayMap: Record<string, any> = {};

      const current = new Date(startDay);
      while (current <= endDay) {
        const key = current.toISOString().split('T')[0];
        dayMap[key] = {
          key,
          name: key.substring(5),
          nameEn: key.substring(5),
          sales: 0,
          purchases: 0,
          salesReturns: 0,
          purchaseReturns: 0
        };
        current.setDate(current.getDate() + 1);
      }

      const populate = (rows: any[], field: string) => {
        for (const r of rows) {
          if (!r.doc_date) continue;
          const docDateStr = typeof r.doc_date === 'string' ? r.doc_date : (r.doc_date instanceof Date ? r.doc_date.toISOString() : String(r.doc_date));
          const datePart = docDateStr.split(' ')[0] || docDateStr.split('T')[0];
          if (dayMap[datePart]) {
            dayMap[datePart][field] += r.val || 0;
          }
        }
      };

      populate(sales, 'sales');
      populate(purchases, 'purchases');
      populate(salesReturns, 'salesReturns');
      populate(purchaseReturns, 'purchaseReturns');

      for (const k of Object.keys(dayMap).sort()) {
        resultRows.push(dayMap[k]);
      }
    }

    return {
      rows: resultRows,
      summary: {
        totalSales: sales.reduce((sum: number, r: any) => sum + (r.val || 0), 0),
        totalPurchases: purchases.reduce((sum: number, r: any) => sum + (r.val || 0), 0),
        totalSalesReturns: salesReturns.reduce((sum: number, r: any) => sum + (r.val || 0), 0),
        totalPurchaseReturns: purchaseReturns.reduce((sum: number, r: any) => sum + (r.val || 0), 0)
      }
    };
  }

  // 21. Sales Returns Report
  private static async getSalesReturnsReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT r.return_no, r.return_date, c.name as customer_name, r.payment_type, 
             r.currency, r.exchange_rate, r.grand_total, r.created_by,
             (r.grand_total * r.exchange_rate) as grand_total_ils
      FROM sales_returns r
      LEFT JOIN customers c ON r.customer_id = c.id
      WHERE r.company_id = ? AND r.return_date BETWEEN ? AND ? AND r.deleted_at IS NULL
      ORDER BY r.return_date DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    
    let totalILS = 0;
    for (const r of rows) {
      totalILS += r.grand_total_ils || 0;
    }

    return {
      titleAr: 'تقرير مردودات المبيعات التفصيلي',
      titleEn: 'Detailed Sales Returns Report',
      headers: [
        { key: 'return_no', labelAr: 'رقم المردود', labelEn: 'Return No' },
        { key: 'return_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'customer_name', labelAr: 'العميل', labelEn: 'Customer' },
        { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type' },
        { key: 'currency', labelAr: 'العملة', labelEn: 'Currency' },
        { key: 'grand_total', labelAr: 'المجموع الأصلي', labelEn: 'Original Total', type: 'number' },
        { key: 'grand_total_ils', labelAr: 'المجموع بالشيكل', labelEn: 'Total (ILS)', type: 'currency' },
        { key: 'created_by', labelAr: 'الموظف', labelEn: 'User' }
      ],
      rows,
      summary: { totalILS }
    };
  }

  // 22. Purchase Returns Report
  private static async getPurchaseReturnsReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT r.return_no, r.return_date, s.name as supplier_name, r.payment_type, 
             r.currency, r.exchange_rate, r.grand_total, r.created_by,
             (r.grand_total * r.exchange_rate) as grand_total_ils
      FROM purchase_returns r
      LEFT JOIN suppliers s ON r.supplier_id = s.id
      WHERE r.company_id = ? AND r.return_date BETWEEN ? AND ? AND r.deleted_at IS NULL
      ORDER BY r.return_date DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    
    let totalILS = 0;
    for (const r of rows) {
      totalILS += r.grand_total_ils || 0;
    }

    return {
      titleAr: 'تقرير مردودات المشتريات التفصيلي',
      titleEn: 'Detailed Purchase Returns Report',
      headers: [
        { key: 'return_no', labelAr: 'رقم المردود', labelEn: 'Return No' },
        { key: 'return_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'supplier_name', labelAr: 'المورد', labelEn: 'Supplier' },
        { key: 'payment_type', labelAr: 'طريقة الدفع', labelEn: 'Payment Type' },
        { key: 'currency', labelAr: 'العملة', labelEn: 'Currency' },
        { key: 'grand_total', labelAr: 'المجموع الأصلي', labelEn: 'Original Total', type: 'number' },
        { key: 'grand_total_ils', labelAr: 'المجموع بالشيكل', labelEn: 'Total (ILS)', type: 'currency' },
        { key: 'created_by', labelAr: 'الموظف', labelEn: 'User' }
      ],
      rows,
      summary: { totalILS }
    };
  }

  // 23. Customer Debts Report
  private static async getCustomerDebtsReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT id, code, name, phone, opening_balance, current_balance, credit_limit
      FROM customers
      WHERE company_id = ? AND current_balance > 0 AND deleted_at IS NULL
      ORDER BY current_balance DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId]);
    
    let totalDebts = 0;
    for (const r of rows) {
      totalDebts += r.current_balance || 0;
    }

    return {
      titleAr: 'تقرير مديونية العملاء الإجمالي',
      titleEn: 'Customer Debt Ledger / Balances Report',
      headers: [
        { key: 'code', labelAr: 'كود العميل', labelEn: 'Customer Code' },
        { key: 'name', labelAr: 'اسم العميل', labelEn: 'Customer Name' },
        { key: 'phone', labelAr: 'رقم الهاتف', labelEn: 'Phone Number' },
        { key: 'opening_balance', labelAr: 'الرصيد الافتتاحي', labelEn: 'Opening Balance', type: 'number' },
        { key: 'current_balance', labelAr: 'الدين المستحق (شيكل)', labelEn: 'Total Debt (ILS)', type: 'currency' },
        { key: 'credit_limit', labelAr: 'سقف الائتمان', labelEn: 'Credit Limit', type: 'number' }
      ],
      rows,
      summary: { totalILS: totalDebts }
    };
  }

  // 24. Supplier Debts Report
  private static async getSupplierDebtsReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT id, code, name, phone, opening_balance, current_balance
      FROM suppliers
      WHERE company_id = ? AND current_balance > 0 AND deleted_at IS NULL
      ORDER BY current_balance DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId]);
    
    let totalDebts = 0;
    for (const r of rows) {
      totalDebts += r.current_balance || 0;
    }

    return {
      titleAr: 'تقرير مديونية الموردين الإجمالي',
      titleEn: 'Supplier Debt Ledger / Balances Report',
      headers: [
        { key: 'code', labelAr: 'كود المورد', labelEn: 'Supplier Code' },
        { key: 'name', labelAr: 'اسم المورد', labelEn: 'Supplier Name' },
        { key: 'phone', labelAr: 'رقم الهاتف', labelEn: 'Phone Number' },
        { key: 'opening_balance', labelAr: 'الرصيد الافتتاحي', labelEn: 'Opening Balance', type: 'number' },
        { key: 'current_balance', labelAr: 'الدين المستحق له (شيكل)', labelEn: 'Owed Amount (ILS)', type: 'currency' }
      ],
      rows,
      summary: { totalILS: totalDebts }
    };
  }

  // Phase 10 Reports Implementation
  private static async getCrmPipelineByStageReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT s.name_ar as stage_name, COUNT(o.id) as opportunity_count, SUM(o.expected_amount) as total_amount
      FROM crm_pipeline_stages s
      LEFT JOIN crm_opportunities o ON o.stage_id = s.id AND o.status = 'Open'
      GROUP BY s.name_ar, s.display_order
      ORDER BY s.display_order ASC
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'تقرير خط أنابيب المبيعات حسب المرحلة',
      titleEn: 'CRM Pipeline by Stage',
      headers: [
        { key: 'stage_name', labelAr: 'المرحلة', labelEn: 'Stage Name' },
        { key: 'opportunity_count', labelAr: 'عدد الفرص', labelEn: 'Opportunity Count', type: 'number' },
        { key: 'total_amount', labelAr: 'القيمة المتوقعة', labelEn: 'Total Expected Amount', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getOpportunityForecastReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT o.opportunity_code, o.title, c.name as customer_name, o.expected_amount, o.probability,
             (o.expected_amount * (o.probability / 100.0)) as weighted_amount, o.expected_close_date
      FROM crm_opportunities o
      LEFT JOIN customers c ON o.customer_id = c.id
      WHERE o.status = 'Open'
      ORDER BY o.expected_close_date ASC
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'توقعات الفرص التنافسية', titleEn: 'Opportunity Forecast',
      headers: [
        { key: 'opportunity_code', labelAr: 'كود الفرصة', labelEn: 'Opportunity Code' },
        { key: 'title', labelAr: 'عنوان الفرصة', labelEn: 'Title' },
        { key: 'customer_name', labelAr: 'العميل', labelEn: 'Customer' },
        { key: 'expected_amount', labelAr: 'المبلغ الإجمالي', labelEn: 'Expected Amount', type: 'number' },
        { key: 'probability', labelAr: 'الاحتمالية (%)', labelEn: 'Probability (%)', type: 'number' },
        { key: 'weighted_amount', labelAr: 'القيمة الموزونة', labelEn: 'Weighted Amount', type: 'currency' },
        { key: 'expected_close_date', labelAr: 'تاريخ الإغلاق المتوقع', labelEn: 'Expected Close Date', type: 'date' }
      ],
      rows, summary: {}
    };
  }

  private static async getLeadConversionSummaryReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT status, COUNT(id) as lead_count
      FROM crm_leads
      GROUP BY status
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'ملخص تحويل العملاء المحتملين', titleEn: 'Lead Conversion Summary',
      headers: [
        { key: 'status', labelAr: 'الحالة', labelEn: 'Status' },
        { key: 'lead_count', labelAr: 'عدد العملاء المحتملين', labelEn: 'Lead Count', type: 'number' }
      ],
      rows, summary: {}
    };
  }

  private static async getWonLostOpportunitiesReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT status, COUNT(id) as total_count, SUM(expected_amount) as total_amount
      FROM crm_opportunities
      WHERE status IN ('Won', 'Lost')
      GROUP BY status
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'الفرص الفائزة والمفقودة', titleEn: 'Won and Lost Opportunities',
      headers: [
        { key: 'status', labelAr: 'الحالة', labelEn: 'Status' },
        { key: 'total_count', labelAr: 'العدد الإجمالي', labelEn: 'Count', type: 'number' },
        { key: 'total_amount', labelAr: 'القيمة الإجمالية', labelEn: 'Total Amount', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getSalesActivitiesByOwnerReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT u.username as owner, a.activity_type, COUNT(a.id) as activity_count
      FROM crm_activities a
      JOIN users u ON a.user_id = u.id
      GROUP BY u.username, a.activity_type
      ORDER BY u.username
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'أنشطة المبيعات حسب المسؤول', titleEn: 'Sales Activities by Owner',
      headers: [
        { key: 'owner', labelAr: 'المسؤول', labelEn: 'Owner' },
        { key: 'activity_type', labelAr: 'نوع النشاط', labelEn: 'Activity Type' },
        { key: 'activity_count', labelAr: 'عدد الأنشطة', labelEn: 'Activity Count', type: 'number' }
      ],
      rows, summary: {}
    };
  }

  private static async getFollowupOverdueTasksReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT t.title, t.priority, t.status, t.due_date, u.username as assigned_to
      FROM crm_tasks t
      JOIN users u ON t.assigned_to_user_id = u.id
      WHERE t.status IN ('Pending', 'In Progress')
      ORDER BY t.due_date ASC
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'المهام المتابعة والمتأخرة', titleEn: 'Follow-up and Overdue Tasks',
      headers: [
        { key: 'title', labelAr: 'عنوان المهمة', labelEn: 'Task Title' },
        { key: 'priority', labelAr: 'الأولوية', labelEn: 'Priority' },
        { key: 'status', labelAr: 'الحالة', labelEn: 'Status' },
        { key: 'due_date', labelAr: 'تاريخ الاستحقاق', labelEn: 'Due Date', type: 'date' },
        { key: 'assigned_to', labelAr: 'المسند إليه', labelEn: 'Assigned To' }
      ],
      rows, summary: {}
    };
  }

  private static async getCrmQuoteConversionReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT o.opportunity_code, o.title, q.quote_number, q.status as quote_status, q.total_amount
      FROM crm_opportunities o
      JOIN quotes q ON q.opportunity_id = o.id
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'تحويل الفرص إلى عروض وأوامر', titleEn: 'CRM-to-Quote/Invoice Conversion',
      headers: [
        { key: 'opportunity_code', labelAr: 'كود الفرصة', labelEn: 'Opportunity Code' },
        { key: 'title', labelAr: 'عنوان الفرصة', labelEn: 'Title' },
        { key: 'quote_number', labelAr: 'رقم عرض السعر', labelEn: 'Quote Number' },
        { key: 'quote_status', labelAr: 'حالة العرض', labelEn: 'Quote Status' },
        { key: 'total_amount', labelAr: 'قيمة العرض', labelEn: 'Total Amount', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getCustomer360SummaryReport(companyId: number, customerId: number): Promise<ReportOutput> {
    const sql = `
      SELECT c.name, c.code, c.phone, c.current_balance, c.credit_limit
      FROM customers c
      WHERE c.company_id = ? AND (? = 0 OR c.id = ?)
    `;
    const rows = await dbService.query<any>(sql, [companyId, customerId, customerId]);
    return {
      titleAr: 'ملخص أنشطة العميل 360', titleEn: 'Customer 360 Activity Summary',
      headers: [
        { key: 'code', labelAr: 'كود العميل', labelEn: 'Customer Code' },
        { key: 'name', labelAr: 'اسم العميل', labelEn: 'Customer Name' },
        { key: 'phone', labelAr: 'الهاتف', labelEn: 'Phone' },
        { key: 'current_balance', labelAr: 'الرصيد الحالي', labelEn: 'Current Balance', type: 'currency' },
        { key: 'credit_limit', labelAr: 'سقف الائتمان', labelEn: 'Credit Limit', type: 'number' }
      ],
      rows, summary: {}
    };
  }

  private static async getEstimatesProgressInvoicingReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT q.quote_number, c.name as customer_name, q.total_amount as estimated_total,
             COALESCE(SUM(i.grand_total), 0) as invoiced_total,
             (q.total_amount - COALESCE(SUM(i.grand_total), 0)) as remaining_total
      FROM quotes q
      JOIN customers c ON q.customer_id = c.id
      LEFT JOIN sales_invoices i ON i.quote_id = q.id
      GROUP BY q.quote_number, c.name, q.total_amount
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'ملخص عروض الأسعار والفلترة حسب العميل', titleEn: 'Estimates & Progress Invoicing Summary by Customer',
      headers: [
        { key: 'quote_number', labelAr: 'رقم العرض', labelEn: 'Quote Number' },
        { key: 'customer_name', labelAr: 'اسم العميل', labelEn: 'Customer Name' },
        { key: 'estimated_total', labelAr: 'إجمالي العرض', labelEn: 'Estimated Total', type: 'currency' },
        { key: 'invoiced_total', labelAr: 'المفوتر فعلياً', labelEn: 'Invoiced Total', type: 'currency' },
        { key: 'remaining_total', labelAr: 'المتبقي للفوترة', labelEn: 'Remaining Total', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getCustomerContactListReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT code, name, phone, address, tax_number, payment_terms, credit_limit
      FROM customers
      WHERE company_id = ? AND deleted_at IS NULL
      ORDER BY name ASC
    `;
    const rows = await dbService.query<any>(sql, [companyId]);
    return {
      titleAr: 'قائمة جهات اتصال العملاء', titleEn: 'Customer Contact List',
      headers: [
        { key: 'code', labelAr: 'كود العميل', labelEn: 'Customer Code' },
        { key: 'name', labelAr: 'اسم العميل', labelEn: 'Customer Name' },
        { key: 'phone', labelAr: 'الهاتف', labelEn: 'Phone' },
        { key: 'address', labelAr: 'العنوان', labelEn: 'Address' },
        { key: 'tax_number', labelAr: 'الرقم الضريبي', labelEn: 'Tax Number' },
        { key: 'credit_limit', labelAr: 'سقف الائتمان', labelEn: 'Credit Limit', type: 'number' }
      ],
      rows, summary: {}
    };
  }

  private static async getSalesByCustomerSummaryReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT c.name as customer_name, COUNT(s.invoice_id) as invoice_count, SUM(s.grand_total) as total_sales
      FROM sales_invoices s
      JOIN customers c ON s.customer_id = c.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
      GROUP BY c.name
      ORDER BY total_sales DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    return {
      titleAr: 'ملخص المبيعات حسب العميل', titleEn: 'Sales by Customer Summary',
      headers: [
        { key: 'customer_name', labelAr: 'اسم العميل', labelEn: 'Customer Name' },
        { key: 'invoice_count', labelAr: 'عدد الفواتير', labelEn: 'Invoice Count', type: 'number' },
        { key: 'total_sales', labelAr: 'إجمالي المبيعات', labelEn: 'Total Sales', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getDepositDetailReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT d.deposit_number, d.deposit_date, c.name as customer_name, d.amount, d.applied_amount,
             (d.amount - d.applied_amount) as unapplied_amount, d.status
      FROM customer_deposits d
      JOIN customers c ON d.customer_id = c.id
      WHERE d.deposit_date BETWEEN ? AND ?
      ORDER BY d.deposit_date DESC
    `;
    const rows = await dbService.query<any>(sql, [start, end]);
    return {
      titleAr: 'تفاصيل الدفعات المقدمة', titleEn: 'Deposit Detail',
      headers: [
        { key: 'deposit_number', labelAr: 'رقم الإيداع', labelEn: 'Deposit Number' },
        { key: 'deposit_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'customer_name', labelAr: 'اسم العميل', labelEn: 'Customer Name' },
        { key: 'amount', labelAr: 'المبلغ الأساسي', labelEn: 'Deposit Amount', type: 'currency' },
        { key: 'applied_amount', labelAr: 'المطبق علي فواتير', labelEn: 'Applied Amount', type: 'currency' },
        { key: 'unapplied_amount', labelAr: 'الرصيد المتبقي', labelEn: 'Unapplied Amount', type: 'currency' },
        { key: 'status', labelAr: 'الحالة', labelEn: 'Status' }
      ],
      rows, summary: {}
    };
  }

  private static async getEstimatesByCustomerReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT q.quote_number, q.quote_date, c.name as customer_name, q.total_amount, q.status
      FROM quotes q
      JOIN customers c ON q.customer_id = c.id
      WHERE q.quote_date BETWEEN ? AND ?
      ORDER BY q.quote_date DESC
    `;
    const rows = await dbService.query<any>(sql, [start, end]);
    return {
      titleAr: 'عروض الأسعار حسب العميل', titleEn: 'Estimates by Customer',
      headers: [
        { key: 'quote_number', labelAr: 'رقم العرض', labelEn: 'Quote Number' },
        { key: 'quote_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'customer_name', labelAr: 'اسم العميل', labelEn: 'Customer Name' },
        { key: 'total_amount', labelAr: 'المبلغ الإجمالي', labelEn: 'Total Amount', type: 'currency' },
        { key: 'status', labelAr: 'الحالة', labelEn: 'Status' }
      ],
      rows, summary: {}
    };
  }

  private static async getProductServiceListReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT code, name_ar, name_en, category, retail_price, current_stock, item_type
      FROM products
      WHERE company_id = ? AND deleted_at IS NULL
      ORDER BY code ASC
    `;
    const rows = await dbService.query<any>(sql, [companyId]);
    return {
      titleAr: 'قائمة المنتجات والخدمات', titleEn: 'Product/Service List',
      headers: [
        { key: 'code', labelAr: 'كود المنتج', labelEn: 'Product Code' },
        { key: 'name_ar', labelAr: 'الاسم بالعربية', labelEn: 'Name (Ar)' },
        { key: 'category', labelAr: 'التصنيف', labelEn: 'Category' },
        { key: 'item_type', labelAr: 'النوع', labelEn: 'Item Type' },
        { key: 'retail_price', labelAr: 'سعر البيع', labelEn: 'Retail Price', type: 'currency' },
        { key: 'current_stock', labelAr: 'المخزون الحالي', labelEn: 'Current Stock', type: 'number' }
      ],
      rows, summary: {}
    };
  }

  private static async getSalesByProductSummaryReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT p.code, p.name_ar as product_name, SUM(i.quantity) as total_quantity, SUM(i.subtotal) as total_revenue
      FROM sales_invoice_items i
      JOIN products p ON i.product_id = p.id
      JOIN sales_invoices s ON i.invoice_no = s.invoice_no
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
      GROUP BY p.code, p.name_ar
      ORDER BY total_revenue DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    return {
      titleAr: 'ملخص المبيعات حسب المنتج/الخدمة', titleEn: 'Sales by Product/Service Summary',
      headers: [
        { key: 'code', labelAr: 'كود المنتج', labelEn: 'Code' },
        { key: 'product_name', labelAr: 'اسم المنتج', labelEn: 'Product Name' },
        { key: 'total_quantity', labelAr: 'الكمية المباعة', labelEn: 'Total Qty', type: 'number' },
        { key: 'total_revenue', labelAr: 'إجمالي الإيراد', labelEn: 'Total Revenue', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getTransactionsByTagGroupReport(companyId: number): Promise<ReportOutput> {
    const sql = `
      SELECT t.name as tag_name, et.entity_type, et.entity_id, et.created_at
      FROM crm_entity_tags et
      JOIN crm_tags t ON et.tag_id = t.id
      ORDER BY t.name, et.created_at DESC
    `;
    const rows = await dbService.query<any>(sql, []);
    return {
      titleAr: 'قائمة المعاملات حسب الوسوم', titleEn: 'Transaction List by Tag Group',
      headers: [
        { key: 'tag_name', labelAr: 'اسم الوسم', labelEn: 'Tag Name' },
        { key: 'entity_type', labelAr: 'نوع السجل', labelEn: 'Entity Type' },
        { key: 'entity_id', labelAr: 'معرف المعاملة', labelEn: 'Entity ID' },
        { key: 'created_at', labelAr: 'تاريخ الربط', labelEn: 'Tagged Date', type: 'date' }
      ],
      rows, summary: {}
    };
  }

  private static async getSalesByCustomerDetailedReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT c.name as customer_name, s.invoice_no, s.invoice_date, s.grand_total, s.payment_status
      FROM sales_invoices s
      JOIN customers c ON s.customer_id = c.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
      ORDER BY c.name, s.invoice_date DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    return {
      titleAr: 'المبيعات حسب العميل تفصيلي', titleEn: 'Sales by Customer Detailed',
      headers: [
        { key: 'customer_name', labelAr: 'اسم العميل', labelEn: 'Customer Name' },
        { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No' },
        { key: 'invoice_date', labelAr: 'التاريخ', labelEn: 'Date', type: 'date' },
        { key: 'grand_total', labelAr: 'المجموع الإجمالي', labelEn: 'Grand Total', type: 'currency' },
        { key: 'payment_status', labelAr: 'حالة الدفع', labelEn: 'Payment Status' }
      ],
      rows, summary: {}
    };
  }

  private static async getSalesByItemDetailedReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT p.name_ar as product_name, i.invoice_no, i.quantity, i.unit_price, i.subtotal
      FROM sales_invoice_items i
      JOIN products p ON i.product_id = p.id
      JOIN sales_invoices s ON i.invoice_no = s.invoice_no
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
      ORDER BY p.name_ar, s.invoice_date DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    return {
      titleAr: 'المبيعات حسب الصنف تفصيلي', titleEn: 'Sales by Item Detailed',
      headers: [
        { key: 'product_name', labelAr: 'اسم الصنف', labelEn: 'Item Name' },
        { key: 'invoice_no', labelAr: 'رقم الفاتورة', labelEn: 'Invoice No' },
        { key: 'quantity', labelAr: 'الكمية', labelEn: 'Quantity', type: 'number' },
        { key: 'unit_price', labelAr: 'سعر الوحدة', labelEn: 'Unit Price', type: 'currency' },
        { key: 'subtotal', labelAr: 'المجموع الفرعي', labelEn: 'Subtotal', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getSalesBySalespersonReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT u.username as salesperson, COUNT(s.invoice_id) as invoice_count, SUM(s.grand_total) as total_sales
      FROM sales_invoices s
      JOIN users u ON s.salesperson_id = u.id
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
      GROUP BY u.username
      ORDER BY total_sales DESC
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    return {
      titleAr: 'المبيعات حسب مندوب المبيعات', titleEn: 'Sales by Sales Person',
      headers: [
        { key: 'salesperson', labelAr: 'مندوب المبيعات', labelEn: 'Sales Person' },
        { key: 'invoice_count', labelAr: 'عدد الفواتير', labelEn: 'Invoice Count', type: 'number' },
        { key: 'total_sales', labelAr: 'إجمالي المبيعات', labelEn: 'Total Sales', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getSalesSummaryOverallReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT COUNT(invoice_id) as total_invoices, SUM(subtotal) as subtotal, SUM(discount) as total_discount,
             SUM(tax) as total_tax, SUM(grand_total) as grand_total
      FROM sales_invoices
      WHERE company_id = ? AND invoice_date BETWEEN ? AND ? AND deleted_at IS NULL
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    return {
      titleAr: 'ملخص المبيعات الإجمالي', titleEn: 'Sales Summary Overall',
      headers: [
        { key: 'total_invoices', labelAr: 'عدد الفواتير', labelEn: 'Total Invoices', type: 'number' },
        { key: 'subtotal', labelAr: 'المجموع قبل الخصم', labelEn: 'Subtotal', type: 'currency' },
        { key: 'total_discount', labelAr: 'إجمالي الخصومات', labelEn: 'Total Discount', type: 'currency' },
        { key: 'total_tax', labelAr: 'إجمالي الضرائب', labelEn: 'Total Tax', type: 'currency' },
        { key: 'grand_total', labelAr: 'المجموع الإجمالي النهائي', labelEn: 'Grand Total', type: 'currency' }
      ],
      rows, summary: {}
    };
  }

  private static async getProfitByItemReport(companyId: number, start: string, end: string): Promise<ReportOutput> {
    const sql = `
      SELECT p.code, p.name_ar as product_name, SUM(i.quantity) as sold_qty, SUM(i.subtotal) as total_sales,
             SUM(i.cost_price * i.quantity) as total_cost,
             CASE WHEN SUM(i.cost_price) IS NULL OR SUM(i.cost_price) = 0 THEN 'UNAVAILABLE'
                  ELSE CAST(SUM(i.profit) AS VARCHAR) END as total_profit
      FROM sales_invoice_items i
      JOIN products p ON i.product_id = p.id
      JOIN sales_invoices s ON i.invoice_no = s.invoice_no
      WHERE s.company_id = ? AND s.invoice_date BETWEEN ? AND ? AND s.deleted_at IS NULL
      GROUP BY p.code, p.name_ar
    `;
    const rows = await dbService.query<any>(sql, [companyId, start, end]);
    return {
      titleAr: 'الربحية حسب الصنف', titleEn: 'Profit By Item',
      headers: [
        { key: 'code', labelAr: 'كود المنتج', labelEn: 'Code' },
        { key: 'product_name', labelAr: 'اسم المنتج', labelEn: 'Item Name' },
        { key: 'sold_qty', labelAr: 'الكمية المباعة', labelEn: 'Sold Qty', type: 'number' },
        { key: 'total_sales', labelAr: 'إجمالي المبيعات', labelEn: 'Total Sales', type: 'currency' },
        { key: 'total_cost', labelAr: 'إجمالي التكلفة', labelEn: 'Total Cost', type: 'currency' },
        { key: 'total_profit', labelAr: 'إجمالي الربح (أو غير متاح)', labelEn: 'Total Profit', type: 'text' }
      ],
      rows, summary: {}
    };
  }
}
