// src/services/ap/expense-service.ts
// Phase 13 Expense Management & Employee Reimbursements Engine

import { getDb } from '../db';
import { JournalPostingService } from '../journal-posting-service';
import { AccountMappingService } from './account-mapping-service';

export interface CreateExpenseInput {
  tenantId: string;
  legalCompanyId: number;
  branchId?: number;
  expenseCategoryId: number;
  vendorId?: number;
  customerId?: number;
  projectId?: string;
  departmentId?: number;
  employeeId?: number;
  amount: number;
  taxAmount?: number;
  currency?: string;
  paymentMethod: 'Cash' | 'Bank' | 'EmployeeReimbursement' | 'CreditCard';
  description?: string;
  isBillable?: boolean;
  markupType?: 'PERCENTAGE' | 'FIXED';
  markupValue?: number;
  isEmployeePaid?: boolean;
  createdBy?: string;
}

export class ExpenseService {
  static async createExpense(input: CreateExpenseInput) {
    const db = await getDb();
    const { tenantId, legalCompanyId, amount } = input;

    if (amount <= 0) {
      throw new Error('INVALID_EXPENSE_AMOUNT: Expense amount must be greater than zero.');
    }

    const expRes = await db.query(
      `INSERT INTO expenses (
        tenant_id, legal_company_id, branch_id, category_id, company_id, vendor_id,
        customer_id, project_id, department_id, employee_id, amount, tax, currency,
        payment_method, description, is_billable, markup_type, markup_value, is_employee_paid,
        approval_status, voucher_no, expense_date, account_code, paid_from, created_by
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, NOW(), '5101', ?, ?)
      RETURNING id, approval_status, amount`,
      [
        tenantId,
        legalCompanyId,
        input.branchId || 1,
        input.expenseCategoryId,
        input.vendorId || null,
        input.customerId || null,
        input.projectId || null,
        input.departmentId || null,
        input.employeeId || null,
        amount,
        input.taxAmount || 0,
        input.currency || 'ILS',
        input.paymentMethod,
        input.description || null,
        input.isBillable ? true : false,
        input.markupType || 'PERCENTAGE',
        input.markupValue || 0,
        input.isEmployeePaid ? true : false,
        `EXP-VOUCHER-${Date.now()}`,
        '1000',
        input.createdBy || 'system'
      ]
    );

    return expRes[0];
  }

  static async submitExpense(expenseId: number, tenantId: string, username: string) {
    const db = await getDb();
    const rows = (await db.query(`SELECT id, approval_status FROM expenses WHERE id = ? AND tenant_id = ?`, [expenseId, tenantId])) as any[];
    if (!rows || rows.length === 0) throw new Error(`EXPENSE_NOT_FOUND: Expense ${expenseId} not found.`);
    if (rows[0].approval_status !== 'DRAFT') throw new Error(`INVALID_STATUS_TRANSITION: Cannot submit expense in ${rows[0].approval_status} status.`);

    await db.execute(`UPDATE expenses SET approval_status = 'SUBMITTED' WHERE id = ?`, [expenseId]);
    return { id: expenseId, status: 'SUBMITTED' };
  }

  static async approveExpense(expenseId: number, tenantId: string, approvedBy: string) {
    const db = await getDb();
    const rows = (await db.query(`SELECT id, approval_status FROM expenses WHERE id = ? AND tenant_id = ?`, [expenseId, tenantId])) as any[];
    if (!rows || rows.length === 0) throw new Error(`EXPENSE_NOT_FOUND: Expense ${expenseId} not found.`);
    if (rows[0].approval_status !== 'SUBMITTED' && rows[0].approval_status !== 'DRAFT') {
      throw new Error(`INVALID_STATUS_TRANSITION: Cannot approve expense in ${rows[0].approval_status} status.`);
    }

    await db.execute(
      `UPDATE expenses SET approval_status = 'APPROVED', approved_by = ?, approved_at = NOW() WHERE id = ?`,
      [approvedBy, expenseId]
    );
    return { id: expenseId, status: 'APPROVED', approvedBy };
  }

  static async rejectExpense(expenseId: number, tenantId: string, rejectedBy: string, reason?: string) {
    const db = await getDb();
    await db.execute(
      `UPDATE expenses SET approval_status = 'REJECTED', description = COALESCE(description, '') || ? WHERE id = ? AND tenant_id = ?`,
      [` [REJECTED by ${rejectedBy}: ${reason || ''}]`, expenseId, tenantId]
    );
    return { id: expenseId, status: 'REJECTED' };
  }

