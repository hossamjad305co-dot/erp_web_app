import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/services/db';
import { InventoryEngine } from '@/services/inventory-engine';
import { AccountingEngine } from '@/services/accounting-engine';
import { getNextDocumentNumber } from '@/services/document-numbering';
import { handleApiRoute } from '@/services/route-helper';
import { hasApiPermission, withContext } from '@/services/api-guard';
import { z } from 'zod';

const EditInvoiceSchema = z.object({
  invoiceNo: z.string().min(1),
  type: z.enum(['Sales', 'Purchase']),
  option: z.union([z.number(), z.undefined()]),
  invoiceDate: z.string(),
  customerId: z.union([z.number(), z.null()]).optional(),
  supplierId: z.union([z.number(), z.null()]).optional(),
  paymentType: z.string().optional(),
  currency: z.string().optional(),
  exchangeRate: z.union([z.number(), z.string()]).optional(),
  subtotal: z.number(),
  discount: z.number(),
  tax: z.number(),
  taxRate: z.union([z.number(), z.string()]).optional(),
  grandTotal: z.number(),
  paidAmount: z.number().optional(),
  paymentAccount: z.string().nullable().optional(),
  paymentDate: z.string().optional(),
  paymentNotes: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  items: z.array(z.object({
    productId: z.number(),
    quantity: z.number(),
    unitPrice: z.number(),
    unitUsed: z.string(),
    costPrice: z.number().optional(),
    warehouseId: z.number().nullable().optional()
  })).min(1)
});

