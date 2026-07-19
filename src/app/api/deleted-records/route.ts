import { NextRequest, NextResponse } from 'next/server';
import { handleApiRoute } from '@/services/route-helper';
import { DeletedRecordsSchema } from '@/services/validation';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';
import { withContext } from '@/services/api-guard';

const ALLOWED_RECYCLE_TABLES = [
  'journal_entries', 'journal_entry_lines',
  'sales_invoices', 'sales_invoice_items',
  'purchase_invoices', 'purchase_invoice_items',
  'cashbox_transactions', 'expenses', 'waste_transactions',
  'payroll_runs', 'payroll_items', 'employee_advances', 'fixed_assets'
];

// GET all deleted records
const GET_handler = handleApiRoute(
  {
    requireAuth: true,
    requireAdmin: true,
  },
  async (_req, { user }) => {
    const db = await getDb();
    const rows = await db.query<any>(
      `SELECT *,
              (45 - CAST(EXTRACT(DAY FROM (CURRENT_TIMESTAMP - deleted_at)) AS INTEGER)) as days_remaining
       FROM deleted_records
       WHERE company_id = ?
       ORDER BY deleted_at DESC`,
      [user.companyId]
    );

    return NextResponse.json({ deletedRecords: rows });
  }
);

export async function GET(req: NextRequest) {
  return withContext(req, () => GET_handler(req));
}