  static async postExpense(expenseId: number, tenantId: string, postedBy: string) {
    const db = await getDb();
    const rows = await db.query(
      `SELECT id, tenant_id, legal_company_id, category_id, amount, tax, payment_method, is_employee_paid, approval_status, description FROM expenses WHERE id = ? AND tenant_id = ?`,
      [expenseId, tenantId]
    );

    if (!rows || rows.length === 0) throw new Error(`EXPENSE_NOT_FOUND: Expense ${expenseId} not found.`);
    const exp = rows[0] as any;

    if (exp.approval_status !== 'APPROVED') {
      throw new Error(`UNAPPROVED_EXPENSE_POSTING_REJECTED: Expense ${expenseId} must be APPROVED before GL posting.`);
    }

    const legalCompanyId = exp.legal_company_id || 1;

    // Resolve Expense Debit Account
    const expAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: 'EXPENSE_CLEARING' });
    
    // Resolve Tax Account if tax exists
    const taxAmount = Number(exp.tax) || 0;
    const netAmount = Number(exp.amount) - taxAmount;
    let inputVatAcc = null;
    if (taxAmount > 0) {
      inputVatAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: 'INPUT_VAT' });
    }

    // Resolve Credit Account depending on payment model
    let creditAccKey = 'CASHBOX';
    if (exp.payment_method === 'Bank' || exp.payment_method === 'CreditCard') {
      creditAccKey = 'BANK';
    } else if (exp.is_employee_paid || exp.payment_method === 'EmployeeReimbursement') {
      creditAccKey = 'EMPLOYEE_REIMBURSEMENTS_PAYABLE';
    }

    const creditAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: creditAccKey });

    const lines = [
      { accountId: expAcc.accountId, accountCode: expAcc.accountCode, debit: netAmount, credit: 0, notes: exp.description || `Expense Posting #${expenseId}` },
      ...(taxAmount > 0 && inputVatAcc ? [{ accountId: inputVatAcc.accountId, accountCode: inputVatAcc.accountCode, debit: taxAmount, credit: 0, notes: `Input VAT Expense #${expenseId}` }] : []),
      { accountId: creditAcc.accountId, accountCode: creditAcc.accountCode, debit: 0, credit: Number(exp.amount), notes: `Expense Payment (${exp.payment_method}) #${expenseId}` }
    ];

    const postResult = await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId,
      fiscalYearId: 1,
      entryDate: new Date().toISOString().slice(0, 10),
      refType: 'Expense',
      refNo: String(expenseId),
      description: `Expense Posting #${expenseId}`,
      lines,
      userId: 1,
      username: postedBy
    });

    const journalId = (postResult as any).journalEntryId || (postResult as any).id;

    await db.execute(
      `UPDATE expenses SET approval_status = 'POSTED', posted_journal_id = ? WHERE id = ?`,
      [journalId, expenseId]
    );

    return { id: expenseId, status: 'POSTED', journalId };
  }

  static async processReimbursement(employeeId: number, tenantId: string, legalCompanyId: number, amount: number, paidBy: string) {
    const db = await getDb();

    if (amount <= 0) throw new Error('INVALID_REIMBURSEMENT_AMOUNT: Amount must be greater than zero.');

    const reimbAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: 'EMPLOYEE_REIMBURSEMENTS_PAYABLE' });
    const bankAcc = await AccountMappingService.getAccountMapping({ tenantId, legalCompanyId, mappingKey: 'BANK' });

    // Post GL Journal Entry for Reimbursement Settlement:
    // Debit Employee Reimbursements Payable
    // Credit Bank / Cashbox
    await JournalPostingService.postJournal({
      tenantId,
      legalCompanyId,
      fiscalYearId: 1,
      entryDate: new Date().toISOString().slice(0, 10),
      refType: 'EmployeeReimbursement',
      refNo: String(employeeId),
      description: `Employee Reimbursement Settlement for Employee #${employeeId}`,
      lines: [
        { accountId: reimbAcc.accountId, accountCode: reimbAcc.accountCode, debit: amount, credit: 0, notes: `Settle Reimbursement Employee #${employeeId}` },
        { accountId: bankAcc.accountId, accountCode: bankAcc.accountCode, debit: 0, credit: amount, notes: `Reimbursement Payment Employee #${employeeId}` }
      ],
      userId: 1,
      username: paidBy
    });

    // Mark relevant employee-paid expenses as reimbursed
    await db.execute(
      `UPDATE expenses SET is_reimbursed = true WHERE employee_id = ? AND tenant_id = ? AND is_employee_paid = true AND is_reimbursed = false`,
      [employeeId, tenantId]
    );

    return { success: true, employeeId, amount };
  }
}
