// src/services/ar/allocation-engine.ts
// Authoritative Customer Receipt Allocation Engine with Concurrency Safety

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
  userId?: string | number;
  username?: string;
}

export interface AllocationItem {
  invoiceId: number;
  amount: number;
}

/**
 * Internal transaction worker to allocate receipt to invoices.
 */
export async function allocateReceiptInternal(
  client: any,
  ctx: AuthContext,
  receiptId: number,
  allocations: AllocationItem[]
) {
  const tenantId = ctx.tenantId;

  // Lock receipt row FOR UPDATE
  const receiptRes = await client.query(
    'SELECT * FROM customer_receipts WHERE tenant_id = $1 AND receipt_id = $2 FOR UPDATE',
    [tenantId, receiptId]
  );

  if (receiptRes.rows.length === 0) {
    throw new Error(`Receipt #${receiptId} not found.`);
  }

  const receipt = receiptRes.rows[0];
  if (receipt.status !== 'posted') {
    throw new Error(`Cannot allocate receipt #${receiptId} because status is ${receipt.status}.`);
  }

  let currentUnapplied = Number(receipt.unapplied_amount);
  let currentApplied = Number(receipt.applied_amount);

  const totalRequested = allocations.reduce((sum, a) => sum + a.amount, 0);
  if (totalRequested > currentUnapplied + 0.001) {
    throw new Error(
      `Allocation total (${totalRequested.toFixed(2)}) exceeds available unapplied receipt amount (${currentUnapplied.toFixed(2)}).`
    );
  }

  const createdAllocations = [];

  for (const item of allocations) {
    if (item.amount <= 0) continue;

    // Lock invoice FOR UPDATE
    const invRes = await client.query(
      'SELECT * FROM sales_invoices WHERE tenant_id = $1 AND invoice_id = $2 FOR UPDATE',
      [tenantId, item.invoiceId]
    );

    if (invRes.rows.length === 0) {
      throw new Error(`Invoice #${item.invoiceId} not found.`);
    }

    const invoice = invRes.rows[0];
    const currentRemaining = Number(invoice.remaining_amount);

    if (item.amount > currentRemaining + 0.001) {
      throw new Error(
        `Allocation amount (${item.amount.toFixed(2)}) exceeds invoice remaining balance (${currentRemaining.toFixed(2)}) for Invoice #${invoice.invoice_no}.`
      );
    }

    const newPaid = Number((Number(invoice.paid_amount) + item.amount).toFixed(2));
    const newRemaining = Number((currentRemaining - item.amount).toFixed(2));
    const newStatus = newRemaining <= 0.001 ? 'Paid' : 'Partially Paid';

    // Update invoice balance and status
    await client.query(
      `UPDATE sales_invoices 
       SET paid_amount = $1, remaining_amount = $2, payment_status = $3, updated_at = CURRENT_TIMESTAMP 
       WHERE tenant_id = $4 AND invoice_id = $5`,
      [newPaid, newRemaining, newStatus, tenantId, item.invoiceId]
    );

    // Calculate base currency allocation amount
    const baseAmount = Number((item.amount * Number(receipt.exchange_rate)).toFixed(2));

    // Insert allocation record
    const allocRes = await client.query(
      `INSERT INTO receipt_allocations (
        tenant_id, company_id, receipt_id, invoice_id, applied_amount, base_amount,
        exchange_rate, allocation_date, status, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, 'active', $8)
      RETURNING *`,
      [
        tenantId,
        ctx.companyId || 1,
        receiptId,
        item.invoiceId,
        item.amount,
        baseAmount,
        receipt.exchange_rate,
        ctx.username || 'system'
      ]
    );

    createdAllocations.push(allocRes.rows[0]);

    currentApplied = Number((currentApplied + item.amount).toFixed(2));
    currentUnapplied = Number((currentUnapplied - item.amount).toFixed(2));
  }

  // Update receipt applied and unapplied amounts
  await client.query(
    `UPDATE customer_receipts 
     SET applied_amount = $1, unapplied_amount = $2, updated_at = CURRENT_TIMESTAMP 
     WHERE tenant_id = $3 AND receipt_id = $4`,
    [currentApplied, currentUnapplied, tenantId, receiptId]
  );

  return createdAllocations;
}

export class AllocationEngine {
  /**
   * External wrapper to allocate customer receipts to invoices.
   */
  static async allocateReceipt(ctx: AuthContext, receiptId: number, allocations: AllocationItem[]) {
    return await dbService.runInTransaction(async (client: any) => {
      return await allocateReceiptInternal(client, ctx, receiptId, allocations);
    });
  }

