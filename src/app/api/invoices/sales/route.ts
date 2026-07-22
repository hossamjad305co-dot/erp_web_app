import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { InventoryEngine } from '@/services/inventory-engine';
import { AccountingEngine } from '@/services/accounting-engine';
import { getNextDocumentNumber } from '@/services/document-numbering';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production') {
    AccountingEngine.testFailPoint = req.headers.get('x-test-fail-point') || null;
    InventoryEngine.testFailPoint = req.headers.get('x-test-fail-point') || null;
  }

  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Sales_Invoices', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة فواتير بيع' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const {
      invoiceNo,
      invoiceDate,
      customerId,
      paymentType, // 'Cash', 'Credit', 'Bank', 'Mixed'
      currency, // 'ILS', 'USD'
      exchangeRate,
      subtotal,
      discount,
      tax,
      taxRate,
      grandTotal,
      paidAmount,
      paymentAccount, // '1001', '1002', etc.
      paymentDate,
      paymentNotes,
      items, // Array of { productId, quantity, unitPrice, unitUsed }
      keepChange,
      tableNumber,
      waiterName
    } = body;

    if (!invoiceNo || !customerId || !paymentType || !currency || !items || items.length === 0) {
      return NextResponse.json(
        { message: 'Required invoice details or items are missing. / تفاصيل الفاتورة أو البنود ناقصة' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const rate = Number(exchangeRate || 1.0);
    const paidAmt = Number(paidAmount || 0);
    const totalAmt = Number(grandTotal);

    const isKeepChange = Number(keepChange || 0) === 1 || keepChange === true;
    const changeAmt = paidAmt > totalAmt ? (paidAmt - totalAmt) : 0;

    // Determine payment status and actual cash received/remaining amount
    let paymentStatus = 'Unpaid';
    let remainingAmount = 0;
    let actualPaidAmountForInvoice = paidAmt;

    if (paidAmt === 0) {
      paymentStatus = 'Unpaid';
      remainingAmount = totalAmt;
    } else if (paidAmt >= totalAmt) {
      paymentStatus = 'Paid';
      if (isKeepChange) {
        remainingAmount = totalAmt - paidAmt; // Negative value (credited to customer balance)
        actualPaidAmountForInvoice = paidAmt;
      } else {
        remainingAmount = 0;
        actualPaidAmountForInvoice = totalAmt; // returned change
      }
    } else {
      paymentStatus = 'Partial';
      remainingAmount = totalAmt - paidAmt;
      actualPaidAmountForInvoice = paidAmt;
    }

    // Check duplicate invoice number
    const dup = await db.query<any>(
      `SELECT invoice_no FROM sales_invoices WHERE invoice_no = ? AND company_id = ?`,
      [invoiceNo, user.companyId]
    );
    if (dup.length > 0) {
      return NextResponse.json(
        { message: 'Invoice number already exists. / رقم الفاتورة مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    // 1. Fetch products to get cost prices and verify stock availability
    let totalCostILS = 0;
    const itemsWithCosts = [];
    
    // Fetch negative stock settings
    const negStockSetting = await db.query<any>(
      `SELECT value FROM settings WHERE name = 'Allow Negative Stock' AND company_id = ?`,
      [user.companyId]
    );
    const allowNegativeStock = negStockSetting.length > 0 && negStockSetting[0].value === 'Yes';
    
    // Fetch default warehouse for fallback
    const defaultWh = await db.query<any>(
      `SELECT id FROM warehouses WHERE company_id = ? AND is_default = 1 AND is_active = 1`,
      [user.companyId]
    );
    const defaultWhId = defaultWh.length > 0 ? defaultWh[0].id : null;

    for (const item of items) {
      const prodRows = await db.query<any>(
        `SELECT id, code, purchase_price, current_stock, base_unit, conversion_factor 
         FROM products WHERE id = ? AND company_id = ?`,
        [item.productId, user.companyId]
      );
      
      if (prodRows.length === 0) {
        return NextResponse.json({ message: `Product ID ${item.productId} not found.` }, { status: 404 });
      }
      
      const prod = prodRows[0];
      const factor = item.unitUsed === prod.base_unit ? 1.0 : (prod.conversion_factor || 1.0);
      const qtyBase = Number(item.quantity) * factor;

      // Resolve warehouse ID
      let resolvedWarehouseId = item.warehouseId ? Number(item.warehouseId) : defaultWhId;
      if (!resolvedWarehouseId) {
        const anyWh = await db.query<any>(
          `SELECT id FROM warehouses WHERE company_id = ? AND is_active = 1 LIMIT 1`,
          [user.companyId]
        );
        if (anyWh.length > 0) {
          resolvedWarehouseId = anyWh[0].id;
        } else {
          return NextResponse.json({ message: `No active warehouse found. Please define a warehouse first. / لا يوجد مستودع نشط.` }, { status: 400 });
        }
      }

      // Check stock availability in the selected warehouse
      const pwsRows = await db.query<any>(
        `SELECT quantity_on_hand FROM product_warehouse_stock 
         WHERE company_id = ? AND product_id = ? AND warehouse_id = ?`,
        [user.companyId, item.productId, resolvedWarehouseId]
      );
      const availableWhStock = pwsRows.length > 0 ? parseFloat(pwsRows[0].quantity_on_hand || 0) : 0;

      if (availableWhStock < qtyBase && !allowNegativeStock) {
        return NextResponse.json(
          { message: `Insufficient stock in selected warehouse for product ${prod.code}. Available: ${availableWhStock}, Requested: ${qtyBase} / لا يوجد كمية كافية بالمستودع المحدد للبيع` },
          { status: 400 }
        );
      }

      const costPriceILS = prod.purchase_price || 0;
      const itemSubtotal = Number(item.quantity) * Number(item.unitPrice);
      const itemCostILS = qtyBase * costPriceILS;
      
      totalCostILS += itemCostILS;
      
      itemsWithCosts.push({
        ...item,
        warehouseId: resolvedWarehouseId,
        costPrice: costPriceILS,
        subtotal: itemSubtotal,
        profit: (itemSubtotal * rate) - itemCostILS // Profit in ILS base
      });
    }

    let voucherNo: string | null = null;

    if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && req.headers.get('x-test-fail-point')) {
      const fp = req.headers.get('x-test-fail-point');
      AccountingEngine.testFailPoint = fp;
      InventoryEngine.testFailPoint = fp;
    }

    // Start database transaction for complete integrity
    await db.beginTransaction();

    if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && req.headers.get('x-test-fail-point') === 'ATOM-001') {
      throw new Error('Test Failure: ATOM-001 before any write.');
    }

    let journalId: string | null = null;
    let voucherJournalId: string | null = null;

    try {
      if (actualPaidAmountForInvoice > 0) {
        voucherNo = await getNextDocumentNumber(db, user.companyId, 'REC');
      }

      // 2. Write Invoice Header to DB
      await db.execute(
        `INSERT INTO sales_invoices (
          invoice_no, company_id, invoice_date, customer_id, payment_type, payment_status, currency, exchange_rate, 
          subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, payment_account, 
          payment_date, linked_receipt_voucher_id, payment_notes, notes, created_by, keep_change, change_amount, table_number, waiter_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          invoiceNo,
          user.companyId,
          invoiceDate,
          customerId,
          paymentType,
          paymentStatus,
          currency,
          rate,
          subtotal || 0,
          discount || 0,
          tax || 0,
          taxRate !== undefined ? Number(taxRate) : 0.16,
          totalAmt,
          actualPaidAmountForInvoice,
          remainingAmount,
          paymentAccount || null,
          paymentAmtDate(paymentDate, invoiceDate),
          voucherNo,
          paymentNotes || null,
          `Sales Invoice / فاتورة مبيعات رقم ${invoiceNo}`,
          user.username,
          isKeepChange ? 1 : 0,
          changeAmt,
          tableNumber || null,
          waiterName || null
        ]
      );

      if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && req.headers.get('x-test-fail-point') === 'ATOM-002') {
        throw new Error('Test Failure: ATOM-002 after document header creation.');
      }

      // 3. Write items and execute stock deduction movements
      for (const item of itemsWithCosts) {
        await db.execute(
          `INSERT INTO sales_invoice_items (invoice_no, product_id, warehouse_id, quantity, unit_price, unit_used, subtotal, cost_price, profit) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            invoiceNo,
            item.productId,
            item.warehouseId,
            item.quantity,
            item.unitPrice,
            item.unitUsed,
            item.subtotal,
            item.costPrice,
            item.profit
          ]
        );

        // Decrement stock and log movement
        await InventoryEngine.recordMovement({
          companyId: user.companyId,
          productId: item.productId,
          warehouseId: item.warehouseId,
          movementType: 'Sale',
          refNo: invoiceNo,
          quantity: item.quantity,
          unitUsed: item.unitUsed,
          costPrice: item.costPrice,
          salesPrice: item.unitPrice,
          notes: `Sold via Sales Invoice / مبيعات بموجب فاتورة رقم ${invoiceNo}`,
          operator: user.username
        }, db);
      }

      // 4. Compile Double-entry Journal Lines for Invoice (Full amount routed through Customer Receivables 1200)
      const grandTotalILS = totalAmt * rate;
      const jvLines = [];

      // Debit Customer A/R (1200) for full invoice amount
      jvLines.push({
        accountCode: '1200',
        debit: grandTotalILS,
        credit: 0,
        notes: `Customer A/R debit for Sales Invoice / مبيعات بموجب فاتورة رقم ${invoiceNo}`,
        currencyCode: currency,
        exchangeRate: rate,
        originalDebit: totalAmt,
        originalCredit: 0
      });

      const revenueAmountILS = (Number(subtotal) - Number(discount || 0)) * rate;
      const taxAmountILS = Number(tax || 0) * rate;

      // Credit Sales Revenue account (4001)
      jvLines.push({
        accountCode: '4001',
        debit: 0,
        credit: revenueAmountILS,
        notes: `Sales Revenue (excl. VAT) / إيرادات مبيعات فاتورة رقم ${invoiceNo}`,
        currencyCode: currency,
        exchangeRate: rate,
        originalDebit: 0,
        originalCredit: Number(subtotal) - Number(discount || 0)
      });

      if (taxAmountILS > 0) {
        // Credit VAT Tax Liability using configurable account
        const vatAccount = await db.query<any>(
          `SELECT value FROM settings WHERE name = 'VAT Account' AND company_id = ?`,
          [user.companyId]
        );
        const accountCode = vatAccount.length > 0 ? vatAccount[0].value : '2200';
        jvLines.push({
          accountCode,
          debit: 0,
          credit: taxAmountILS,
          notes: `VAT Tax Collected / أمانات ضريبة المبيعات فاتورة رقم ${invoiceNo}`,
          currencyCode: currency,
          exchangeRate: rate,
          originalDebit: 0,
          originalCredit: Number(tax || 0)
        });
      }

      // Cost of Goods Sold (COGS) postings
      if (totalCostILS > 0) {
        jvLines.push({
          accountCode: '5003',
          debit: totalCostILS,
          credit: 0,
          notes: `COGS for Invoice / تكلفة المبيعات لفاتورة رقم ${invoiceNo}`,
          currencyCode: 'ILS',
          exchangeRate: 1.0,
          originalDebit: totalCostILS,
          originalCredit: 0
        });
        jvLines.push({
          accountCode: '1300',
          debit: 0,
          credit: totalCostILS,
          notes: `Inventory reduction cost / تخفيض بضاعة مخازن لفاتورة رقم ${invoiceNo}`,
          currencyCode: 'ILS',
          exchangeRate: 1.0,
          originalDebit: 0,
          originalCredit: totalCostILS
        });
      }

      // Post invoice JV (already does its own transaction internally, but since we are wrapped in outer transaction, it works cleanly)
      journalId = await AccountingEngine.postJournalEntry({
        companyId: user.companyId,
        entryDate: invoiceDate,
        refType: 'Invoice',
        refNo: invoiceNo,
        description: `Sales Invoice / قيد فاتورة مبيعات رقم ${invoiceNo}`,
        operator: user.username,
        lines: jvLines
      }, db);

      // 5. Automatic Receipt Voucher if paid amount > 0
      if (actualPaidAmountForInvoice > 0 && voucherNo) {
        const paidAmountILS = actualPaidAmountForInvoice * rate;
        const pAccount = paymentAccount || '1001'; // Fallback to Cashbox

        // Write Cashbox Transaction
        await db.execute(
          `INSERT INTO cashbox_transactions (
            company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, 
            notes, currency, exchange_rate, created_by, source_type, source_id, invoice_no
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            user.companyId,
            voucherNo,
            paymentAmtDate(paymentDate, invoiceDate),
            pAccount,
            'Customer',
            customerId,
            actualPaidAmountForInvoice,
            'Receipt',
            paymentNotes || `Auto Receipt Voucher for Sales Invoice / سند قبض تلقائي لفاتورة مبيعات رقم ${invoiceNo}`,
            currency,
            rate,
            user.username,
            'Sales Invoice',
            invoiceNo,
            invoiceNo
          ]
        );

        if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && req.headers.get('x-test-fail-point') === 'ATOM-007') {
          throw new Error('Test Failure: ATOM-007 after cashbox transaction.');
        }

        // Fetch Customer info for JV notes
        const custRows = await db.query<any>(
          `SELECT name FROM customers WHERE id = ? AND company_id = ?`,
          [customerId, user.companyId]
        );
        const customerName = custRows.length > 0 ? custRows[0].name : '';

        // Voucher JV Lines
        const voucherJvLines = [
          // Debit: selected Cash/Bank payment account
          {
            accountCode: pAccount,
            debit: paidAmountILS,
            credit: 0,
            notes: `Auto Receipt Voucher / سند قبض تلقائي رقم ${voucherNo} - العميل: ${customerName}`,
            currencyCode: currency,
            exchangeRate: rate,
            originalDebit: actualPaidAmountForInvoice,
            originalCredit: 0
          },
          // Credit: Customer Receivables Control (1200)
          {
            accountCode: '1200',
            debit: 0,
            credit: paidAmountILS,
            notes: `Customer Receivables Settlement / تسوية ذمم للعميل ${customerName} بموجب فاتورة رقم ${invoiceNo}`,
            currencyCode: currency,
            exchangeRate: rate,
            originalDebit: 0,
            originalCredit: actualPaidAmountForInvoice
          }
        ];

        // Post Receipt Voucher JV
        voucherJournalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: paymentAmtDate(paymentDate, invoiceDate),
          refType: 'Voucher',
          refNo: voucherNo,
          description: `Receipt Voucher / سند قبض رقم ${voucherNo} - فاتورة مبيعات: ${invoiceNo}`,
          operator: user.username,
          lines: voucherJvLines
        }, db);
      }

      // 6. Update Customer Current Balance in base currency (ILS)
      const remainingAmountILS = remainingAmount * rate;
      await db.execute(
        `UPDATE customers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?`,
        [remainingAmountILS, customerId, user.companyId]
      );

      // Log invoice post action in audit logs
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) VALUES (?, ?, ?, ?)`,
        [
          user.companyId,
          user.username,
          'Sales Invoice Posted',
          `Posted sales invoice ${invoiceNo} with status ${paymentStatus}. Paid: ${paidAmt} ${currency}, Remaining: ${remainingAmount} ${currency}.` +
          (voucherNo ? ` Automatically generated receipt voucher ${voucherNo}.` : '')
        ]
      );

      if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && req.headers.get('x-test-fail-point') === 'ATOM-008') {
        throw new Error('Test Failure: ATOM-008 immediately before COMMIT.');
      }

      await db.commit();
    } catch (txErr) {
    if (txErr && ((txErr as any).name === 'MaintenanceModeError' || (txErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (txErr as any).messageAr || (txErr as any).message,
        messageEn: (txErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
      await db.rollback();
      throw txErr;
    }

    return NextResponse.json({
      message: 'Sales invoice posted successfully / تم ترحيل فاتورة المبيعات والقيود بنجاح',
      invoiceNo,
      journalId,
      linkedReceiptVoucher: voucherNo,
      voucherJournalId
    });
  } catch (err) {
    if (err && ((err as any).name === 'MaintenanceModeError' || (err as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (err as any).messageAr || (err as any).message,
        messageEn: (err as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
    console.error('API Error in invoices/sales/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  } finally {
    AccountingEngine.testFailPoint = null;
    InventoryEngine.testFailPoint = null;
  }
}

function paymentAmtDate(paymentDate: string | undefined, invoiceDate: string): string {
  if (paymentDate && paymentDate.trim() !== '') {
    return paymentDate;
  }
  return invoiceDate;
}

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const invoiceNo = searchParams.get('invoiceNo');

    const db = await getDb();

    if (invoiceNo) {
      const invoiceRows = await db.query<any>(
        `SELECT si.*, c.name as customer_name, c.code as customer_code 
         FROM sales_invoices si
         LEFT JOIN customers c ON si.customer_id = c.id
         WHERE si.invoice_no = ? AND si.company_id = ?`,
        [invoiceNo, user.companyId]
      );

      if (invoiceRows.length === 0) {
        return NextResponse.json({ message: 'Invoice not found / الفاتورة غير موجودة' }, { status: 404 });
      }

      invoiceRows[0].taxRate = invoiceRows[0].tax_rate;

      const items = await db.query<any>(
        `SELECT sii.*, p.name_ar, p.name_en, p.code 
         FROM sales_invoice_items sii
         JOIN products p ON sii.product_id = p.id
         WHERE sii.invoice_no = ?`,
        [invoiceNo]
      );

      return NextResponse.json({ invoice: invoiceRows[0], items });
    } else {
      const { searchParams } = new URL(req.url);
      const search = searchParams.get('search') || '';
      const limit = Number(searchParams.get('limit') || '25');
      const offset = Number(searchParams.get('offset') || '0');
      const paymentStatus = searchParams.get('paymentStatus') || '';
      const paymentType = searchParams.get('paymentType') || '';
      const createdBy = searchParams.get('createdBy') || '';
      const startDate = searchParams.get('startDate') || '';
      const endDate = searchParams.get('endDate') || '';

      let queryStr = `
        SELECT si.*, c.name as customer_name 
        FROM sales_invoices si
        LEFT JOIN customers c ON si.customer_id = c.id
        WHERE si.company_id = ?
      `;
      const params: any[] = [user.companyId];

      if (search) {
        queryStr += ` AND (LOWER(si.invoice_no) LIKE LOWER(?) OR LOWER(c.name) LIKE LOWER(?))`;
        const searchLike = `%${search}%`;
        params.push(searchLike, searchLike);
      }
      if (paymentStatus) {
        queryStr += ` AND si.payment_status = ?`;
        params.push(paymentStatus);
      }
      if (paymentType) {
        queryStr += ` AND si.payment_type = ?`;
        params.push(paymentType);
      }
      if (createdBy) {
        queryStr += ` AND si.created_by = ?`;
        params.push(createdBy);
      }
      if (startDate) {
        queryStr += ` AND DATE(si.invoice_date) >= DATE(?)`;
        params.push(startDate);
      }
      if (endDate) {
        queryStr += ` AND DATE(si.invoice_date) <= DATE(?)`;
        params.push(endDate);
      }

      queryStr += ` ORDER BY si.invoice_date DESC, si.created_at DESC LIMIT ? OFFSET ?`;
      params.push(limit, offset);

      const invoices = await db.query<any>(queryStr, params);

      invoices.forEach((inv: any) => {
        inv.taxRate = inv.tax_rate;
      });

      // Get total count for pagination state
      let countSql = `
        SELECT COUNT(*) as total 
        FROM sales_invoices si
        LEFT JOIN customers c ON si.customer_id = c.id
        WHERE si.company_id = ?
      `;
      const countParams: any[] = [user.companyId];
      if (search) {
        countSql += ` AND (LOWER(si.invoice_no) LIKE LOWER(?) OR LOWER(c.name) LIKE LOWER(?))`;
        countParams.push(`%${search}%`, `%${search}%`);
      }
      if (paymentStatus) {
        countSql += ` AND si.payment_status = ?`;
        countParams.push(paymentStatus);
      }
      if (paymentType) {
        countSql += ` AND si.payment_type = ?`;
        countParams.push(paymentType);
      }
      if (createdBy) {
        countSql += ` AND si.created_by = ?`;
        countParams.push(createdBy);
      }
      if (startDate) {
        countSql += ` AND DATE(si.invoice_date) >= DATE(?)`;
        countParams.push(startDate);
      }
      if (endDate) {
        countSql += ` AND DATE(si.invoice_date) <= DATE(?)`;
        countParams.push(endDate);
      }

      const countRows = await db.query<any>(countSql, countParams);
      const totalCount = Number(countRows[0]?.total || 0);

      return NextResponse.json({ invoices, totalCount });
    }
  } catch (err) {
    if (err && ((err as any).name === 'MaintenanceModeError' || (err as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (err as any).messageAr || (err as any).message,
        messageEn: (err as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
    console.error('API Error in invoices/sales/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
