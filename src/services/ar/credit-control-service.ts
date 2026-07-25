// src/services/ar/credit-control-service.ts
// Credit Limit Control and Override Approval Workflow Service

import { dbService } from '../db/index';

export interface AuthContext {
  tenantId: string;
  companyId: number;
  userId?: string | number;
  username?: string;
}

export interface CreditCheckResult {
  allowed: boolean;
  creditLimit: number;
  currentBalance: number;
  pendingOrdersTotal: number;
  totalExposure: number;
  availableCredit: number;
  requestedAmount: number;
  isHardBlock: boolean;
  message: string;
}

export class CreditControlService {
  /**
   * Checks customer credit exposure against credit limit.
   */
  static async checkCreditLimit(ctx: AuthContext, customerId: number, requestedAmount: number): Promise<CreditCheckResult> {
    const tenantId = ctx.tenantId;

    const custRes = await dbService.query<any>(
      'SELECT id, code, name, current_balance, credit_limit FROM customers WHERE tenant_id = $1 AND id = $2',
      [tenantId, customerId]
    );

    if (custRes.length === 0) {
      throw new Error(`Customer #${customerId} not found.`);
    }

    const cust = custRes[0];
    const creditLimit = Number(cust.credit_limit || 0);
    const currentBalance = Number(cust.current_balance || 0);

    // If credit limit is 0, unlimited credit policy applies unless explicit hard block configured
    if (creditLimit <= 0) {
      return {
        allowed: true,
        creditLimit: 0,
        currentBalance,
        pendingOrdersTotal: 0,
        totalExposure: currentBalance,
        availableCredit: 999999999,
        requestedAmount,
        isHardBlock: false,
        message: 'Unlimited credit policy applies.'
      };
    }

    // Check optional custom limit thresholds
    const limitConfigRes = await dbService.query<any>(
      'SELECT warning_threshold_percent, hard_block FROM customer_credit_limits WHERE tenant_id = $1 AND customer_id = $2',
      [tenantId, customerId]
    );
    const config = limitConfigRes[0];
    const isHardBlock = config ? config.hard_block : true;

    const totalExposure = Number((currentBalance + requestedAmount).toFixed(2));
    const availableCredit = Number((creditLimit - currentBalance).toFixed(2));

    if (totalExposure > creditLimit) {
      const allowed = !isHardBlock;
      return {
        allowed,
        creditLimit,
        currentBalance,
        pendingOrdersTotal: 0,
        totalExposure,
        availableCredit,
        requestedAmount,
        isHardBlock,
        message: `Credit limit exceeded! Limit: ${creditLimit.toFixed(2)}, Current Balance: ${currentBalance.toFixed(2)}, Requested: ${requestedAmount.toFixed(2)}. ${isHardBlock ? 'Hard Block Enforced.' : 'Warning Only.'}`
      };
    }

    return {
      allowed: true,
      creditLimit,
      currentBalance,
      pendingOrdersTotal: 0,
      totalExposure,
      availableCredit,
      requestedAmount,
      isHardBlock: false,
      message: 'Credit check passed.'
    };
  }

  /**
   * Requests a credit limit override approval for a transaction.
   */
  static async requestOverride(ctx: AuthContext, params: {
    customerId: number;
    transactionType: 'quote' | 'order' | 'invoice';
    transactionId?: number;
    requestedAmount: number;
    reason: string;
  }) {
    const tenantId = ctx.tenantId;
    const companyId = ctx.companyId || 1;

    const res = await dbService.query<any>(
      `INSERT INTO credit_overrides (
        tenant_id, company_id, customer_id, transaction_type, transaction_id,
        requested_amount, reason, status, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8)
      RETURNING *`,
      [
        tenantId,
        companyId,
        params.customerId,
        params.transactionType,
        params.transactionId || null,
        params.requestedAmount,
        params.reason,
        ctx.username || 'system'
      ]
    );

    return res[0];
  }

  /**
   * Approves or rejects a credit override.
   */
  static async processOverride(ctx: AuthContext, overrideId: number, status: 'approved' | 'rejected', notes?: string) {
    const tenantId = ctx.tenantId;

    const res = await dbService.query<any>(
      `UPDATE credit_overrides 
       SET status = $1, approved_by = $2, approval_notes = $3, updated_at = CURRENT_TIMESTAMP 
       WHERE tenant_id = $4 AND override_id = $5
       RETURNING *`,
      [status, ctx.username || 'manager', notes || null, tenantId, overrideId]
    );

    return res[0] || null;
  }
}