  /**
   * Reverses an existing receipt allocation safely.
   */
  static async reverseAllocation(ctx: AuthContext, allocationId: number) {
    return await dbService.runInTransaction(async (client: any) => {
      const tenantId = ctx.tenantId;

      // Lock allocation FOR UPDATE
      const allocRes = await client.query(
        'SELECT * FROM receipt_allocations WHERE tenant_id = $1 AND allocation_id = $2 FOR UPDATE',
        [tenantId, allocationId]
      );

      if (allocRes.rows.length === 0) {
        throw new Error(`Allocation #${allocationId} not found.`);
      }

      const alloc = allocRes.rows[0];
      if (alloc.status === 'reversed') {
        throw new Error(`Allocation #${allocationId} is already reversed.`);
      }

      // Lock receipt FOR UPDATE
      const receiptRes = await client.query(
        'SELECT * FROM customer_receipts WHERE tenant_id = $1 AND receipt_id = $2 FOR UPDATE',
        [tenantId, alloc.receipt_id]
      );
      const receipt = receiptRes.rows[0];

      // Lock invoice FOR UPDATE
      const invRes = await client.query(
        'SELECT * FROM sales_invoices WHERE tenant_id = $1 AND invoice_id = $2 FOR UPDATE',
        [tenantId, alloc.invoice_id]
      );
      const invoice = invRes.rows[0];

      const appliedAmt = Number(alloc.applied_amount);

      // Restore invoice balance
      const newPaid = Math.max(0, Number((Number(invoice.paid_amount) - appliedAmt).toFixed(2)));
      const newRemaining = Number((Number(invoice.remaining_amount) + appliedAmt).toFixed(2));
      const newStatus = newPaid <= 0.001 ? 'Unpaid' : 'Partially Paid';

      await client.query(
        `UPDATE sales_invoices 
         SET paid_amount = $1, remaining_amount = $2, payment_status = $3, updated_at = CURRENT_TIMESTAMP 
         WHERE tenant_id = $4 AND invoice_id = $5`,
        [newPaid, newRemaining, newStatus, tenantId, alloc.invoice_id]
      );

      // Restore receipt unapplied balance
      const newApplied = Math.max(0, Number((Number(receipt.applied_amount) - appliedAmt).toFixed(2)));
      const newUnapplied = Number((Number(receipt.unapplied_amount) + appliedAmt).toFixed(2));

      await client.query(
        `UPDATE customer_receipts 
         SET applied_amount = $1, unapplied_amount = $2, updated_at = CURRENT_TIMESTAMP 
         WHERE tenant_id = $3 AND receipt_id = $4`,
        [newApplied, newUnapplied, tenantId, alloc.receipt_id]
      );

      // Mark allocation as reversed
      await client.query(
        `UPDATE receipt_allocations 
         SET status = 'reversed', updated_at = CURRENT_TIMESTAMP 
         WHERE tenant_id = $1 AND allocation_id = $2`,
        [tenantId, allocationId]
      );

      return { allocationId, status: 'reversed', restoredAmount: appliedAmt };
    });
  }

  /**
   * Auto-allocates unapplied receipt balance to customer's oldest due invoices.
   */
  static async autoAllocateOldestFirst(ctx: AuthContext, receiptId: number) {
    return await dbService.runInTransaction(async (client: any) => {
      const tenantId = ctx.tenantId;

      const receiptRes = await client.query(
        'SELECT * FROM customer_receipts WHERE tenant_id = $1 AND receipt_id = $2 FOR UPDATE',
        [tenantId, receiptId]
      );

      if (receiptRes.rows.length === 0) {
        throw new Error(`Receipt #${receiptId} not found.`);
      }

      const receipt = receiptRes.rows[0];
      let unapplied = Number(receipt.unapplied_amount);
      if (unapplied <= 0.001) {
        return [];
      }

      // Fetch unpaid/partially paid invoices for customer ordered by invoice_date ASC
      const openInvoicesRes = await client.query(
        `SELECT invoice_id, remaining_amount 
         FROM sales_invoices 
         WHERE tenant_id = $1 AND customer_id = $2 AND remaining_amount > 0 
         ORDER BY invoice_date ASC, invoice_id ASC FOR UPDATE`,
        [tenantId, receipt.customer_id]
      );

      const toAllocate: AllocationItem[] = [];

      for (const inv of openInvoicesRes.rows) {
        if (unapplied <= 0.001) break;
        const rem = Number(inv.remaining_amount);
        const allocAmt = Math.min(unapplied, rem);
        toAllocate.push({ invoiceId: inv.invoice_id, amount: allocAmt });
        unapplied -= allocAmt;
      }

      if (toAllocate.length > 0) {
        return await allocateReceiptInternal(client, ctx, receiptId, toAllocate);
      }

      return [];
    });
  }
}
