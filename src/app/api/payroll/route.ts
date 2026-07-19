import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { AccountingEngine } from '@/services/accounting-engine';

// Helper to get settings
async function getSetting(db: any, name: string, companyId: number): Promise<string> {
  const rows = await db.query('SELECT value FROM settings WHERE name = ? AND company_id = ?', [name, companyId]);
  return rows.length > 0 ? rows[0].value : '';
}

// GET list of payroll runs or a single run items
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'view');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية استعراض مسيرات الرواتب' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    const db = await getDb();

    if (id) {
      // Fetch details of a single payroll run
      const runRows = await db.query<any>(
        `SELECT * FROM payroll_runs WHERE id = ? AND company_id = ?`,
        [Number(id), user.companyId]
      );

      if (runRows.length === 0) {
        return NextResponse.json({ message: 'Payroll run not found. / مسير الرواتب غير موجود' }, { status: 404 });
      }

      // Fetch items
      const items = await db.query<any>(
        `SELECT pi.*, e.name_ar, e.name_en, e.code as employee_code, e.position, e.department
         FROM payroll_items pi
         INNER JOIN employees e ON pi.employee_id = e.id
         WHERE pi.payroll_run_id = ? AND pi.company_id = ?
         ORDER BY e.code ASC`,
        [Number(id), user.companyId]
      );

      return NextResponse.json({
        payrollRun: runRows[0],
        items
      });
    }

    // List all runs
    const payrollRuns = await db.query<any>(
      `SELECT * FROM payroll_runs WHERE company_id = ? ORDER BY run_date DESC`,
      [user.companyId]
    );

    return NextResponse.json({ payrollRuns });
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
    console.error('API Error in payroll/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST generate draft, save draft, or approve/post payroll
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل أو ترحيل الرواتب' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const db = await getDb();

    // 1. ACTION: Generate Draft
    if (body.action === 'generate') {
      const { periodName } = body;
      if (!periodName) {
        return NextResponse.json({ message: 'Period name is required. / يرجى تحديد فترة الراتب' }, { status: 400 });
      }

      // Get active employees
      const employees = await db.query<any>(
        `SELECT * FROM employees WHERE status = 'Active' AND company_id = ?`,
        [user.companyId]
      );

      // Parse dates for attendance range
      const parts = periodName.split('-');
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const startD = `${periodName}-01`;
      const lastDay = !isNaN(year) && !isNaN(month) ? new Date(year, month, 0).getDate() : 30;
      const endD = `${periodName}-${String(lastDay).padStart(2, '0')}`;

      const items = [];
      for (const emp of employees) {
        // Calculate basic salary based on salary type and attendance
        let basic = emp.basic_salary;
        if (emp.salary_type === 'Weekly') {
          const attRows = await db.query<any>(
            `SELECT COUNT(*) as worked_days 
             FROM employee_attendance 
             WHERE employee_id = ? AND company_id = ? AND date >= ? AND date <= ? AND status = 'Present'`,
            [emp.id, user.companyId, startD, endD]
          );
          const workedDays = attRows[0]?.worked_days || 0;
          const weeklySalary = emp.weekly_salary || 0;
          // Calculate daily rate assuming a 6-day work week
          basic = Number((workedDays * (weeklySalary / 6.0)).toFixed(2));
        }

        // Calculate pending advances sum
        const advRows = await db.query<any>(
          `SELECT SUM(amount - settled_amount) as total FROM employee_advances 
           WHERE employee_id = ? AND company_id = ? AND status != 'Settled'`,
          [emp.id, user.companyId]
        );
        const advRow = advRows[0];
        const pendingAdvances = advRow?.total || 0;

        // Auto-deduct advance up to gross salary or employee's basic_salary + allowances
        const maxDeductible = basic + emp.allowances - emp.deductions;
        const advancesDeducted = Math.min(pendingAdvances, Math.max(0, maxDeductible));

        items.push({
          employeeId: emp.id,
          employeeCode: emp.code,
          nameAr: emp.name_ar,
          nameEn: emp.name_en,
          position: emp.position,
          department: emp.department,
          basicSalary: basic,
          allowances: emp.allowances,
          overtime: 0,
          bonuses: 0,
          advancesDeducted,
          otherDeductions: emp.deductions,
          netSalary: basic + emp.allowances - advancesDeducted - emp.deductions
        });
      }

      return NextResponse.json({ items });
    }

    // 2. ACTION: Save Draft
    if (body.action === 'save') {
      const { periodName, runDate, items } = body;

      if (!periodName || !runDate || !items || items.length === 0) {
        return NextResponse.json({ message: 'Payroll details are incomplete. / تفاصيل مسير الرواتب غير مكتملة' }, { status: 400 });
      }

      await db.beginTransaction();
      try {
        // Compute Totals
        let totalBasic = 0;
        let totalAllowances = 0;
        let totalDeductions = 0;
        let totalNet = 0;

        for (const item of items) {
          totalBasic += Number(item.basicSalary) || 0;
          totalAllowances += (Number(item.allowances) || 0) + (Number(item.overtime) || 0) + (Number(item.bonuses) || 0);
          totalDeductions += (Number(item.advancesDeducted) || 0) + (Number(item.otherDeductions) || 0);
          totalNet += Number(item.netSalary) || 0;
        }

        // Insert Run Header
        const runResult = await db.execute(
          `INSERT INTO payroll_runs (company_id, period_name, run_date, total_basic, total_allowances, total_deductions, total_net, status) 
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Draft');`,
          [user.companyId, periodName, runDate, totalBasic, totalAllowances, totalDeductions, totalNet]
        );
        const runId = runResult.lastID;

        // Insert Items
        for (const item of items) {
          await db.execute(
            `INSERT INTO payroll_items (
              company_id, payroll_run_id, employee_id, basic_salary, allowances, 
              overtime, bonuses, advances_deducted, other_deductions, net_salary
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
            [
              user.companyId,
              runId,
              item.employeeId,
              Number(item.basicSalary) || 0,
              Number(item.allowances) || 0,
              Number(item.overtime) || 0,
              Number(item.bonuses) || 0,
              Number(item.advancesDeducted) || 0,
              Number(item.otherDeductions) || 0,
              Number(item.netSalary) || 0
            ]
          );
        }

        await db.commit();
        return NextResponse.json({ message: 'Payroll run saved as draft / تم حفظ مسير الرواتب كمسودة بنجاح', payrollRunId: runId });
      } catch (err: any) {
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
        await db.rollback();
        throw err;
      }
    }

    // 3. ACTION: Approve & Post Payroll
    if (body.action === 'approve') {
      const { payrollRunId } = body;
      if (!payrollRunId) {
        return NextResponse.json({ message: 'Payroll Run ID is required. / يرجى تحديد مسير الرواتب للاعتماد' }, { status: 400 });
      }

      // Fetch Draft Run
      const runRows = await db.query<any>(
        `SELECT * FROM payroll_runs WHERE id = ? AND company_id = ?`,
        [Number(payrollRunId), user.companyId]
      );
      if (runRows.length === 0) {
        return NextResponse.json({ message: 'Payroll run not found. / مسير الرواتب غير موجود' }, { status: 404 });
      }
      const run = runRows[0];

      if (run.status === 'Approved') {
        return NextResponse.json({ message: 'Payroll is already approved. / هذا المسير معتمد بالفعل' }, { status: 409 });
      }

      // Fetch Items
      const items = await db.query<any>(
        `SELECT pi.*, e.name_ar FROM payroll_items pi
         INNER JOIN employees e ON pi.employee_id = e.id
         WHERE pi.payroll_run_id = ?`,
        [Number(payrollRunId)]
      );

      await db.beginTransaction();
      try {
        // A. Post Journal Entries
        // Retrieve default account codes from Settings
        const salariesExpenseAccount = await getSetting(db, 'Salaries Expense Account', user.companyId) || '5102';
        const employeeAdvancesAccount = await getSetting(db, 'Employee Advances Account', user.companyId) || '1201';
        const employeePayablesAccount = await getSetting(db, 'Employee Payables Account', user.companyId) || '2101';

        // Calculate Totals for Accounting entry
        let totalGross = 0;
        let totalAdvances = 0;
        let totalNet = 0;

        for (const item of items) {
          const itemGross = Number(item.basic_salary) + Number(item.allowances) + Number(item.overtime) + Number(item.bonuses) - Number(item.other_deductions);
          totalGross += itemGross;
          totalAdvances += Number(item.advances_deducted);
          totalNet += Number(item.net_salary);
        }

        const lines = [
          // Debit Salaries Expense Account
          {
            accountCode: salariesExpenseAccount,
            debit: totalGross,
            credit: 0,
            notes: `رواتب وأجور الفترة: ${run.period_name} / Staff salaries for period: ${run.period_name}`
          }
        ];

        if (totalAdvances > 0) {
          // Credit Employee Advances Account
          lines.push({
            accountCode: employeeAdvancesAccount,
            debit: 0,
            credit: totalAdvances,
            notes: `خصم سلف الموظفين للفترة: ${run.period_name} / Deduct employee advances for period: ${run.period_name}`
          });
        }

        if (totalNet > 0) {
          // Credit Employee Payables Account
          lines.push({
            accountCode: employeePayablesAccount,
            debit: 0,
            credit: totalNet,
            notes: `صافي الرواتب مستحقة الدفع للفترة: ${run.period_name} / Net payroll payables for period: ${run.period_name}`
          });
        }

        // Post Journal Entry
        const journalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: run.run_date,
          refType: 'Voucher',
          refNo: `PAY-${payrollRunId}`,
          description: `اعتماد رواتب الموظفين - الفترة: ${run.period_name} / Approve Staff Payroll - Period: ${run.period_name}`,
          operator: user.username,
          lines
        }, db);

        // B. Update Employee Advances statuses (FIFO deduction)
        for (const item of items) {
          if (item.advances_deducted > 0) {
            let remainingDeduction = item.advances_deducted;
            const advances = await db.query<any>(
              `SELECT id, amount, settled_amount FROM employee_advances 
               WHERE employee_id = ? AND company_id = ? AND status != 'Settled' 
               ORDER BY advance_date ASC`,
              [item.employee_id, user.companyId]
            );

            for (const adv of advances) {
              if (remainingDeduction <= 0) break;
              const pendingAmount = adv.amount - adv.settled_amount;
              const toSettle = Math.min(pendingAmount, remainingDeduction);
              const newSettled = adv.settled_amount + toSettle;
              const newStatus = newSettled >= adv.amount ? 'Settled' : 'Partially Settled';

              await db.execute(
                `UPDATE employee_advances SET settled_amount = ?, status = ? WHERE id = ?`,
                [newSettled, newStatus, adv.id]
              );
              remainingDeduction -= toSettle;
            }
          }
        }

        // C. Update Employee current remaining balances
        for (const item of items) {
          await db.execute(
            `UPDATE employees SET current_balance = current_balance + ? WHERE id = ? AND company_id = ?`,
            [item.net_salary, item.employee_id, user.companyId]
          );
        }

        // D. Update Run Header Status
        await db.execute(
          `UPDATE payroll_runs SET status = 'Approved' WHERE id = ?`,
          [Number(payrollRunId)]
        );

        await db.commit();
        return NextResponse.json({
          message: 'Payroll approved and journal entries posted successfully / تم اعتماد مسير الرواتب وترحيل القيود بنجاح',
          journalId
        });
      } catch (err: any) {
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
        await db.rollback();
        throw err;
      }
    }

    return NextResponse.json({ message: 'Invalid action / إجراء غير صالح' }, { status: 400 });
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
    console.error('API Error in payroll/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) { return withContext(req, (context) => PUT_handler(req, context)); }
async function PUT_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Employees', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Insufficient permissions. / لا تملك صلاحية تعديل مسيرات الرواتب' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id, periodName, runDate, items } = body;

    if (!id || !periodName || !runDate || !items || items.length === 0) {
      return NextResponse.json({ message: 'Payroll details are incomplete. / تفاصيل مسير الرواتب غير مكتملة' }, { status: 400 });
    }

    const db = await getDb();

    // Verify existing run
    const runRows = await db.query<any>(
      `SELECT * FROM payroll_runs WHERE id = ? AND company_id = ?`,
      [Number(id), user.companyId]
    );

    if (runRows.length === 0) {
      return NextResponse.json({ message: 'Payroll run not found. / مسير الرواتب غير موجود' }, { status: 404 });
    }

    const run = runRows[0];
    if (run.status !== 'Draft') {
      return NextResponse.json({ message: 'Cannot edit an approved payroll run. / لا يمكن تعديل مسير رواتب معتمد' }, { status: 400 });
    }

    await db.beginTransaction();
    try {
      // Compute Totals
      let totalBasic = 0;
      let totalAllowances = 0;
      let totalDeductions = 0;
      let totalNet = 0;

      for (const item of items) {
        totalBasic += Number(item.basicSalary) || 0;
        totalAllowances += (Number(item.allowances) || 0) + (Number(item.overtime) || 0) + (Number(item.bonuses) || 0);
        totalDeductions += (Number(item.advancesDeducted) || 0) + (Number(item.otherDeductions) || 0);
        totalNet += Number(item.netSalary) || 0;
      }

      // Update Header
      await db.execute(
        `UPDATE payroll_runs 
         SET period_name = ?, run_date = ?, total_basic = ?, total_allowances = ?, total_deductions = ?, total_net = ?
         WHERE id = ? AND company_id = ?`,
        [periodName, runDate, totalBasic, totalAllowances, totalDeductions, totalNet, Number(id), user.companyId]
      );

      // Overwrite items
      await db.execute(
        `DELETE FROM payroll_items WHERE payroll_run_id = ? AND company_id = ?`,
        [Number(id), user.companyId]
      );

      for (const item of items) {
        await db.execute(
          `INSERT INTO payroll_items (
            company_id, payroll_run_id, employee_id, basic_salary, allowances, 
            overtime, bonuses, advances_deducted, other_deductions, net_salary
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            user.companyId,
            Number(id),
            item.employeeId,
            Number(item.basicSalary) || 0,
            Number(item.allowances) || 0,
            Number(item.overtime) || 0,
            Number(item.bonuses) || 0,
            Number(item.advancesDeducted) || 0,
            Number(item.otherDeductions) || 0,
            Number(item.netSalary) || 0
          ]
        );
      }

      // Log edit
      await db.execute(
        `INSERT INTO audit_logs (company_id, operator, action_type, details)
         VALUES (?, ?, 'Payroll Run Edit', ?);`,
        [user.companyId, user.username, `Edited draft payroll run. ID: ${id}, period: ${periodName}`]
      );

      await db.commit();
      return NextResponse.json({ message: 'Payroll run draft updated successfully / تم تعديل مسودة الرواتب بنجاح' });
    } catch (err: any) {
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
      await db.rollback();
      throw err;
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
    console.error('API Error in payroll/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
