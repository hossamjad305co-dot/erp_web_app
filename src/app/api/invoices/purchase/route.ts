import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { InventoryEngine } from '@/services/inventory-engine';
import { AccountingEngine } from '@/services/accounting-engine';
import { getNextDocumentNumber } from '@/services/document-numbering';

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Purchase_Invoices', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية إضافة فواتير شراء' },
        { status: 403 }
      );
    }

    const {
      invoiceNo,
      invoiceDate,
      supplierId,
      paymentType, // 'Cash', 'Credit', 'Bank', 'Mixed'
      currency, // 'ILS', 'USD'
      exchangeRate,
      subtotal,
      discount,
      tax,
      taxRate,
      grandTotal,
      paidAmount,
      paymentAccount, // Cashbox (e.g. 1001), Bank (e.g. 1002), etc.
      paymentDate,
      paymentNotes,
      items // Array of { productId, quantity, unitPrice, unitUsed }
    } = await req.json();

    if (!invoiceNo || !supplierId || !paymentType || !currency || !items || items.length === 0) {
      return NextResponse.json(
        { message: 'Required purchase details or items are missing. / تفاصيل الفاتورة أو البنود ناقصة' },
        { status: 400 }
      );
    }

    const db = await getDb();
    const rate = Number(exchangeRate || 1.0);
    const paidAmt = Number(paidAmount || 0);
    const totalAmt = Number(grandTotal);

    // Validation rules
    if (paidAmt > totalAmt) {
      return NextResponse.json(
        { message: 'Paid amount cannot exceed invoice grand total. / لا يمكن أن يتجاوز المبلغ المدفوع إجمالي الفاتورة' },
        { status: 400 }
      );
    }

    // Determine payment status
    let paymentStatus = 'Unpaid';
    if (paidAmt === 0) {
      paymentStatus = 'Unpaid';
    } else if (paidAmt === totalAmt) {
      paymentStatus = 'Paid';
    } else {
      paymentStatus = 'Partial';
    }

    const remainingAmount = totalAmt - paidAmt;

    // Check duplicate invoice number
    const dup = await db.query<any>(
      `SELECT invoice_no FROM purchase_invoices WHERE invoice_no = ? AND company_id = ?`,
      [invoiceNo, user.companyId]
    );
    if (dup.length > 0) {
      return NextResponse.json(
        { message: 'Invoice number already exists. / رقم الفاتورة مكرر ومستخدم بالفعل' },
        { status: 409 }
      );
    }

    let voucherNo: string | null = null;

    // Start database transaction
    await db.beginTransaction();

    let journalId: string | null = null;
    let voucherJournalId: string | null = null;

    try {
      if (paidAmt > 0) {
        voucherNo = await getNextDocumentNumber(db, user.companyId, 'PAY');
      }

      // 1. Write Purchase Invoice Header
      await db.execute(
        `INSERT INTO purchase_invoices (
          invoice_no, company_id, invoice_date, supplier_id, payment_type, payment_status, currency, exchange_rate, 
          subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, payment_account, 
          payment_date, linked_payment_voucher_id, payment_notes, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          invoiceNo,
          user.companyId,
          invoiceDate,
          supplierId,
          paymentType,
          paymentStatus,
          currency,
          rate,
          subtotal || 0,
          discount || 0,
          tax || 0,
          taxRate !== undefined ? Number(taxRate) : 0.16,
          totalAmt,
          paidAmt,
          remainingAmount,
          paymentAccount || null,
          paymentAmtDate(paymentDate, invoiceDate),
          voucherNo,
          paymentNotes || null,
          `Purchase Invoice / فاتورة مشتريات رقم ${invoiceNo}`,
          user.username
        ]
      );

      // Fetch default warehouse for fallback
      const defaultWh = await db.query<any>(
        `SELECT id FROM warehouses WHERE company_id = ? AND is_default = 1 AND is_active = 1`,
        [user.companyId]
      );
      const defaultWhId = defaultWh.length > 0 ? defaultWh[0].id : null;

      // 2. Write items, update products cost price, and increment inventory stock
      for (const item of items) {
        const itemSubtotal = Number(item.quantity) * Number(item.unitPrice);
        let movementCostILS = Number(item.unitPrice) * rate;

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
            throw new Error('No active warehouse found. Please define a warehouse first. / لا يوجد مستودع نشط.');
          }
        }
        
        await db.execute(
          `INSERT INTO purchase_invoice_items (invoice_no, product_id, warehouse_id, quantity, unit_price, unit_used, subtotal) 
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [
            invoiceNo,
            item.productId,
            resolvedWarehouseId,
            item.quantity,
            item.unitPrice,
            item.unitUsed,
            itemSubtotal
          ]
        );

        // Update purchase price in product details
        const prodRows = await db.query<any>(
          `SELECT base_unit, conversion_factor FROM products WHERE id = ? AND company_id = ?`,
          [item.productId, user.companyId]
        );
        
        if (prodRows.length > 0) {
          const prod = prodRows[0];
          const factor = item.unitUsed === prod.base_unit ? 1.0 : (prod.conversion_factor || 1.0);
          
          const isCarton = item.unitUsed !== prod.base_unit;
          const cartonPriceILS = isCarton ? (Number(item.unitPrice) * rate) : (Number(item.unitPrice) * rate * factor);
          const baseCostILS = isCarton ? ((Number(item.unitPrice) * rate) / factor) : (Number(item.unitPrice) * rate);
          movementCostILS = baseCostILS;
          
          await db.execute(
            `UPDATE products SET purchase_price = ?, purchase_carton_price = ? WHERE id = ? AND company_id = ?`,
            [baseCostILS, cartonPriceILS, item.productId, user.companyId]
          );
        }

        // Record stock addition movement
        await InventoryEngine.recordMovement({
          companyId: user.companyId,
          productId: item.productId,
          warehouseId: resolvedWarehouseId,
          movementType: 'Purchase',
          refNo: invoiceNo,
          quantity: item.quantity,
          unitUsed: item.unitUsed,
          costPrice: movementCostILS,
          salesPrice: 0,
          notes: `Purchased via Purchase Invoice / مشتريات بموجب فاتورة رقم ${invoiceNo}`,
          operator: user.username
        }, db);
      }

      // 3. Compile Double-entry Journal Lines for Purchase Invoice (routed fully through Accounts Payable 2100)
      const grandTotalILS = totalAmt * rate;
      const jvLines = [];

      const inventoryAmountILS = (Number(subtotal) - Number(discount || 0)) * rate;
      const taxAmountILS = Number(tax || 0) * rate;

      // Debit: Inventory Asset (1300)
      jvLines.push({
        accountCode: '1300',
        debit: inventoryAmountILS,
        credit: 0,
        notes: `Purchase Inventory Asset (excl. VAT) / توريد مخازن فاتورة مشتريات رقم ${invoiceNo}`,
        currencyCode: currency,
        exchangeRate: rate,
        originalDebit: Number(subtotal) - Number(discount || 0),
        originalCredit: 0
      });

      if (taxAmountILS > 0) {
        // Debit: VAT Tax Liability (2200)
        jvLines.push({
          accountCode: '2200',
          debit: taxAmountILS,
          credit: 0,
          notes: `Input VAT paid on purchases / أمانات ضريبة المشتريات فاتورة رقم ${invoiceNo}`,
          currencyCode: currency,
          exchangeRate: rate,
          originalDebit: Number(tax || 0),
          originalCredit: 0
        });
      }

      // Credit: Accounts Payable (2100) for full invoice amount
      jvLines.push({
        accountCode: '2100',
        debit: 0,
        credit: grandTotalILS,
        notes: `Credit supplier account for Purchase Invoice / ذمم الموردين بموجب فاتورة رقم ${invoiceNo}`,
        currencyCode: currency,
        exchangeRate: rate,
        originalDebit: 0,
        originalCredit: totalAmt
      });

      // Post Purchase Invoice JV
      journalId = await AccountingEngine.postJournalEntry({
        companyId: user.companyId,
        entryDate: invoiceDate,
        refType: 'Invoice',
        refNo: invoiceNo,
        description: `Purchase Invoice / قيد فاتورة مشتريات رقم ${invoiceNo}`,
        operator: user.username,
        lines: jvLines
      }, db);

      // 4. Automatic Payment Voucher if paid amount > 0
      if (paidAmt > 0 && voucherNo) {
        const paidAmountILS = paidAmt * rate;
        const pAccount = paymentAccount || '1001';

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
            'Supplier',
            supplierId,
            paidAmt,
            'Payment',
            paymentNotes || `Auto Payment Voucher for Purchase Invoice / سند صرف تلقائي لفاتورة مشتريات رقم ${invoiceNo}`,
            currency,
            rate,
            user.username,
            'Purchase Invoice',
            invoiceNo,
            invoiceNo
          ]
        );

        // Fetch Supplier info for JV notes
        const suppRows = await db.query<any>(
          `SELECT name FROM suppliers WHERE id = ? AND company_id = ?`,
          [supplierId, user.companyId]
        );
        const supplierName = suppRows.length > 0 ? suppRows[0].name : '';

        // Voucher JV Lines
        const voucherJvLines = [
          // Debit: Supplier Payables Control (2100)
          {
            accountCode: '2100',
            debit: paidAmountILS,
            credit: 0,
            notes: `Supplier Payables Settlement / تسوية ذمم للمورد ${supplierName} بموجب فاتورة رقم ${invoiceNo}`,
            currencyCode: currency,
            exchangeRate: rate,
            originalDebit: paidAmt,
            originalCredit: 0
          },
          // Credit: selected Cash/Bank payment account
          {
            accountCode: pAccount,
            debit: 0,
            credit: paidAmountILS,
            notes: `Auto Payment Voucher / سند صرف تلقائي رقم ${voucherNo} - المورد: ${supplierName}`,
            currencyCode: currency,
            exchangeRate: rate,
            originalDebit: 0,
            originalCredit: paidAmt
          }
        ];

        // Post Payment Voucher JV
        voucherJournalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: paymentAmtDate(paymentDate, invoiceDate),
          refType: 'Voucher',
          refNo: voucherNo,
          description: `Payment Voucher / سند صرف رقم ${voucherNo} - فاتورة مشتريات: ${invoiceNo}`,
          operator: user.username,
          lines: voucherJvLines
        }, db);
      }

      // 5. Update Supplier Current Balance in base currency (ILS)
      const remainingAmountILS = remainingAmount * rate;
      await db.execute(
        `UPDATE suppliers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?`,
        [remainingAmountILS, supplierId, user.companyId]
      );

      // Log invoice post action in audit logs
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) VALUES (?, ?, ?, ?)`,
        [
          user.companyId,
          user.username,
          'Purchase Invoice Posted',
          `Posted purchase invoice ${invoiceNo} with status ${paymentStatus}. Paid: ${paidAmt} ${currency}, Remaining: ${remainingAmount} ${currency}.` +
          (voucherNo ? ` Automatically generated payment voucher ${voucherNo}.` : '')
        ]
      );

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
      message: 'Purchase invoice posted successfully / تم ترحيل فاتورة المشتريات والقيود بنجاح',
      invoiceNo,
      journalId,
      linkedPaymentVoucher: voucherNo,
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
    console.error('API Error in invoices/purchase/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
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
        `SELECT pi.*, s.name as supplier_name, s.code as supplier_code 
         FROM purchase_invoices pi
         LEFT JOIN suppliers s ON pi.supplier_id = s.id
         WHERE pi.invoice_no = ? AND pi.company_id = ?`,
        [invoiceNo, user.companyId]
      );

      if (invoiceRows.length === 0) {
        return NextResponse.json({ message: 'Invoice not found / الفاتورة غير موجودة' }, { status: 404 });
      }

      invoiceRows[0].taxRate = invoiceRows[0].tax_rate;

      const items = await db.query<any>(
        `SELECT pii.*, p.name_ar, p.name_en, p.code 
         FROM purchase_invoice_items pii
         JOIN products p ON pii.product_id = p.id
         WHERE pii.invoice_no = ?`,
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
        SELECT pi.*, s.name as supplier_name 
        FROM purchase_invoices pi
        LEFT JOIN suppliers s ON pi.supplier_id = s.id
        WHERE pi.company_id = ?
      `;
      const params: any[] = [user.companyId];

      if (search) {
        queryStr += ` AND (LOWER(pi.invoice_no) LIKE LOWER(?) OR LOWER(s.name) LIKE LOWER(?))`;
        const searchLike = `%${search}%`;
        params.push(searchLike, searchLike);
      }
      if (paymentStatus) {
        queryStr += ` AND pi.payment_status = ?`;
        params.push(paymentStatus);
      }
      if (paymentType) {
        queryStr += ` AND pi.payment_type = ?`;
        params.push(paymentType);
      }
      if (createdBy) {
        queryStr += ` AND pi.created_by = ?`;
        params.push(createdBy);
      }
      if (startDate) {
        queryStr += ` AND DATE(pi.invoice_date) >= DATE(?)`;
        params.push(startDate);
      }
      if (endDate) {
        queryStr += ` AND DATE(pi.invoice_date) <= DATE(?)`;
        params.push(endDate);
      }

      queryStr += ` ORDER BY pi.invoice_date DESC, pi.created_at DESC LIMIT ? OFFSET ?`;
      params.push(limit, offset);

      const invoices = await db.query<any>(queryStr, params);

      invoices.forEach((inv: any) => {
        inv.taxRate = inv.tax_rate;
      });

      // Get total count for pagination state
      let countSql = `
        SELECT COUNT(*) as total 
        FROM purchase_invoices pi
        LEFT JOIN suppliers s ON pi.supplier_id = s.id
        WHERE pi.company_id = ?
      `;
      const countParams: any[] = [user.companyId];
      if (search) {
        countSql += ` AND (LOWER(pi.invoice_no) LIKE LOWER(?) OR LOWER(s.name) LIKE LOWER(?))`;
        countParams.push(`%${search}%`, `%${search}%`);
      }
      if (paymentStatus) {
        countSql += ` AND pi.payment_status = ?`;
        countParams.push(paymentStatus);
      }
      if (paymentType) {
        countSql += ` AND pi.payment_type = ?`;
        countParams.push(paymentType);
      }
      if (createdBy) {
        countSql += ` AND pi.created_by = ?`;
        countParams.push(createdBy);
      }
      if (startDate) {
        countSql += ` AND DATE(pi.invoice_date) >= DATE(?)`;
        countParams.push(startDate);
      }
      if (endDate) {
        countSql += ` AND DATE(pi.invoice_date) <= DATE(?)`;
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
    console.error('API Error in invoices/purchase/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
