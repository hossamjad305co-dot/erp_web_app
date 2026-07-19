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

    const {
      type, // 'Sales' or 'Purchase'
      originalInvoiceNo,
      partnerId, // customerId or supplierId
      returnDate,
      paymentType, // 'Cash', 'Credit'
      refundMethod, // 'Cash' (refund cash), 'Store Credit' (credit balance)
      currency,
      exchangeRate,
      subtotal,
      discount,
      tax,
      taxRate,
      grandTotal,
      paymentAccount, // for cash refunds (e.g. 1001 or 1002)
      reason,
      notes,
      items // Array of { productId, quantity, unitPrice, unitUsed }
    } = await req.json();

    if (!type || !partnerId || !items || items.length === 0) {
      return NextResponse.json({ message: 'Required fields are missing.' }, { status: 400 });
    }

    const db = await getDb();
    const rate = Number(exchangeRate || 1.0);
    const totalAmt = Number(grandTotal);

    // Verify permissions
    const permissionModule = type === 'Sales' ? 'Sales_Invoices' : 'Purchase_Invoices';
    const isAuthorized = await hasApiPermission(user, permissionModule, 'add');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied: Insufficient permissions.' }, { status: 403 });
    }

    // 1. Validate returned quantity against original invoice (if originalInvoiceNo is provided)
    if (originalInvoiceNo) {
      const origItemTable = type === 'Sales' ? 'sales_invoice_items' : 'purchase_invoice_items';
      for (const item of items) {
        const origItems = await db.query<any>(
          `SELECT quantity FROM ${origItemTable} WHERE invoice_no = ? AND product_id = ?`,
          [originalInvoiceNo, item.productId]
        );
        const origQty = origItems.length > 0 ? origItems[0].quantity : 0;
        
        // Sum any already returned quantities for this product and invoice
        const returnTable = type === 'Sales' ? 'sales_returns' : 'purchase_returns';
        const returnItemTable = type === 'Sales' ? 'sales_return_items' : 'purchase_return_items';
        const returnColumn = type === 'Sales' ? 'return_no' : 'return_no';
        
        const prevReturns = await db.query<any>(
          `SELECT SUM(ri.quantity) as total_returned 
           FROM ${returnItemTable} ri
           JOIN ${returnTable} r ON ri.return_no = r.return_no
           WHERE r.original_invoice_no = ? AND ri.product_id = ? AND r.company_id = ?`,
          [originalInvoiceNo, item.productId, user.companyId]
        );
        const prevQty = prevReturns.length > 0 ? (prevReturns[0].total_returned || 0) : 0;

        if (Number(item.quantity) + prevQty > origQty) {
          return NextResponse.json(
            { message: `Return quantity (${item.quantity}) exceeds original invoiced quantity (${origQty}) minus previous returns (${prevQty}) for product ID ${item.productId}.` },
            { status: 400 }
          );
        }
      }
    }

    let returnNo = '';

    // Start transaction
    await db.beginTransaction();
    try {
      returnNo = await getNextDocumentNumber(db, user.companyId, type === 'Sales' ? 'SRET' : 'PRET');

      // 3. Write Return Header
      if (type === 'Sales') {
        await db.execute(
          `INSERT INTO sales_returns (
            return_no, company_id, return_date, original_invoice_no, customer_id, payment_type, 
            currency, exchange_rate, subtotal, discount, tax, tax_rate, grand_total, refund_method, reason, notes, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            returnNo,
            user.companyId,
            returnDate,
            originalInvoiceNo || null,
            partnerId,
            paymentType,
            currency,
            rate,
            subtotal || 0,
            discount || 0,
            tax || 0,
            taxRate !== undefined ? Number(taxRate) : 0.16,
            totalAmt,
            refundMethod,
            reason || null,
            notes || `Sales Return / مردودات مبيعات رقم ${returnNo}`,
            user.username
          ]
        );
      } else {
        await db.execute(
          `INSERT INTO purchase_returns (
            return_no, company_id, return_date, original_invoice_no, supplier_id, payment_type, 
            currency, exchange_rate, subtotal, discount, tax, tax_rate, grand_total, refund_method, reason, notes, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            returnNo,
            user.companyId,
            returnDate,
            originalInvoiceNo || null,
            partnerId,
            paymentType,
            currency,
            rate,
            subtotal || 0,
            discount || 0,
            tax || 0,
            taxRate !== undefined ? Number(taxRate) : 0.16,
            totalAmt,
            refundMethod,
            reason || null,
            notes || `Purchase Return / مردودات مشتريات رقم ${returnNo}`,
            user.username
          ]
        );
      }

      // Fetch default warehouse for fallback
      const defaultWh = await db.query<any>(
        `SELECT id FROM warehouses WHERE company_id = ? AND is_default = 1 AND is_active = 1`,
        [user.companyId]
      );
      const defaultWhId = defaultWh.length > 0 ? defaultWh[0].id : null;

      // 4. Write return items and adjust stock levels
      const returnItemTable = type === 'Sales' ? 'sales_return_items' : 'purchase_return_items';
      let totalCostILS = 0;

      for (const item of items) {
        const itemSubtotal = Number(item.quantity) * Number(item.unitPrice);
        
        // Fetch product cost price for sales returns profit calculation
        const prodRows = await db.query<any>(
          `SELECT code, purchase_price, base_unit, conversion_factor FROM products WHERE id = ? AND company_id = ?`,
          [item.productId, user.companyId]
        );
        const prod = prodRows[0];
        const factor = item.unitUsed === prod.base_unit ? 1.0 : (prod.conversion_factor || 1.0);
        const costPriceILS = prod.purchase_price || 0;
        const baseQty = Number(item.quantity) * factor;
        const itemCostILS = baseQty * costPriceILS;
        totalCostILS += itemCostILS;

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

        // If purchase return, stock goes DOWN, so we must check if there is enough stock in the selected warehouse
        if (type === 'Purchase') {
          const negStockSetting = await db.query<any>(
            `SELECT value FROM settings WHERE name = 'Allow Negative Stock' AND company_id = ?`,
            [user.companyId]
          );
          const allowNegativeStock = negStockSetting.length > 0 && negStockSetting[0].value === 'Yes';
          
          const pwsRows = await db.query<any>(
            `SELECT quantity_on_hand FROM product_warehouse_stock 
             WHERE company_id = ? AND product_id = ? AND warehouse_id = ?`,
            [user.companyId, item.productId, resolvedWarehouseId]
          );
          const availableWhStock = pwsRows.length > 0 ? parseFloat(pwsRows[0].quantity_on_hand || 0) : 0;
          
          if (availableWhStock < baseQty && !allowNegativeStock) {
            throw new Error(`Insufficient stock in selected warehouse for purchase return of product ${prod.code}. Available: ${availableWhStock}, Requested: ${baseQty}`);
          }
        }

        if (type === 'Sales') {
          await db.execute(
            `INSERT INTO sales_return_items (return_no, product_id, warehouse_id, quantity, unit_price, unit_used, subtotal, cost_price, profit) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
            [
              returnNo,
              item.productId,
              resolvedWarehouseId,
              item.quantity,
              item.unitPrice,
              item.unitUsed,
              itemSubtotal,
              costPriceILS,
              (itemSubtotal * rate) - itemCostILS
            ]
          );
        } else {
          await db.execute(
            `INSERT INTO purchase_return_items (return_no, product_id, warehouse_id, quantity, unit_price, unit_used, subtotal) 
             VALUES (?, ?, ?, ?, ?, ?, ?);`,
            [
              returnNo,
              item.productId,
              resolvedWarehouseId,
              item.quantity,
              item.unitPrice,
              item.unitUsed,
              itemSubtotal
            ]
          );
        }

        // Adjust stock
        // Sales Return: stock goes UP. Purchase Return: stock goes DOWN.
        await InventoryEngine.recordMovement({
          companyId: user.companyId,
          productId: item.productId,
          warehouseId: resolvedWarehouseId,
          movementType: type === 'Sales' ? 'Sale Return' : 'Purchase Return',
          refNo: returnNo,
          quantity: item.quantity,
          unitUsed: item.unitUsed,
          costPrice: costPriceILS,
          salesPrice: type === 'Sales' ? item.unitPrice : 0,
          notes: `Return Document / مردودات بموجب سند رقم ${returnNo}`,
          operator: user.username
        }, db);
      }

      // 5. Compile Double-Entry Accounting entries
      const grandTotalILS = totalAmt * rate;
      const subtotalILS = (Number(subtotal) - Number(discount || 0)) * rate;
      const taxAmountILS = Number(tax || 0) * rate;
      const jvLines = [];

      if (type === 'Sales') {
        // Sales Return: Debit Sales Returns Revenue 4002, Debit VAT Tax Liability 2200
        // Credit: Customer Receivables 1200 (if Store Credit) or Cashbox/Bank (if Cash refund)
        jvLines.push({
          accountCode: '4002', // Sales Returns
          debit: subtotalILS,
          credit: 0,
          notes: `Sales Returns (excl. VAT) / مردودات مبيعات سند رقم ${returnNo}`,
          currencyCode: currency,
          exchangeRate: rate,
          originalDebit: Number(subtotal) - Number(discount || 0),
          originalCredit: 0
        });

        if (taxAmountILS > 0) {
          jvLines.push({
            accountCode: '2200', // VAT Liability
            debit: taxAmountILS,
            credit: 0,
            notes: `VAT Tax Reversed on returns / عكس ضريبة المبيعات سند رقم ${returnNo}`,
            currencyCode: currency,
            exchangeRate: rate,
            originalDebit: Number(tax || 0),
            originalCredit: 0
          });
        }

        const refundAccount = refundMethod === 'Store Credit' ? '1200' : (paymentAccount || '1001');
        jvLines.push({
          accountCode: refundAccount,
          debit: 0,
          credit: grandTotalILS,
          notes: refundMethod === 'Store Credit' 
            ? `Customer account credit for returns / قيد ذمة العميل لمردودات مبيعات رقم ${returnNo}`
            : `Cash refund for sales return / دفع نقدي مردودات مبيعات رقم ${returnNo}`,
          currencyCode: currency,
          exchangeRate: rate,
          originalDebit: 0,
          originalCredit: totalAmt
        });

        // Reverse COGS: Debit Inventory 1300, Credit COGS 5003
        if (totalCostILS > 0) {
          jvLines.push({
            accountCode: '1300',
            debit: totalCostILS,
            credit: 0,
            notes: `Restock inventory value / إرجاع قيمة بضاعة للمخازن سند رقم ${returnNo}`,
            currencyCode: 'ILS',
            exchangeRate: 1.0,
            originalDebit: totalCostILS,
            originalCredit: 0
          });
          jvLines.push({
            accountCode: '5003',
            debit: 0,
            credit: totalCostILS,
            notes: `COGS reversal / عكس تكلفة المبيعات سند رقم ${returnNo}`,
            currencyCode: 'ILS',
            exchangeRate: 1.0,
            originalDebit: 0,
            originalCredit: totalCostILS
          });
        }
      } else {
        // Purchase Return: Debit Supplier Payables 2100 (if Credit) or Debit Cashbox/Bank (if Cash refund)
        // Credit: Purchase Returns 5002, Credit VAT Liability 2200
        const refundAccount = refundMethod === 'Store Credit' ? '2100' : (paymentAccount || '1001');
        jvLines.push({
          accountCode: refundAccount,
          debit: grandTotalILS,
          credit: 0,
          notes: refundMethod === 'Store Credit'
            ? `Debit supplier account for returns / قيد ذمة المورد لمردودات مشتريات رقم ${returnNo}`
            : `Cash refund received for purchase return / قبض نقدي مردودات مشتريات رقم ${returnNo}`,
          currencyCode: currency,
          exchangeRate: rate,
          originalDebit: totalAmt,
          originalCredit: 0
        });

        jvLines.push({
          accountCode: '5002', // Purchase Returns
          debit: 0,
          credit: subtotalILS,
          notes: `Purchase Returns (excl. VAT) / مردودات مشتريات سند رقم ${returnNo}`,
          currencyCode: currency,
          exchangeRate: rate,
          originalDebit: 0,
          originalCredit: Number(subtotal) - Number(discount || 0)
        });

        if (taxAmountILS > 0) {
          jvLines.push({
            accountCode: '2200',
            debit: 0,
            credit: taxAmountILS,
            notes: `Input VAT reversed on returns / عكس ضريبة المشتريات سند رقم ${returnNo}`,
            currencyCode: currency,
            exchangeRate: rate,
            originalDebit: 0,
            originalCredit: Number(tax || 0)
          });
        }
      }

      // Post JV
      const journalId = await AccountingEngine.postJournalEntry({
        companyId: user.companyId,
        entryDate: returnDate,
        refType: 'Invoice',
        refNo: returnNo,
        description: `${type === 'Sales' ? 'Sales' : 'Purchase'} Return Invoice / قيد مردودات رقم ${returnNo}`,
        operator: user.username,
        lines: jvLines
      }, db);

      // 6. Update Customer/Supplier Balance in profile if refund method is Store Credit
      if (refundMethod === 'Store Credit') {
        if (type === 'Sales') {
          // Decrement customer outstanding balance
          await db.execute(
            `UPDATE customers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?`,
            [grandTotalILS, partnerId, user.companyId]
          );
        } else {
          // Decrement supplier outstanding balance
          await db.execute(
            `UPDATE suppliers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?`,
            [grandTotalILS, partnerId, user.companyId]
          );
        }
      }

      // 7. Write Cashbox Transaction if refund method is Cash
      if (refundMethod === 'Cash') {
        const pAccount = paymentAccount || '1001';
        await db.execute(
          `INSERT INTO cashbox_transactions (
            company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, 
            notes, currency, exchange_rate, created_by, source_type, source_id, invoice_no
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            user.companyId,
            returnNo,
            returnDate,
            pAccount,
            type === 'Sales' ? 'Customer' : 'Supplier',
            partnerId,
            totalAmt,
            type === 'Sales' ? 'Payment' : 'Receipt', // Sales return refund pays cash OUT (Payment). Purchase return refund gets cash IN (Receipt).
            notes || `${type === 'Sales' ? 'Refund Cash for Sales Return' : 'Refund Cash Received for Purchase Return'} رقم ${returnNo}`,
            currency,
            rate,
            user.username,
            type === 'Sales' ? 'Sales Return' : 'Purchase Return',
            returnNo,
            originalInvoiceNo || null
          ]
        );
      }

      // Log action
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details) VALUES (?, ?, ?, ?)`,
        [
          user.companyId,
          user.username,
          type === 'Sales' ? 'Sales Return Posted' : 'Purchase Return Posted',
          `Posted return invoice ${returnNo} for ${type === 'Sales' ? 'Customer' : 'Supplier'} ID ${partnerId}. Total: ${totalAmt} ${currency}.`
        ]
      );

      await db.commit();
      
      return NextResponse.json({
        message: 'Return invoice posted successfully / تم ترحيل فاتورة المردودات بنجاح',
        returnNo,
        journalId
      });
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
    console.error('API Error in invoices/returns/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'Sales';
    const returnNo = searchParams.get('returnNo');

    const db = await getDb();

    if (returnNo) {
      const table = type === 'Sales' ? 'sales_returns' : 'purchase_returns';
      const partnerJoin = type === 'Sales' ? 'customers c ON r.customer_id = c.id' : 'suppliers s ON r.supplier_id = s.id';
      const selectFields = type === 'Sales' ? 'r.*, c.name as customer_name, c.code as customer_code' : 'r.*, s.name as supplier_name, s.code as supplier_code';

      const rows = await db.query<any>(
        `SELECT ${selectFields} FROM ${table} r
         LEFT JOIN ${partnerJoin}
         WHERE r.return_no = ? AND r.company_id = ?`,
        [returnNo, user.companyId]
      );

      if (rows.length === 0) {
        return NextResponse.json({ message: 'Return not found' }, { status: 404 });
      }

      const itemTable = type === 'Sales' ? 'sales_return_items' : 'purchase_return_items';
      const items = await db.query<any>(
        `SELECT ri.*, p.name_ar, p.name_en, p.code 
         FROM ${itemTable} ri
         JOIN products p ON ri.product_id = p.id
         WHERE ri.return_no = ?`,
        [returnNo]
      );

      return NextResponse.json({ returnInvoice: rows[0], items });
    } else {
      const table = type === 'Sales' ? 'sales_returns' : 'purchase_returns';
      const partnerJoin = type === 'Sales' ? 'customers c ON r.customer_id = c.id' : 'suppliers s ON r.supplier_id = s.id';
      const selectFields = type === 'Sales' ? 'r.*, c.name as customer_name' : 'r.*, s.name as supplier_name';

      const returns = await db.query<any>(
        `SELECT ${selectFields} FROM ${table} r
         LEFT JOIN ${partnerJoin}
         WHERE r.company_id = ?
         ORDER BY r.return_date DESC`,
        [user.companyId]
      );

      return NextResponse.json({ returns });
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
    console.error('API Error in invoices/returns/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