// POST restore or purge a record
const POST_handler = handleApiRoute(
  {
    requireAuth: true,
    requireAdmin: true,
    schema: DeletedRecordsSchema,
  },
  async (req, { body, user }) => {
    const { action, id, forceOverride } = body;
    const db = await getDb();

    if (action === 'restore') {
      const records = await db.query<any>('SELECT * FROM deleted_records WHERE id = ? AND company_id = ?', [id, user.companyId]);
      if (records.length === 0) {
        return NextResponse.json({ message: 'Record not found in Recycle Bin.' }, { status: 404 });
      }

      const rec = records[0];

      // SQL Injection prevention check
      if (!ALLOWED_RECYCLE_TABLES.includes(rec.source_table)) {
        return NextResponse.json({ message: 'Access Denied: Invalid source table.' }, { status: 400 });
      }

      await db.beginTransaction();

      try {
        const pkCol = rec.source_table.includes('invoices') 
          ? 'invoice_no' 
          : rec.source_table.includes('journal_entries') 
            ? 'journal_id' 
            : 'id';

        // 1. Restore the main record row(s)
        await db.execute(
          `UPDATE ${rec.source_table} 
           SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, restored_at = CURRENT_TIMESTAMP, restored_by = ? 
           WHERE ${pkCol} = ? AND company_id = ?`,
          [user.username, rec.source_id, user.companyId]
        );

        // 2. Perform type-specific restore accounting/inventory corrections
        if (rec.record_type === 'journal_entry') {
          // Re-apply account balance adjustments
          await db.execute(`UPDATE journal_entry_lines SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, restored_at = CURRENT_TIMESTAMP, restored_by = ? WHERE journal_id = ?`, [user.username, rec.source_id]);
          const lines = await db.query<any>('SELECT account_code, debit, credit FROM journal_entry_lines WHERE journal_id = ?', [rec.source_id]);
          for (const line of lines) {
            const accounts = await db.query<any>('SELECT nature, current_balance FROM accounts WHERE account_code = ? AND company_id = ?', [line.account_code, user.companyId]);
            if (accounts.length > 0) {
              const account = accounts[0];
              let adjustment = 0;
              if (account.nature.toLowerCase() === 'debit') {
                adjustment = line.debit - line.credit;
              } else {
                adjustment = line.credit - line.debit;
              }
              await db.execute('UPDATE accounts SET current_balance = current_balance + ? WHERE account_code = ? AND company_id = ?', [adjustment, line.account_code, user.companyId]);
            }
          }
        } 
        else if (rec.record_type === 'sales_invoice') {
          await db.execute(`UPDATE sales_invoice_items SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, restored_at = CURRENT_TIMESTAMP, restored_by = ? WHERE invoice_no = ?`, [user.username, rec.source_id]);
          // Re-apply customer balance
          const invoice = await db.query<any>('SELECT customer_id, payment_type, remaining_amount, exchange_rate FROM sales_invoices WHERE invoice_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
          if (invoice.length > 0 && invoice[0].payment_type === 'Credit') {
            await db.execute('UPDATE customers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?', [Number(invoice[0].remaining_amount || 0) * Number(invoice[0].exchange_rate || 1), invoice[0].customer_id, user.companyId]);
          }
          // Re-apply inventory movements
          const movements = await db.query<any>('SELECT product_id, quantity FROM inventory_movements WHERE ref_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
          for (const m of movements) {
            const stockUpdate = await db.execute('UPDATE products SET current_stock = current_stock - ? WHERE id = ? AND company_id = ? AND current_stock >= ?', [m.quantity, m.product_id, user.companyId, m.quantity]);
            if (stockUpdate.rowsAffected === 0) {
              throw new Error(`Insufficient stock to restore sales invoice ${rec.source_id}.`);
            }
          }
          await db.execute('UPDATE inventory_movements SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, restored_at = CURRENT_TIMESTAMP, restored_by = ? WHERE ref_no = ? AND company_id = ?', [user.username, rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'purchase_invoice') {
          await db.execute(`UPDATE purchase_invoice_items SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, restored_at = CURRENT_TIMESTAMP, restored_by = ? WHERE invoice_no = ?`, [user.username, rec.source_id]);
          // Re-apply supplier balance
          const invoice = await db.query<any>('SELECT supplier_id, payment_type, remaining_amount, exchange_rate FROM purchase_invoices WHERE invoice_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
          if (invoice.length > 0 && invoice[0].payment_type === 'Credit') {
            await db.execute('UPDATE suppliers SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?', [Number(invoice[0].remaining_amount || 0) * Number(invoice[0].exchange_rate || 1), invoice[0].supplier_id, user.companyId]);
          }
          // Re-apply inventory movements
          const movements = await db.query<any>('SELECT product_id, quantity FROM inventory_movements WHERE ref_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
          for (const m of movements) {
            await db.execute('UPDATE products SET current_stock = current_stock + ? WHERE id = ? AND company_id = ?', [m.quantity, m.product_id, user.companyId]);
          }
          await db.execute('UPDATE inventory_movements SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, restored_at = CURRENT_TIMESTAMP, restored_by = ? WHERE ref_no = ? AND company_id = ?', [user.username, rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'Receipt') {
          const trans = await db.query<any>('SELECT party_id, amount, exchange_rate FROM cashbox_transactions WHERE ref_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
          if (trans.length > 0 && trans[0].party_id) {
            await db.execute('UPDATE customers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?', [Number(trans[0].amount || 0) * Number(trans[0].exchange_rate || 1), trans[0].party_id, user.companyId]);
          }
        }
        else if (rec.record_type === 'Payment') {
          const trans = await db.query<any>('SELECT party_id, amount, exchange_rate FROM cashbox_transactions WHERE ref_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
          if (trans.length > 0 && trans[0].party_id) {
            await db.execute('UPDATE suppliers SET current_balance = current_balance - ? WHERE id = ? AND company_id = ?', [Number(trans[0].amount || 0) * Number(trans[0].exchange_rate || 1), trans[0].party_id, user.companyId]);
          }
        }
        else if (rec.record_type === 'Waste') {
          const waste = await db.query<any>('SELECT product_id, quantity FROM waste_transactions WHERE id = ? AND company_id = ?', [rec.source_id, user.companyId]);
          if (waste.length > 0) {
            const stockUpdate = await db.execute('UPDATE products SET current_stock = current_stock - ? WHERE id = ? AND company_id = ? AND current_stock >= ?', [waste[0].quantity, waste[0].product_id, user.companyId, waste[0].quantity]);
            if (stockUpdate.rowsAffected === 0) {
              throw new Error(`Insufficient stock to restore waste transaction ${rec.source_id}.`);
            }
          }
          await db.execute('UPDATE inventory_movements SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, restored_at = CURRENT_TIMESTAMP, restored_by = ? WHERE ref_no = ? AND company_id = ?', [user.username, 'WST-' + rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'payroll') {
          await db.execute('UPDATE payroll_items SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, restored_at = CURRENT_TIMESTAMP, restored_by = ? WHERE payroll_run_id = ?', [user.username, rec.source_id]);
        }

        // Delete recycle bin record
        await db.execute('DELETE FROM deleted_records WHERE id = ? AND company_id = ?', [id, user.companyId]);

        // Insert Audit Log
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details) 
           VALUES (?, ?, ?, ?);`,
          [user.companyId, user.username, 'Restore Record', `Restored ${rec.record_type} Ref: ${rec.record_number} (Source ID: ${rec.source_id})`]
        );

        await db.commit();
        return NextResponse.json({ message: 'Record restored successfully / تمت استعادة السجل بنجاح' });
      } catch (err: any) {
        await db.rollback();
        throw err;
      }
    }

    if (action === 'purge') {
      const records = await db.query<any>(
        `SELECT *, 
                (45 - CAST(EXTRACT(DAY FROM (CURRENT_TIMESTAMP - deleted_at)) AS INTEGER)) as days_remaining 
         FROM deleted_records WHERE id = ? AND company_id = ?`,
        [id, user.companyId]
      );
      if (records.length === 0) {
        return NextResponse.json({ message: 'Record not found in Recycle Bin.' }, { status: 404 });
      }

      const rec = records[0];

      // SQL Injection prevention check
      if (!ALLOWED_RECYCLE_TABLES.includes(rec.source_table)) {
        return NextResponse.json({ message: 'Access Denied: Invalid source table.' }, { status: 400 });
      }

      // Block permanent deletion before 45 days unless forced override
      if (rec.days_remaining > 0 && !forceOverride) {
        return NextResponse.json(
          { message: 'Cannot permanently delete record before 45 days retention limit without override.' },
          { status: 400 }
        );
      }

      await db.beginTransaction();
      try {
        // Permanently delete the actual rows in the original tables
        if (rec.record_type === 'journal_entry') {
          await db.execute('DELETE FROM journal_entry_lines WHERE journal_id = ?', [rec.source_id]);
          await db.execute('DELETE FROM journal_entries WHERE journal_id = ? AND company_id = ?', [rec.source_id, user.companyId]);
        } 
        else if (rec.record_type === 'sales_invoice') {
          await db.execute('DELETE FROM sales_invoice_items WHERE invoice_no = ?', [rec.source_id]);
          await db.execute('DELETE FROM sales_invoices WHERE invoice_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
          await db.execute('DELETE FROM inventory_movements WHERE ref_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'purchase_invoice') {
          await db.execute('DELETE FROM purchase_invoice_items WHERE invoice_no = ?', [rec.source_id]);
          await db.execute('DELETE FROM purchase_invoices WHERE invoice_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
          await db.execute('DELETE FROM inventory_movements WHERE ref_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'Receipt' || rec.record_type === 'Payment') {
          await db.execute('DELETE FROM cashbox_transactions WHERE ref_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'Expense') {
          await db.execute('DELETE FROM expenses WHERE voucher_no = ? AND company_id = ?', [rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'Waste') {
          await db.execute('DELETE FROM waste_transactions WHERE id = ? AND company_id = ?', [rec.source_id, user.companyId]);
          await db.execute('DELETE FROM inventory_movements WHERE ref_no = ? AND company_id = ?', ['WST-' + rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'payroll') {
          await db.execute('DELETE FROM payroll_items WHERE payroll_run_id = ?', [rec.source_id]);
          await db.execute('DELETE FROM payroll_runs WHERE id = ? AND company_id = ?', [rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'Employee Advance') {
          await db.execute('DELETE FROM employee_advances WHERE id = ? AND company_id = ?', [rec.source_id, user.companyId]);
        }
        else if (rec.record_type === 'Fixed Asset') {
          await db.execute('DELETE FROM fixed_assets WHERE code = ? AND company_id = ?', [rec.source_id, user.companyId]);
        }

        // Delete recycle bin record
        await db.execute('DELETE FROM deleted_records WHERE id = ? AND company_id = ?', [id, user.companyId]);

        // Insert Audit Log
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details) 
           VALUES (?, ?, ?, ?);`,
          [user.companyId, user.username, 'Permanent Delete', `Permanently purged ${rec.record_type} Ref: ${rec.record_number}`]
        );

        await db.commit();
        return NextResponse.json({ message: 'Record permanently deleted / تم حذف السجل نهائياً' });
      } catch (err: any) {
        await db.rollback();
        throw err;
      }
    }

    return NextResponse.json({ message: 'Invalid action.' }, { status: 400 });
  }
);

export async function POST(req: NextRequest) {
  return withContext(req, () => POST_handler(req));
}