const POST_handler = handleApiRoute(
  {
    requireAuth: true,
    schema: EditInvoiceSchema
  },
  async (req, { body, user }) => {
    const {
      invoiceNo,
      type, // 'Sales' or 'Purchase'
      option,
      invoiceDate,
      customerId,
      supplierId,
      paymentType,
      currency,
      exchangeRate,
      subtotal,
      discount,
      tax,
      taxRate,
      grandTotal,
      paidAmount,
      paymentAccount,
      paymentDate,
      paymentNotes,
      notes,
      items
    } = body;

    const db = await getDb();
    const rate = Number(exchangeRate || 1.0);
    const newPaidAmt = Number(paidAmount || 0);
    const newTotalAmt = Number(grandTotal);
    const newRemainingAmt = newTotalAmt - newPaidAmt;

    // Check permissions
    const permissionModule = type === 'Sales' ? 'Sales_Invoices' : 'Purchase_Invoices';
    const isAuthorized = await hasApiPermission(user, permissionModule, 'edit');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied: Insufficient permissions.' }, { status: 403 });
    }

    // 1. Fetch original invoice header
    const table = type === 'Sales' ? 'sales_invoices' : 'purchase_invoices';
    const originalRows = await db.query<any>(
      `SELECT * FROM ${table} WHERE invoice_no = ? AND company_id = ?`,
      [invoiceNo, user.companyId]
    );
    if (originalRows.length === 0) {
      return NextResponse.json({ message: 'Invoice not found.' }, { status: 404 });
    }
    const orig = originalRows[0];
    const origPaidAmt = orig.paid_amount || 0;
    const origTotalAmt = orig.grand_total || 0;
    const origPaymentAccount = orig.payment_account;
    const origPaymentType = orig.payment_type;
    const origPaymentDate = orig.payment_date;
    const origRate = Number(orig.exchange_rate || 1.0);
    const linkedVoucherId = type === 'Sales' ? orig.linked_receipt_voucher_id : orig.linked_payment_voucher_id;

    // Check if payment section is edited
    const isPaymentEdited = 
      newPaidAmt !== origPaidAmt || 
      paymentType !== origPaymentType || 
      paymentAccount !== origPaymentAccount ||
      (paymentDate && paymentDate.split('T')[0] !== (origPaymentDate ? origPaymentDate.split('T')[0] : ''));

    // If payment section is edited and invoice has payment records, and user has not selected an option yet, prompt them!
    if (isPaymentEdited && origPaidAmt > 0 && linkedVoucherId && option === undefined) {
      return NextResponse.json({
        warning: true,
        message: 'This invoice has payment records. Do you want to update the linked voucher or create an adjustment voucher? / هذه الفاتورة لها سجلات دفع مرتبطة. هل تريد تحديث السند المرتبط أم إنشاء سند تسوية؟'
      });
    }

    // 2. Load original items to calculate stock revert difference
    const itemTable = type === 'Sales' ? 'sales_invoice_items' : 'purchase_invoice_items';
    const origItems = await db.query<any>(
      `SELECT * FROM ${itemTable} WHERE invoice_no = ?`,
      [invoiceNo]
    );

    // 3. Option 1: Update linked voucher (Full Revert and Repost)
    if (option === 1 || !isPaymentEdited || origPaidAmt === 0) {
      await db.beginTransaction();
      try {
        // A. Revert stock levels
        for (const origItem of origItems) {
          const prodRows = await db.query<any>(
            `SELECT base_unit, conversion_factor, current_stock FROM products WHERE id = ? AND company_id = ?`,
            [origItem.product_id, user.companyId]
          );
          if (prodRows.length > 0) {
            const prod = prodRows[0];
            const factor = origItem.unit_used === prod.base_unit ? 1.0 : (prod.conversion_factor || 1.0);
            const baseQty = Number(origItem.quantity) * factor;

            // Revert: add back for sales, subtract for purchases
            const revertAdj = type === 'Sales' ? baseQty : -baseQty;
            
            // Revert on products table
            await db.execute(
              `UPDATE products SET current_stock = current_stock + ? WHERE id = ? AND company_id = ?`,
              [revertAdj, origItem.product_id, user.companyId]
            );

            // Revert on product_warehouse_stock table
            if (origItem.warehouse_id) {
              await db.execute(
                `UPDATE product_warehouse_stock 
                 SET quantity_on_hand = quantity_on_hand + ? 
                 WHERE product_id = ? AND warehouse_id = ? AND company_id = ?`,
                [revertAdj, origItem.product_id, origItem.warehouse_id, user.companyId]
              );
            }

            // Log inventory movement for reversion
            await db.execute(
              `INSERT INTO inventory_movements (company_id, product_id, warehouse_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by) 
               VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?);`,
              [
                user.companyId,
                origItem.product_id,
                origItem.warehouse_id,
                type === 'Sales' ? 'Sale Return' : 'Purchase Return',
                invoiceNo,
                baseQty,
                origItem.cost_price || 0,
                origItem.unit_price || 0,
                `Edit Invoice Revert / تعديل فاتورة - إرجاع كمية للمخزن`,
                user.username
              ]
            );
          }
        }

        // B. Revert original invoice accounting JV
        const origJvs = await db.query<any>(
          `SELECT journal_id FROM journal_entries WHERE ref_type = 'Invoice' AND ref_no = ? AND company_id = ?`,
          [invoiceNo, user.companyId]
        );
        if (origJvs.length > 0) {
          await AccountingEngine.reverseJournalEntry(user.companyId, origJvs[0].journal_id, db);
        }

        // C. Revert linked voucher and its JV (if exists)
        if (linkedVoucherId) {
          const voucherJvs = await db.query<any>(
            `SELECT journal_id FROM journal_entries WHERE ref_type = 'Voucher' AND ref_no = ? AND company_id = ?`,
            [linkedVoucherId, user.companyId]
          );
          if (voucherJvs.length > 0) {
            await AccountingEngine.reverseJournalEntry(user.companyId, voucherJvs[0].journal_id, db);
          }
          // Delete from cashbox
          await db.execute(
            `DELETE FROM cashbox_transactions WHERE ref_no = ? AND company_id = ?`,
            [linkedVoucherId, user.companyId]
          );
        }

        // D. Revert customer/supplier outstanding balance
        const origRemaining = origTotalAmt - origPaidAmt;
        const origRemainingILS = origRemaining * origRate;
        if (type === 'Sales') {
          await db.execute(
            `UPDATE customers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?`,
            [origRemainingILS, customerId, user.companyId]
          );
        } else {
          await db.execute(
            `UPDATE suppliers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?`,
            [origRemainingILS, supplierId, user.companyId]
          );
        }

        // E. Save updated invoice header
        const linkedVoucherField = type === 'Sales' ? 'linked_receipt_voucher_id' : 'linked_payment_voucher_id';
        
        // Generate new voucher number if paidAmt > 0 (and option === 1 or we need a new payment voucher)
        let newVoucherNo: string | null = null;
        if (newPaidAmt > 0) {
          newVoucherNo = await getNextDocumentNumber(db, user.companyId, type === 'Sales' ? 'REC' : 'PAY');
        }

        // Update header fields
        await db.execute(
          `UPDATE ${table} SET 
            invoice_date = ?, customer_id = ${type === 'Sales' ? '?' : 'customer_id'}, supplier_id = ${type === 'Purchase' ? '?' : 'supplier_id'},
            payment_type = ?, payment_status = ?, currency = ?, exchange_rate = ?, 
            subtotal = ?, discount = ?, tax = ?, tax_rate = ?, grand_total = ?, paid_amount = ?, remaining_amount = ?, 
            payment_account = ?, payment_date = ?, ${linkedVoucherField} = ?, payment_notes = ?, notes = ?, created_by = ?
          WHERE invoice_no = ? AND company_id = ?`,
          [
            invoiceDate,
            type === 'Sales' ? customerId : supplierId,
            paymentType,
            paymentStatus(newPaidAmt, newTotalAmt),
            currency,
            rate,
            subtotal || 0,
            discount || 0,
            tax || 0,
            taxRate !== undefined ? Number(taxRate) : 0.16,
            newTotalAmt,
            newPaidAmt,
            newRemainingAmt,
            paymentAccount || null,
            paymentAmtDate(paymentDate, invoiceDate),
            newVoucherNo,
            paymentNotes || null,
            notes || `${type === 'Sales' ? 'Sales' : 'Purchase'} Invoice updated`,
            user.username,
            invoiceNo,
            user.companyId
          ]
        );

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

        // F. Delete old items and insert new items
        await db.execute(`DELETE FROM ${itemTable} WHERE invoice_no = ?`, [invoiceNo]);

        let totalCostILS = 0;
        for (const item of items) {
          const itemSubtotal = Number(item.quantity) * Number(item.unitPrice);
          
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

          if (type === 'Sales') {
            const prodRows = await db.query<any>(
              `SELECT code, purchase_price, base_unit, conversion_factor, current_stock FROM products WHERE id = ? AND company_id = ?`,
              [item.productId, user.companyId]
            );
            const prod = prodRows[0];
            const factor = item.unitUsed === prod.base_unit ? 1.0 : (prod.conversion_factor || 1.0);
            const qtyBase = Number(item.quantity) * factor;

            // Check stock availability in the selected warehouse
            const pwsRows = await db.query<any>(
              `SELECT quantity_on_hand FROM product_warehouse_stock 
               WHERE company_id = ? AND product_id = ? AND warehouse_id = ?`,
              [user.companyId, item.productId, resolvedWarehouseId]
            );
            const availableWhStock = pwsRows.length > 0 ? parseFloat(pwsRows[0].quantity_on_hand || 0) : 0;

            if (availableWhStock < qtyBase && !allowNegativeStock) {
              throw new Error(`Insufficient stock in selected warehouse for product ${prod.code}. Available: ${availableWhStock}, Requested: ${qtyBase}`);
            }

            const costPriceILS = prod.purchase_price || 0;
            const itemCostILS = qtyBase * costPriceILS;
            totalCostILS += itemCostILS;

            await db.execute(
              `INSERT INTO sales_invoice_items (invoice_no, product_id, warehouse_id, quantity, unit_price, unit_used, subtotal, cost_price, profit) 
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
              [
                invoiceNo,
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

            await InventoryEngine.recordMovement({
              companyId: user.companyId,
              productId: item.productId,
              warehouseId: resolvedWarehouseId,
              movementType: 'Sale',
              refNo: invoiceNo,
              quantity: item.quantity,
              unitUsed: item.unitUsed,
              costPrice: costPriceILS,
              salesPrice: item.unitPrice,
              notes: `Sold via Sales Invoice (Edited) / تعديل مبيعات فاتورة رقم ${invoiceNo}`,
              operator: user.username
            }, db);
          } else {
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

            // Update product cost price
            const prodRows = await db.query<any>(
              `SELECT base_unit, conversion_factor FROM products WHERE id = ? AND company_id = ?`,
              [item.productId, user.companyId]
            );
            const prod = prodRows[0];
            const factor = item.unitUsed === prod.base_unit ? 1.0 : (prod.conversion_factor || 1.0);
            const baseCostILS = (Number(item.unitPrice) * rate) / factor;

            await db.execute(
              `UPDATE products SET purchase_price = ? WHERE id = ? AND company_id = ?`,
              [baseCostILS, item.productId, user.companyId]
            );

            await InventoryEngine.recordMovement({
              companyId: user.companyId,
              productId: item.productId,
              warehouseId: resolvedWarehouseId,
              movementType: 'Purchase',
              refNo: invoiceNo,
              quantity: item.quantity,
              unitUsed: item.unitUsed,
              costPrice: baseCostILS,
              salesPrice: 0,
              notes: `Purchased via Purchase Invoice (Edited) / تعديل مشتريات فاتورة رقم ${invoiceNo}`,
              operator: user.username
            }, db);
          }
        }

        // G. Post new invoice JV
        const grandTotalILS = newTotalAmt * rate;
        const jvLines = [];

        if (type === 'Sales') {
          // Debit Customer A/R (1200) for full invoice amount
          jvLines.push({
            accountCode: '1200',
            debit: grandTotalILS,
            credit: 0,
            notes: `Customer A/R debit for Sales Invoice / مبيعات بموجب فاتورة رقم ${invoiceNo}`
          });

          const revenueAmountILS = (Number(subtotal) - Number(discount || 0)) * rate;
          const taxAmountILS = Number(tax || 0) * rate;

          jvLines.push({
            accountCode: '4001',
            debit: 0,
            credit: revenueAmountILS,
            notes: `Sales Revenue (excl. VAT) / إيرادات مبيعات فاتورة رقم ${invoiceNo}`
          });

          if (taxAmountILS > 0) {
            jvLines.push({
              accountCode: '2200',
              debit: 0,
              credit: taxAmountILS,
              notes: `VAT Tax Collected / أمانات ضريبة المبيعات فاتورة رقم ${invoiceNo}`
            });
          }

          if (totalCostILS > 0) {
            jvLines.push({
              accountCode: '5003',
              debit: totalCostILS,
              credit: 0,
              notes: `COGS for Invoice / تكلفة المبيعات لفاتورة رقم ${invoiceNo}`
            });
            jvLines.push({
              accountCode: '1300',
              debit: 0,
              credit: totalCostILS,
              notes: `Inventory reduction cost / تخفيض بضاعة مخازن لفاتورة رقم ${invoiceNo}`
            });
          }
        } else {
          // Purchase
          const inventoryAmountILS = (Number(subtotal) - Number(discount || 0)) * rate;
          const taxAmountILS = Number(tax || 0) * rate;

          jvLines.push({
            accountCode: '1300',
            debit: inventoryAmountILS,
            credit: 0,
            notes: `Purchase Inventory Asset (excl. VAT) / توريد مخازن فاتورة مشتريات رقم ${invoiceNo}`
          });

          if (taxAmountILS > 0) {
            jvLines.push({
              accountCode: '2200',
              debit: taxAmountILS,
              credit: 0,
              notes: `Input VAT paid on purchases / أمانات ضريبة المشتريات فاتورة رقم ${invoiceNo}`
            });
          }

          jvLines.push({
            accountCode: '2100',
            debit: 0,
            credit: grandTotalILS,
            notes: `Credit supplier account for Purchase Invoice / ذمم الموردين بموجب فاتورة رقم ${invoiceNo}`
          });
        }

        const invoiceJournalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: invoiceDate,
          refType: 'Invoice',
          refNo: invoiceNo,
          description: `${type === 'Sales' ? 'Sales' : 'Purchase'} Invoice (Edited) / تعديل قيد فاتورة رقم ${invoiceNo}`,
          operator: user.username,
          lines: jvLines
        }, db);

        // H. Create new voucher if paidAmt > 0
        if (newPaidAmt > 0 && newVoucherNo) {
          const paidAmountILS = newPaidAmt * rate;
          const pAccount = paymentAccount || '1001';

          await db.execute(
            `INSERT INTO cashbox_transactions (
              company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, 
              notes, currency, exchange_rate, created_by, source_type, source_id, invoice_no
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
            [
              user.companyId,
              newVoucherNo,
              paymentAmtDate(paymentDate, invoiceDate),
              pAccount,
              type === 'Sales' ? 'Customer' : 'Supplier',
              type === 'Sales' ? customerId : supplierId,
              newPaidAmt,
              type === 'Sales' ? 'Receipt' : 'Payment',
              paymentNotes || `Auto Voucher for Invoice (Edited) / سند تلقائي لتعديل فاتورة رقم ${invoiceNo}`,
              currency,
              rate,
              user.username,
              type === 'Sales' ? 'Sales Invoice' : 'Purchase Invoice',
              invoiceNo,
              invoiceNo
            ]
          );

          let partyName = '';
          if (type === 'Sales') {
            const custRows = await db.query<any>(`SELECT name FROM customers WHERE id = ? AND company_id = ?`, [customerId, user.companyId]);
            partyName = custRows.length > 0 ? custRows[0].name : '';
          } else {
            const suppRows = await db.query<any>(`SELECT name FROM suppliers WHERE id = ? AND company_id = ?`, [supplierId, user.companyId]);
            partyName = suppRows.length > 0 ? suppRows[0].name : '';
          }

          const voucherJvLines = type === 'Sales' ? [
            {
              accountCode: pAccount,
              debit: paidAmountILS,
              credit: 0,
              notes: `Auto Receipt Voucher / سند قبض تلقائي رقم ${newVoucherNo} - العميل: ${partyName}`
            },
            {
              accountCode: '1200',
              debit: 0,
              credit: paidAmountILS,
              notes: `Customer Receivables Settlement / تسوية ذمم للعميل ${partyName} بموجب فاتورة رقم ${invoiceNo}`
            }
          ] : [
            {
              accountCode: '2100',
              debit: paidAmountILS,
              credit: 0,
              notes: `Supplier Payables Settlement / تسوية ذمم للمورد ${partyName} بموجب فاتورة رقم ${invoiceNo}`
            },
            {
              accountCode: pAccount,
              debit: 0,
              credit: paidAmountILS,
              notes: `Auto Payment Voucher / سند صرف تلقائي رقم ${newVoucherNo} - المورد: ${partyName}`
            }
          ];

          await AccountingEngine.postJournalEntry({
            companyId: user.companyId,
            entryDate: paymentAmtDate(paymentDate, invoiceDate),
            refType: 'Voucher',
            refNo: newVoucherNo,
            description: `${type === 'Sales' ? 'Receipt' : 'Payment'} Voucher / سند رقم ${newVoucherNo} - فاتورة: ${invoiceNo}`,
            operator: user.username,
            lines: voucherJvLines
          }, db);
        }

        // I. Update Customer/Supplier Balance
        if (type === 'Sales') {
          await db.execute(
            `UPDATE customers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?`,
            [newRemainingAmt * rate, customerId, user.companyId]
          );
        } else {
          await db.execute(
            `UPDATE suppliers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?`,
            [newRemainingAmt * rate, supplierId, user.companyId]
          );
        }

        // Log edit action
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details) VALUES (?, ?, ?, ?)`,
          [
            user.companyId,
            user.username,
            'Invoice Edited (Option 1)',
            `Edited invoice ${invoiceNo} (Option 1: Updated linked voucher). Grand total changed from ${origTotalAmt} to ${newTotalAmt}. Paid changed from ${origPaidAmt} to ${newPaidAmt}. New voucher: ${newVoucherNo || 'None'}.`
          ]
        );

        await db.commit();
      } catch (txErr) {
        await db.rollback();
        throw txErr;
      }
    }

    // 4. Option 2: Create Adjustment Voucher
    else if (option === 2) {
      await db.beginTransaction();
      try {
        // A. Adjust stock levels for items difference
        for (const item of items) {
          const origItem = origItems.find((o: any) => o.product_id === item.productId);
          const origQty = origItem ? origItem.quantity : 0;
          const qtyDiff = Number(item.quantity) - origQty;

          if (qtyDiff !== 0) {
            const prodRows = await db.query<any>(
              `SELECT base_unit, conversion_factor FROM products WHERE id = ? AND company_id = ?`,
              [item.productId, user.companyId]
            );
            if (prodRows.length > 0) {
              let resolvedWhId = item.warehouseId || (origItem ? origItem.warehouse_id : null);
              if (!resolvedWhId) {
                const defaultWh = await db.query<any>(
                  `SELECT id FROM warehouses WHERE company_id = ? AND is_default = 1 AND is_active = 1`,
                  [user.companyId]
                );
                resolvedWhId = defaultWh.length > 0 ? defaultWh[0].id : null;
              }

              await InventoryEngine.recordMovement({
                companyId: user.companyId,
                productId: item.productId,
                warehouseId: resolvedWhId || undefined,
                movementType: type === 'Sales' ? (qtyDiff > 0 ? 'Sale' : 'Sale Return') : (qtyDiff > 0 ? 'Purchase' : 'Purchase Return'),
                refNo: invoiceNo,
                quantity: Math.abs(qtyDiff),
                unitUsed: item.unitUsed,
                notes: `Invoice Edit Adjustment / تسوية تعديل فاتورة`,
                operator: user.username
              }, db);
            }
          }
        }

        // Delete deleted items from stock
        for (const origItem of origItems) {
          const newItem = items.find((i: any) => i.productId === origItem.product_id);
          if (!newItem) {
            const prodRows = await db.query<any>(
              `SELECT base_unit, conversion_factor FROM products WHERE id = ? AND company_id = ?`,
              [origItem.product_id, user.companyId]
            );
            if (prodRows.length > 0) {
              const prod = prodRows[0];
              const factor = origItem.unit_used === prod.base_unit ? 1.0 : (prod.conversion_factor || 1.0);
              const baseQty = Number(origItem.quantity) * factor;

              const revertAdj = type === 'Sales' ? baseQty : -baseQty;
              await db.execute(
                `UPDATE products SET current_stock = current_stock + ? WHERE id = ? AND company_id = ?`,
                [revertAdj, origItem.product_id, user.companyId]
              );

              if (origItem.warehouse_id) {
                await db.execute(
                  `UPDATE product_warehouse_stock SET quantity_on_hand = quantity_on_hand + ? 
                   WHERE product_id = ? AND warehouse_id = ? AND company_id = ?`,
                  [revertAdj, origItem.product_id, origItem.warehouse_id, user.companyId]
                );
              }

              // Log inventory movement for reversion
              await db.execute(
                `INSERT INTO inventory_movements (company_id, product_id, warehouse_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by) 
                 VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?);`,
                [
                  user.companyId,
                  origItem.product_id,
                  origItem.warehouse_id,
                  type === 'Sales' ? 'Sale Return' : 'Purchase Return',
                  invoiceNo,
                  baseQty,
                  origItem.cost_price || 0,
                  origItem.unit_price || 0,
                  `Invoice Edit Removed Item / حذف صنف من الفاتورة`,
                  user.username
                ]
              );
            }
          }
        }

        // B. Post Adjusting JV for Invoice Total difference
        const grandTotalDiff = newTotalAmt - origTotalAmt;
        if (grandTotalDiff !== 0) {
          const diffILS = grandTotalDiff * rate;
          const jvLines = [];

          if (type === 'Sales') {
            jvLines.push({
              accountCode: '1200',
              debit: diffILS > 0 ? diffILS : 0,
              credit: diffILS < 0 ? Math.abs(diffILS) : 0,
              notes: `Adjusting JV for Sales Invoice total change / تسوية تعديل إجمالي الفاتورة`
            });

            const revDiff = (subtotal - (orig.subtotal || 0) - (discount - (orig.discount || 0))) * rate;
            const taxDiff = (tax - (orig.tax || 0)) * rate;

            jvLines.push({
              accountCode: '4001',
              debit: revDiff < 0 ? Math.abs(revDiff) : 0,
              credit: revDiff > 0 ? revDiff : 0,
              notes: `Adjusting Sales Revenue / تسوية إيرادات`
            });

            if (taxDiff !== 0) {
              jvLines.push({
                accountCode: '2200',
                debit: taxDiff < 0 ? Math.abs(taxDiff) : 0,
                credit: taxDiff > 0 ? taxDiff : 0,
                notes: `Adjusting VAT / تسوية ضريبة`
              });
            }
          } else {
            // Purchase
            const invDiffILS = (subtotal - (orig.subtotal || 0) - (discount - (orig.discount || 0))) * rate;
            const taxDiff = (tax - (orig.tax || 0)) * rate;

            jvLines.push({
              accountCode: '1300',
              debit: invDiffILS > 0 ? invDiffILS : 0,
              credit: invDiffILS < 0 ? Math.abs(invDiffILS) : 0,
              notes: `Adjusting Inventory Cost / تسوية تكلفة مخزون`
            });

            if (taxDiff !== 0) {
              jvLines.push({
                accountCode: '2200',
                debit: taxDiff > 0 ? taxDiff : 0,
                credit: taxDiff < 0 ? Math.abs(taxDiff) : 0,
                notes: `Adjusting Input VAT / تسوية ضريبة مدخلات`
              });
            }

            jvLines.push({
              accountCode: '2100',
              debit: diffILS < 0 ? Math.abs(diffILS) : 0,
              credit: diffILS > 0 ? diffILS : 0,
              notes: `Adjusting Supplier Payables / تسوية ذمم موردين`
            });
          }

          await AccountingEngine.postJournalEntry({
            companyId: user.companyId,
            entryDate: invoiceDate,
            refType: 'Invoice',
            refNo: invoiceNo,
            description: `Adjusting JV for Invoice total change / تسوية تعديل فاتورة رقم ${invoiceNo}`,
            operator: user.username,
            lines: jvLines
          }, db);
        }

        // C. Adjusting Voucher for payment difference
        const paidDiff = newPaidAmt - origPaidAmt;
        let adjVoucherNo: string | null = null;

        if (paidDiff !== 0) {
          const adjVoucherType = type === 'Sales' ? 'Receipt' : 'Payment';
          adjVoucherNo = await getNextDocumentNumber(db, user.companyId, type === 'Sales' ? 'RECADJ' : 'PAYADJ');

          const pAccount = paymentAccount || '1001';
          const paidDiffILS = paidDiff * rate;

          await db.execute(
            `INSERT INTO cashbox_transactions (
              company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, 
              notes, currency, exchange_rate, created_by, source_type, source_id, invoice_no
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
            [
              user.companyId,
              adjVoucherNo,
              paymentAmtDate(paymentDate, invoiceDate),
              pAccount,
              type === 'Sales' ? 'Customer' : 'Supplier',
              type === 'Sales' ? customerId : supplierId,
              paidDiff,
              adjVoucherType,
              paymentNotes || `Adjusting Voucher for invoice edit / سند تسوية تعديل دفعة فاتورة رقم ${invoiceNo}`,
              currency,
              rate,
              user.username,
              type === 'Sales' ? 'Sales Invoice' : 'Purchase Invoice',
              invoiceNo,
              invoiceNo
            ]
          );

          let partyName = '';
          if (type === 'Sales') {
            const custRows = await db.query<any>(`SELECT name FROM customers WHERE id = ? AND company_id = ?`, [customerId, user.companyId]);
            partyName = custRows.length > 0 ? custRows[0].name : '';
          } else {
            const suppRows = await db.query<any>(`SELECT name FROM suppliers WHERE id = ? AND company_id = ?`, [supplierId, user.companyId]);
            partyName = suppRows.length > 0 ? suppRows[0].name : '';
          }

          let adjVoucherJvLines = [];
          if (type === 'Sales') {
            adjVoucherJvLines = [
              {
                accountCode: pAccount,
                debit: paidDiffILS > 0 ? paidDiffILS : 0,
                credit: paidDiffILS < 0 ? Math.abs(paidDiffILS) : 0,
                notes: `Payment adjustment Debit / تسوية تعديل الصندوق`
              },
              {
                accountCode: '1200',
                debit: paidDiffILS < 0 ? Math.abs(paidDiffILS) : 0,
                credit: paidDiffILS > 0 ? paidDiffILS : 0,
                notes: `Payment adjustment Credit / تسوية ذمم مدينين`
              }
            ];
          } else {
            adjVoucherJvLines = [
              {
                accountCode: '2100',
                debit: paidDiffILS > 0 ? paidDiffILS : 0,
                credit: paidDiffILS < 0 ? Math.abs(paidDiffILS) : 0,
                notes: `Payment adjustment Debit / تسوية ذمم دائنين`
              },
              {
                accountCode: pAccount,
                debit: paidDiffILS < 0 ? Math.abs(paidDiffILS) : 0,
                credit: paidDiffILS > 0 ? paidDiffILS : 0,
                notes: `Payment adjustment Credit / تسوية تعديل الصندوق`
              }
            ];
          }

          await AccountingEngine.postJournalEntry({
            companyId: user.companyId,
            entryDate: paymentAmtDate(paymentDate, invoiceDate),
            refType: 'Voucher',
            refNo: adjVoucherNo,
            description: `Adjustment Voucher / سند تسوية رقم ${adjVoucherNo} - فاتورة: ${invoiceNo}`,
            operator: user.username,
            lines: adjVoucherJvLines
          }, db);
        }

        // D. Update Invoice Header record
        await db.execute(
          `UPDATE ${table} SET 
            invoice_date = ?, customer_id = ${type === 'Sales' ? '?' : 'customer_id'}, supplier_id = ${type === 'Purchase' ? '?' : 'supplier_id'},
            payment_type = ?, payment_status = ?, currency = ?, exchange_rate = ?, 
            subtotal = ?, discount = ?, tax = ?, tax_rate = ?, grand_total = ?, paid_amount = ?, remaining_amount = ?, 
            payment_account = ?, payment_date = ?, payment_notes = ?, notes = ?, created_by = ?
          WHERE invoice_no = ? AND company_id = ?`,
          [
            invoiceDate,
            type === 'Sales' ? customerId : supplierId,
            paymentType,
            paymentStatus(newPaidAmt, newTotalAmt),
            currency,
            rate,
            subtotal || 0,
            discount || 0,
            tax || 0,
            taxRate !== undefined ? Number(taxRate) : 0.16,
            newTotalAmt,
            newPaidAmt,
            newRemainingAmt,
            paymentAccount || null,
            paymentAmtDate(paymentDate, invoiceDate),
            paymentNotes || null,
            notes || `${type === 'Sales' ? 'Sales' : 'Purchase'} Invoice adjusted`,
            user.username,
            invoiceNo,
            user.companyId
          ]
        );

        await db.execute(`DELETE FROM ${itemTable} WHERE invoice_no = ?`, [invoiceNo]);
        for (const item of items) {
          const itemSubtotal = Number(item.quantity) * Number(item.unitPrice);
          if (type === 'Sales') {
            const prodRows = await db.query<any>(`SELECT purchase_price FROM products WHERE id = ? AND company_id = ?`, [item.productId, user.companyId]);
            const costPriceILS = prodRows.length > 0 ? prodRows[0].purchase_price : 0;
            const profit = (itemSubtotal * rate) - (Number(item.quantity) * costPriceILS);
            
            await db.execute(
              `INSERT INTO sales_invoice_items (invoice_no, product_id, quantity, unit_price, unit_used, subtotal, cost_price, profit) 
               VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
              [invoiceNo, item.productId, item.quantity, item.unitPrice, item.unitUsed, itemSubtotal, costPriceILS, profit]
            );
          } else {
            await db.execute(
              `INSERT INTO purchase_invoice_items (invoice_no, product_id, quantity, unit_price, unit_used, subtotal) 
               VALUES (?, ?, ?, ?, ?, ?);`,
              [invoiceNo, item.productId, item.quantity, item.unitPrice, item.unitUsed, itemSubtotal]
            );
          }
        }

        // E. Update customer/supplier balance
        const balanceAdj = (grandTotalDiff - paidDiff) * rate;
        if (type === 'Sales') {
          await db.execute(
            `UPDATE customers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?`,
            [balanceAdj, customerId, user.companyId]
          );
        } else {
          await db.execute(
            `UPDATE suppliers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?`,
            [balanceAdj, supplierId, user.companyId]
          );
        }

        // Log edit action
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details) VALUES (?, ?, ?, ?)`,
          [
            user.companyId,
            user.username,
            'Invoice Edited (Option 2)',
            `Edited invoice ${invoiceNo} (Option 2: Created adjustment voucher). Grand total changed from ${origTotalAmt} to ${newTotalAmt}. Paid changed from ${origPaidAmt} to ${newPaidAmt}. Adjustment voucher: ${adjVoucherNo || 'None'}.`
          ]
        );

        await db.commit();
      } catch (txErr) {
        await db.rollback();
        throw txErr;
      }
    }

    return NextResponse.json({
      message: 'Invoice updated successfully / تم تعديل الفاتورة بنجاح',
      invoiceNo
    });
  }
);

export async function POST(req: NextRequest) {
  return withContext(req, () => POST_handler(req));
}

function paymentStatus(paid: number, total: number): string {
  if (paid === 0) return 'Unpaid';
  if (paid === total) return 'Paid';
  return 'Partial';
}

function paymentAmtDate(paymentDate: string | undefined, invoiceDate: string): string {
  if (paymentDate && paymentDate.trim() !== '') {
    return paymentDate;
  }
  return invoiceDate;
}
