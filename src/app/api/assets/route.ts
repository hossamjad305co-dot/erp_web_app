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

// Generate months consecutively starting from the month after purchase
function generatePeriods(purchaseDateStr: string, usefulLifeMonths: number): string[] {
  const periods: string[] = [];
  const parts = purchaseDateStr.split('-');
  let year = parseInt(parts[0], 10);
  let month = parseInt(parts[1], 10);
  
  if (isNaN(year) || isNaN(month)) {
    // Fallback to current year/month
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
  }

  for (let i = 0; i < usefulLifeMonths; i++) {
    month++;
    if (month > 12) {
      month = 1;
      year++;
    }
    const monthStr = month < 10 ? `0${month}` : `${month}`;
    periods.push(`${year}-${monthStr}`);
  }
  return periods;
}

// GET handler
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Reports', 'view'); // General view permission
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied / غير مصرح لك بالاستعراض' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const type = searchParams.get('type') || 'register';
    const search = searchParams.get('search') || '';
    const category = searchParams.get('category') || '';
    const status = searchParams.get('status') || '';

    const db = await getDb();

    // 1. Single Asset Details
    if (id) {
      const assetRows = await db.query<any>(
        `SELECT * FROM fixed_assets WHERE id = ? AND company_id = ?`,
        [Number(id), user.companyId]
      );
      if (assetRows.length === 0) {
        return NextResponse.json({ message: 'Asset not found / الأصل غير موجود' }, { status: 404 });
      }
      const asset = assetRows[0];

      // Fetch depreciation schedule
      const schedule = await db.query<any>(
        `SELECT * FROM asset_depreciation_schedule WHERE asset_id = ? AND company_id = ? ORDER BY period_name ASC`,
        [asset.id, user.companyId]
      );

      // Fetch transaction history
      const transactions = await db.query<any>(
        `SELECT * FROM asset_transactions WHERE asset_id = ? AND company_id = ? ORDER BY transaction_date DESC, id DESC`,
        [asset.id, user.companyId]
      );

      return NextResponse.json({ asset, schedule, transactions });
    }

    // 2. Fixed Assets Register / List
    if (type === 'register') {
      let sql = `SELECT * FROM fixed_assets WHERE company_id = ?`;
      const params: any[] = [user.companyId];

      if (category) {
        sql += ` AND category = ?`;
        params.push(category);
      }
      if (status) {
        sql += ` AND status = ?`;
        params.push(status);
      }
      if (search) {
        sql += ` AND (name_ar LIKE ? OR name_en LIKE ? OR code LIKE ? OR category LIKE ?)`;
        const pattern = `%${search}%`;
        params.push(pattern, pattern, pattern, pattern);
      }

      sql += ` ORDER BY code ASC`;
      const assets = await db.query<any>(sql, params);
      return NextResponse.json({ assets });
    }

    // 3. Depreciation Schedule Report
    if (type === 'schedule') {
      const schedule = await db.query<any>(
        `SELECT ads.*, fa.code as asset_code, fa.name_ar as asset_name_ar, fa.name_en as asset_name_en, fa.depreciation_method
         FROM asset_depreciation_schedule ads
         INNER JOIN fixed_assets fa ON ads.asset_id = fa.id
         WHERE ads.company_id = ?
         ORDER BY ads.period_name ASC, fa.code ASC`,
        [user.companyId]
      );
      return NextResponse.json({ schedule });
    }

    // 4. Asset Movements Report (Purchase, Depreciation, Sales, Disposal)
    if (type === 'movements') {
      const movements = await db.query<any>(
        `SELECT at.*, fa.code as asset_code, fa.name_ar as asset_name_ar, fa.name_en as asset_name_en, fa.category
         FROM asset_transactions at
         INNER JOIN fixed_assets fa ON at.asset_id = fa.id
         WHERE at.company_id = ?
         ORDER BY at.transaction_date DESC, at.id DESC`,
        [user.companyId]
      );
      return NextResponse.json({ movements });
    }

    return NextResponse.json({ message: 'Invalid type parameter / نوع الاستعلام غير صحيح' }, { status: 400 });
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
    console.error('API Error in assets/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST handler (Create purchase, run monthly depreciation, reverse deprec, dispose asset)
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Journal_Entries', 'add'); // Standard accounting permission
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied: Accounting permissions required. / لا تملك صلاحية إجراء قيود أصول' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;

    const db = await getDb();

    // 1. ASSET PURCHASE (CREATE ASSET)
    if (action === 'purchase') {
      const {
        code, nameAr, nameEn, category, purchaseDate, purchaseCost, 
        usefulLifeMonths, depreciationMethod, assetAccount, 
        accumDeprecAccount, deprecExpenseAccount, paidFromAccount, notes
      } = body;

      if (!code || !nameAr || !nameEn || !purchaseDate || !purchaseCost || !usefulLifeMonths || !depreciationMethod || !assetAccount || !accumDeprecAccount || !deprecExpenseAccount || !paidFromAccount) {
        return NextResponse.json({ message: 'Missing required fields / بعض الحقول المطلوبة ناقصة' }, { status: 400 });
      }

      // Check if code is unique
      const existing = await db.query<any>('SELECT id FROM fixed_assets WHERE code = ? AND company_id = ?', [code, user.companyId]);
      if (existing.length > 0) {
        return NextResponse.json({ message: 'Asset code already exists / رمز الأصل الثابت مسجل مسبقاً' }, { status: 400 });
      }

      const costNum = Number(purchaseCost);
      const lifeMonths = Number(usefulLifeMonths);

      if (costNum <= 0 || lifeMonths <= 0) {
        return NextResponse.json({ message: 'Purchase cost and useful life must be positive numbers / يجب أن تكون التكلفة ومدة الاستهلاك موجبة' }, { status: 400 });
      }

      // 1. Post Journal Entry (JV) for purchase
      let journalId = null;
      await db.beginTransaction();
      try {
        journalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: purchaseDate,
          refType: 'Manual',
          refNo: `FA-PUR-${code}`,
          description: `شراء أصل ثابت: ${nameAr} (رمز: ${code}) / Purchase Fixed Asset: ${nameEn}`,
          operator: user.username,
          lines: [
            { accountCode: assetAccount, debit: costNum, credit: 0, notes: notes || '' },
            { accountCode: paidFromAccount, debit: 0, credit: costNum, notes: notes || '' }
          ]
        }, db);

        // 2. Insert Fixed Asset Row
        const result = await db.execute(
          `INSERT INTO fixed_assets (
            company_id, code, name_ar, name_en, category, purchase_date, purchase_cost, 
            useful_life_months, depreciation_method, net_book_value, 
            asset_account, accum_deprec_account, deprec_expense_account, status, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?);`,
          [
            user.companyId,
            code,
            nameAr,
            nameEn,
            category || 'General',
            purchaseDate,
            costNum,
            lifeMonths,
            depreciationMethod,
            costNum, // Initial NBV = cost
            assetAccount,
            accumDeprecAccount,
            deprecExpenseAccount,
            notes || ''
          ]
        );
        const assetId = result.lastID;

        // 3. Log Purchase Transaction
        await db.execute(
          `INSERT INTO asset_transactions (company_id, asset_id, transaction_type, transaction_date, amount, journal_id, notes)
           VALUES (?, ?, 'Purchase', ?, ?, ?, ?);`,
          [user.companyId, assetId, purchaseDate, costNum, journalId, `Asset purchase JV: ${journalId}`]
        );

        // 4. Generate planned depreciation schedule if straight-line
        if (depreciationMethod === 'Straight Line') {
          const periods = generatePeriods(purchaseDate, lifeMonths);
          const monthlyAmount = parseFloat((costNum / lifeMonths).toFixed(2));
          let remainingCost = costNum;

          for (let i = 0; i < periods.length; i++) {
            // Adjust the final period for rounding errors
            let amount = monthlyAmount;
            if (i === periods.length - 1) {
              amount = parseFloat(remainingCost.toFixed(2));
            } else {
              remainingCost -= monthlyAmount;
            }

            await db.execute(
              `INSERT INTO asset_depreciation_schedule (company_id, asset_id, period_name, depreciation_amount, status)
               VALUES (?, ?, ?, ?, 'Planned');`,
              [user.companyId, assetId, periods[i], amount]
            );
          }
        }

        // 5. Create Audit Log
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details)
           VALUES (?, ?, 'Fixed Asset Purchase', ?);`,
          [
            user.companyId,
            user.username,
            `Purchased fixed asset: ${nameEn} (${code}), Cost: ${costNum} ILS, Journal JV: ${journalId}`
          ]
        );

        await db.commit();
        return NextResponse.json({
          message: 'Fixed Asset registered and JV posted / تم تسجيل الأصل بنجاح وترحيل قيد الشراء',
          assetId,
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

    // 2. RUN MONTHLY DEPRECIATION
    if (action === 'depreciate') {
      const { period } = body;
      if (!period) {
        return NextResponse.json({ message: 'Period is required (e.g. 2026-06) / يجب تحديد الفترة المراد إهلاكها' }, { status: 400 });
      }

      // Fetch all planned depreciation items for this period
      const plannedItems = await db.query<any>(
        `SELECT ads.*, fa.code as asset_code, fa.name_ar as asset_name_ar, fa.name_en as asset_name_en, 
                fa.deprec_expense_account, fa.accum_deprec_account, fa.purchase_cost
         FROM asset_depreciation_schedule ads
         INNER JOIN fixed_assets fa ON ads.asset_id = fa.id
         WHERE ads.company_id = ? AND ads.period_name = ? AND ads.status = 'Planned' AND fa.status = 'Active'`,
        [user.companyId, period]
      );

      if (plannedItems.length === 0) {
        return NextResponse.json({ message: 'No planned depreciation items found for this period / لا يوجد بنود إهلاك مجدولة لهذه الفترة' }, { status: 400 });
      }

      const postedJvs: string[] = [];
      const todayStr = new Date().toISOString().split('T')[0];

      // Run depreciation item by item
      for (const item of plannedItems) {
        let journalId = null;
        await db.beginTransaction();
        try {
          // Post JV: Debit Depreciation Expense, Credit Accumulated Depreciation
          journalId = await AccountingEngine.postJournalEntry({
            companyId: user.companyId,
            entryDate: todayStr,
            refType: 'Manual',
            refNo: `DEP-${item.asset_code}-${period}`,
            description: `إهلاك أصل ثابت لشهر ${period}: ${item.asset_name_ar} / Depreciation for ${period}: ${item.asset_name_en}`,
            operator: user.username,
            lines: [
              { accountCode: item.deprec_expense_account, debit: item.depreciation_amount, credit: 0, notes: `Depreciation period: ${period}` },
              { accountCode: item.accum_deprec_account, debit: 0, credit: item.depreciation_amount, notes: `Depreciation period: ${period}` }
            ]
          }, db);

        postedJvs.push(journalId);

        // Update database records inside transaction
          // 1. Update Schedule Row
          await db.execute(
            `UPDATE asset_depreciation_schedule SET status = 'Posted', posted_date = ? WHERE id = ?`,
            [todayStr, item.id]
          );

          // 2. Fetch current asset details to recalculate
          const currentAsset = (await db.query<any>('SELECT accumulated_depreciation, purchase_cost FROM fixed_assets WHERE id = ?', [item.asset_id]))[0];
          const newAccum = (currentAsset.accumulated_depreciation || 0) + item.depreciation_amount;
          const newNbv = currentAsset.purchase_cost - newAccum;

          // 3. Update Asset Row
          await db.execute(
            `UPDATE fixed_assets 
             SET accumulated_depreciation = ?, net_book_value = ?, status = CASE WHEN ? >= purchase_cost THEN 'Fully Depreciated' ELSE status END
             WHERE id = ?`,
            [newAccum, newNbv, newAccum, item.asset_id]
          );

          // 4. Log Asset Transaction
          await db.execute(
            `INSERT INTO asset_transactions (company_id, asset_id, transaction_type, transaction_date, amount, journal_id, notes)
             VALUES (?, ?, 'Depreciation', ?, ?, ?, ?);`,
            [user.companyId, item.asset_id, todayStr, item.depreciation_amount, journalId, `Monthly depreciation for ${period}`]
          );

          // 5. Create Audit Log
          await db.execute(
            `INSERT INTO audit_logs (company_id, operator, action_type, details)
             VALUES (?, ?, 'Fixed Asset Depreciation', ?);`,
            [
              user.companyId,
              user.username,
              `Ran depreciation for ${item.asset_name_en} (${item.asset_code}) for period ${period}, Amount: ${item.depreciation_amount} ILS, JV: ${journalId}`
            ]
          );

          await db.commit();
        } catch (dbErr) {
    if (dbErr && ((dbErr as any).name === 'MaintenanceModeError' || (dbErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (dbErr as any).messageAr || (dbErr as any).message,
        messageEn: (dbErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
          await db.rollback();
          throw dbErr;
        }
      }

      return NextResponse.json({
        message: `Depreciation run processed successfully. JVs posted: ${postedJvs.length} / تم تشغيل إهلاك الفترة بنجاح ومزامنة القيود`,
        postedJvs
      });
    }

    // 3. REVERSE DEPRECIATION RUN
    if (action === 'reverse_deprec') {
      const { period } = body;
      if (!period) {
        return NextResponse.json({ message: 'Period is required / الفترة مطلوبة' }, { status: 400 });
      }

      // Fetch all posted depreciation items for this period
      const postedItems = await db.query<any>(
        `SELECT ads.*, fa.code as asset_code, fa.name_ar as asset_name_ar, fa.name_en as asset_name_en
         FROM asset_depreciation_schedule ads
         INNER JOIN fixed_assets fa ON ads.asset_id = fa.id
         WHERE ads.company_id = ? AND ads.period_name = ? AND ads.status = 'Posted'`,
        [user.companyId, period]
      );

      if (postedItems.length === 0) {
        return NextResponse.json({ message: 'No posted depreciation items found for this period / لا يوجد بنود إهلاك مرحلة لهذه الفترة' }, { status: 400 });
      }

      for (const item of postedItems) {
        // Fetch corresponding transaction
        const txRows = await db.query<any>(
          `SELECT journal_id, id FROM asset_transactions 
           WHERE asset_id = ? AND transaction_type = 'Depreciation' AND notes LIKE ?`,
          [item.asset_id, `%${period}%`]
        );

        if (txRows.length > 0) {
          const { journal_id, id: txId } = txRows[0];

          // 1. Reverse accounting journal entry and update DB records inside one transaction
          await db.beginTransaction();
          try {
            if (journal_id) {
              await AccountingEngine.reverseJournalEntry(user.companyId, journal_id, db);
            }

            // Update Schedule Row
            await db.execute(
              `UPDATE asset_depreciation_schedule SET status = 'Planned', posted_date = NULL WHERE id = ?`,
              [item.id]
            );

            // Recalculate asset depreciation
            const currentAsset = (await db.query<any>('SELECT accumulated_depreciation, purchase_cost FROM fixed_assets WHERE id = ?', [item.asset_id]))[0];
            const newAccum = Math.max(0, (currentAsset.accumulated_depreciation || 0) - item.depreciation_amount);
            const newNbv = currentAsset.purchase_cost - newAccum;

            // Update Asset Row
            await db.execute(
              `UPDATE fixed_assets 
               SET accumulated_depreciation = ?, net_book_value = ?, status = 'Active'
               WHERE id = ?`,
              [newAccum, newNbv, item.asset_id]
            );

            // Delete depreciation transaction row
            await db.execute(`DELETE FROM asset_transactions WHERE id = ?`, [txId]);

            // Create Audit Log
            await db.execute(
              `INSERT INTO audit_logs (company_id, operator, action_type, details)
               VALUES (?, ?, 'Fixed Asset Depreciation Reversal', ?);`,
              [
                user.companyId,
                user.username,
                `Reversed depreciation for ${item.asset_name_en} (${item.asset_code}) for period ${period}, Amount: ${item.depreciation_amount} ILS`
              ]
            );

            await db.commit();
          } catch (dbErr) {
    if (dbErr && ((dbErr as any).name === 'MaintenanceModeError' || (dbErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (dbErr as any).messageAr || (dbErr as any).message,
        messageEn: (dbErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
            await db.rollback();
            throw dbErr;
          }
        }
      }

      return NextResponse.json({ message: 'Depreciation period reversed successfully / تم إلغاء ترحيل وإهلاك الفترة بنجاح' });
    }

    // 4. ASSET DISPOSAL / SALE
    if (action === 'dispose') {
      const { assetId, disposalDate, disposalType, disposalPrice, paidToAccount, notes } = body;

      if (!assetId || !disposalDate || !disposalType || !paidToAccount) {
        return NextResponse.json({ message: 'Asset ID, date, type and ledger account are required / بعض المدخلات الأساسية ناقصة' }, { status: 400 });
      }

      // Fetch asset details
      const assetRows = await db.query<any>(
        `SELECT * FROM fixed_assets WHERE id = ? AND company_id = ?`,
        [Number(assetId), user.companyId]
      );
      if (assetRows.length === 0) {
        return NextResponse.json({ message: 'Asset not found / الأصل غير موجود' }, { status: 404 });
      }
      const asset = assetRows[0];

      if (asset.status === 'Sold' || asset.status === 'Disposed') {
        return NextResponse.json({ message: 'Asset is already sold or disposed / الأصل الثابت مستبعد مسبقاً' }, { status: 400 });
      }

      const proceeds = Number(disposalPrice) || 0;
      const originalCost = asset.purchase_cost;
      const accumDeprec = asset.accumulated_depreciation || 0;
      const netBookValue = originalCost - accumDeprec;
      const gainLoss = proceeds - netBookValue;

      // Get settings accounts
      const disposalGainAcc = await getSetting(db, 'Disposal Gain Account', user.companyId) || '4003';
      const disposalLossAcc = await getSetting(db, 'Disposal Loss Account', user.companyId) || '5111';

      // Build Journal Entry Lines
      const jvLines = [];

      // Credit: Fixed Asset Cost Account (removes original asset cost)
      jvLines.push({ accountCode: asset.asset_account, debit: 0, credit: originalCost, notes: `Disposal: cost write-off` });

      // Debit: Accumulated Depreciation Account (closes accumulated depreciation balance)
      if (accumDeprec > 0) {
        jvLines.push({ accountCode: asset.accum_deprec_account, debit: accumDeprec, credit: 0, notes: `Disposal: clear accumulated deprec` });
      }

      // Debit: Proceeds Cash/Bank Account (records receipt of sale value)
      if (proceeds > 0) {
        jvLines.push({ accountCode: paidToAccount, debit: proceeds, credit: 0, notes: `Disposal proceeds` });
      }

      // Gain or Loss posting
      if (gainLoss > 0) {
        // Credit: Gain Account
        jvLines.push({ accountCode: disposalGainAcc, debit: 0, credit: gainLoss, notes: `Gain on asset disposal` });
      } else if (gainLoss < 0) {
        // Debit: Loss Account
        jvLines.push({ accountCode: disposalLossAcc, debit: Math.abs(gainLoss), credit: 0, notes: `Loss on asset disposal` });
      }

      // Post Journal Entry (JV)
      let journalId = null;
      await db.beginTransaction();
      try {
        journalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: disposalDate,
          refType: 'Manual',
          refNo: `FA-DISP-${asset.code}`,
          description: `استبعاد أصل ثابت: ${asset.name_ar} (النوع: ${disposalType}, الربح/الخسارة: ${gainLoss.toFixed(2)}) / Disposal of asset: ${asset.name_en} (${disposalType})`,
          operator: user.username,
          lines: jvLines
        }, db);

        // Update Database Asset details inside transaction
        // 1. Update Asset status to Sold/Disposed
        const statusValue = disposalType === 'Sale' ? 'Sold' : 'Disposed';
        await db.execute(
          `UPDATE fixed_assets 
           SET status = ?, net_book_value = 0, notes = ?
           WHERE id = ?`,
          [statusValue, (notes || '') + ` (Disposed on ${disposalDate} via JV: ${journalId})`, asset.id]
        );

        // 2. Log Asset Transaction
        await db.execute(
          `INSERT INTO asset_transactions (company_id, asset_id, transaction_type, transaction_date, amount, journal_id, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [user.companyId, asset.id, disposalType, disposalDate, proceeds, journalId, `Disposal gain/loss: ${gainLoss.toFixed(2)} ILS. NBV was ${netBookValue.toFixed(2)} ILS`]
        );

        // 3. Mark remaining depreciation schedule planned rows as 'Cancelled' so they don't run
        await db.execute(
          `UPDATE asset_depreciation_schedule 
           SET status = 'Cancelled'
           WHERE asset_id = ? AND status = 'Planned'`,
          [asset.id]
        );

        // 4. Create Audit Log
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details)
           VALUES (?, ?, 'Fixed Asset Disposal', ?);`,
          [
            user.companyId,
            user.username,
            `Disposed fixed asset: ${asset.name_en} (${asset.code}), Type: ${disposalType}, Proceeds: ${proceeds} ILS, Net Book Value: ${netBookValue} ILS, Gain/Loss: ${gainLoss} ILS, JV: ${journalId}`
          ]
        );

        await db.commit();
        return NextResponse.json({
          message: 'Asset disposal processed successfully and balanced JV posted / تم استبعاد الأصل بنجاح وترحيل قيد الاستبعاد المحاسبي الموزون',
          journalId,
          gainLoss
        });
      } catch (dbErr) {
    if (dbErr && ((dbErr as any).name === 'MaintenanceModeError' || (dbErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (dbErr as any).messageAr || (dbErr as any).message,
        messageEn: (dbErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
        await db.rollback();
        throw dbErr;
      }
    }

    return NextResponse.json({ message: 'Invalid action parameter / العملية غير صحيحة' }, { status: 400 });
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
    console.error('API Error in assets/route.ts:', err);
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

    const isAuthorized = await hasApiPermission(user, 'Journal_Entries', 'add');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied: Accounting permissions required. / لا تملك صلاحية تعديل الأصول' }, { status: 403 });
    }

    const body = await req.json();
    const {
      id, code, nameAr, nameEn, category, purchaseDate, purchaseCost, 
      usefulLifeMonths, depreciationMethod, assetAccount, 
      accumDeprecAccount, deprecExpenseAccount, paidFromAccount, notes
    } = body;

    if (!id || !code || !nameAr || !nameEn || !purchaseDate || !purchaseCost || !usefulLifeMonths || !depreciationMethod || !assetAccount || !accumDeprecAccount || !deprecExpenseAccount) {
      return NextResponse.json({ message: 'Missing required fields / بعض الحقول المطلوبة ناقصة' }, { status: 400 });
    }

    const db = await getDb();

    // Fetch existing asset
    const assetRows = await db.query<any>(
      `SELECT * FROM fixed_assets WHERE id = ? AND company_id = ?`,
      [Number(id), user.companyId]
    );
    if (assetRows.length === 0) {
      return NextResponse.json({ message: 'Asset not found / الأصل غير موجود' }, { status: 404 });
    }
    const existingAsset = assetRows[0];

    // Check duplicate code if changed
    if (existingAsset.code !== code) {
      const dup = await db.query<any>('SELECT id FROM fixed_assets WHERE code = ? AND company_id = ? AND id != ?', [code, user.companyId, Number(id)]);
      if (dup.length > 0) {
        return NextResponse.json({ message: 'Asset code already exists / رمز الأصل الثابت مسجل مسبقاً' }, { status: 400 });
      }
    }

    // Check if depreciation has been posted
    const postedLines = await db.query<any>(
      `SELECT SUM(depreciation_amount) as total_deprec, COUNT(*) as posted_count 
       FROM asset_depreciation_schedule 
       WHERE asset_id = ? AND company_id = ? AND status = 'Posted'`,
      [Number(id), user.companyId]
    );
    const postedCount = postedLines[0].posted_count || 0;
    const totalDeprec = postedLines[0].total_deprec || 0;

    const costNum = Number(purchaseCost);
    const lifeMonths = Number(usefulLifeMonths);

    // Case 1: No depreciation posted yet
    if (postedCount === 0) {
      let journalId = null;
      await db.beginTransaction();
      try {
      // Reverse old purchase JV
      const purchaseJvs = await db.query<any>(
        `SELECT journal_id FROM journal_entries WHERE ref_no = ? AND company_id = ?`,
        [`FA-PUR-${existingAsset.code}`, user.companyId]
      );
      if (purchaseJvs.length > 0) {
        await AccountingEngine.reverseJournalEntry(user.companyId, purchaseJvs[0].journal_id, db);
      }

      // Post new purchase JV
        journalId = await AccountingEngine.postJournalEntry({
          companyId: user.companyId,
          entryDate: purchaseDate,
          refType: 'Manual',
          refNo: `FA-PUR-${code}`,
          description: `تعديل شراء أصل ثابت: ${nameAr} (رمز: ${code}) / Edit Fixed Asset Purchase`,
          operator: user.username,
          lines: [
            { accountCode: assetAccount, debit: costNum, credit: 0, notes: notes || '' },
            { accountCode: paidFromAccount || existingAsset.paid_from_account || '1001', debit: 0, credit: costNum, notes: notes || '' }
          ]
        }, db);

        // Update Fixed Asset details
        await db.execute(
          `UPDATE fixed_assets 
           SET code = ?, name_ar = ?, name_en = ?, category = ?, purchase_date = ?, purchase_cost = ?, 
               useful_life_months = ?, depreciation_method = ?, net_book_value = ?, 
               asset_account = ?, accum_deprec_account = ?, deprec_expense_account = ?, notes = ?
           WHERE id = ? AND company_id = ?`,
          [
            code, nameAr, nameEn, category || 'General', purchaseDate, costNum,
            lifeMonths, depreciationMethod, costNum,
            assetAccount, accumDeprecAccount, deprecExpenseAccount, notes || '',
            Number(id), user.companyId
          ]
        );

        // Delete schedule
        await db.execute(
          `DELETE FROM asset_depreciation_schedule WHERE asset_id = ? AND company_id = ?`,
          [Number(id), user.companyId]
        );

        // Generate straight-line planned depreciation schedule
        if (depreciationMethod === 'Straight Line') {
          const periods = generatePeriods(purchaseDate, lifeMonths);
          const monthlyAmount = parseFloat((costNum / lifeMonths).toFixed(2));
          let remainingCost = costNum;

          for (let i = 0; i < periods.length; i++) {
            let amount = monthlyAmount;
            if (i === periods.length - 1) {
              amount = parseFloat(remainingCost.toFixed(2));
            } else {
              remainingCost -= monthlyAmount;
            }

            await db.execute(
              `INSERT INTO asset_depreciation_schedule (company_id, asset_id, period_name, depreciation_amount, status)
               VALUES (?, ?, ?, ?, 'Planned');`,
              [user.companyId, Number(id), periods[i], amount]
            );
          }
        }

        // Update purchase transaction
        await db.execute(
          `UPDATE asset_transactions 
           SET transaction_date = ?, amount = ?, journal_id = ?, notes = ?
           WHERE asset_id = ? AND transaction_type = 'Purchase' AND company_id = ?`,
          [purchaseDate, costNum, journalId, `Asset purchase JV: ${journalId}`, Number(id), user.companyId]
        );

        // Audit Log
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details)
           VALUES (?, ?, 'Fixed Asset Edit', ?);`,
          [user.companyId, user.username, `Edited fixed asset details: ${nameEn} (${code}), new cost: ${costNum}`]
        );

        await db.commit();
        return NextResponse.json({ message: 'Fixed Asset updated successfully / تم تعديل الأصل بنجاح' });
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

    // Case 2: Depreciation already posted
    const isCriticalChanged = 
      existingAsset.code !== code ||
      Number(existingAsset.purchase_cost) !== costNum ||
      Number(existingAsset.useful_life_months) !== lifeMonths ||
      existingAsset.asset_account !== assetAccount ||
      existingAsset.accum_deprec_account !== accumDeprecAccount ||
      existingAsset.deprec_expense_account !== deprecExpenseAccount;

    if (isCriticalChanged && !body.forceEditCritical) {
      return NextResponse.json({
        message: 'Depreciation has already been posted. Editing critical fields requires confirmation. / لقد تم ترحيل إهلاكات بالفعل. تعديل الحقول الحساسة يتطلب تأكيداً.',
        requiresForce: true
      }, { status: 409 });
    }

    // If critical fields changed and forceEditCritical is confirmed
    if (isCriticalChanged) {
      const remainingPeriods = lifeMonths - postedCount;
      if (remainingPeriods <= 0 && costNum > totalDeprec) {
        return NextResponse.json({ message: 'Useful life must be greater than already posted periods / يجب أن تكون مدة الاستهلاك أكبر من الفترات المرحلة بالفعل' }, { status: 400 });
      }

      // Adjust cost value in Ledger
      await db.beginTransaction();
      try {
      const difference = costNum - Number(existingAsset.purchase_cost);
      if (difference !== 0) {
          await AccountingEngine.postJournalEntry({
            companyId: user.companyId,
            entryDate: new Date().toISOString().split('T')[0],
            refType: 'Manual',
            refNo: `FA-ADJ-${code}`,
            description: `تعديل تكلفة أصل ثابت: ${nameAr} (الرمز: ${code}) / Cost Adjustment`,
            operator: user.username,
            lines: difference > 0 ? [
              { accountCode: assetAccount, debit: difference, credit: 0, notes: 'Cost increase adjustment' },
              { accountCode: paidFromAccount || '1001', debit: 0, credit: difference, notes: 'Cost increase adjustment' }
            ] : [
              { accountCode: paidFromAccount || '1001', debit: Math.abs(difference), credit: 0, notes: 'Cost decrease adjustment' },
              { accountCode: assetAccount, debit: 0, credit: Math.abs(difference), notes: 'Cost decrease adjustment' }
            ]
          }, db);
      }

        const remainingNbv = costNum - totalDeprec;

        // Delete planned lines
        await db.execute(
          `DELETE FROM asset_depreciation_schedule 
           WHERE asset_id = ? AND company_id = ? AND status = 'Planned'`,
          [Number(id), user.companyId]
        );

        // Regenerate remaining schedule periods
        if (remainingPeriods > 0 && depreciationMethod === 'Straight Line') {
          const lastPostedRow = await db.query<any>(
            `SELECT period_name FROM asset_depreciation_schedule 
             WHERE asset_id = ? AND company_id = ? AND status = 'Posted' 
             ORDER BY period_name DESC LIMIT 1`,
            [Number(id), user.companyId]
          );
          const lastPostedPeriod = lastPostedRow[0].period_name;
          const periods = generatePeriods(lastPostedPeriod + "-01", remainingPeriods);
          const monthlyAmount = parseFloat((remainingNbv / remainingPeriods).toFixed(2));
          let remainingCost = remainingNbv;

          for (let i = 0; i < periods.length; i++) {
            let amount = monthlyAmount;
            if (i === periods.length - 1) {
              amount = parseFloat(remainingCost.toFixed(2));
            } else {
              remainingCost -= monthlyAmount;
            }

            await db.execute(
              `INSERT INTO asset_depreciation_schedule (company_id, asset_id, period_name, depreciation_amount, status)
               VALUES (?, ?, ?, ?, 'Planned');`,
              [user.companyId, Number(id), periods[i], amount]
            );
          }
        }

        // Update asset details
        await db.execute(
          `UPDATE fixed_assets 
           SET code = ?, name_ar = ?, name_en = ?, category = ?, purchase_date = ?, purchase_cost = ?, 
               useful_life_months = ?, depreciation_method = ?, net_book_value = ?, 
               asset_account = ?, accum_deprec_account = ?, deprec_expense_account = ?, 
               status = CASE WHEN net_book_value <= 0 THEN 'Fully Depreciated' ELSE 'Active' END, notes = ?
           WHERE id = ? AND company_id = ?`,
          [
            code, nameAr, nameEn, category || 'General', purchaseDate, costNum,
            lifeMonths, depreciationMethod, remainingNbv,
            assetAccount, accumDeprecAccount, deprecExpenseAccount, notes || '',
            Number(id), user.companyId
          ]
        );

        // Audit Log
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details)
           VALUES (?, ?, 'Fixed Asset Edit', ?);`,
          [user.companyId, user.username, `Edited critical details of depreciating asset: ${nameEn} (${code}), cost adjusted to ${costNum}`]
        );

        await db.commit();
        return NextResponse.json({ message: 'Fixed Asset updated and schedule recalculated / تم تعديل الأصل وإعادة حساب جدول الإهلاك بنجاح' });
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
    } else {
      // Non-critical changes
      await db.beginTransaction();
      try {
        await db.execute(
          `UPDATE fixed_assets 
           SET name_ar = ?, name_en = ?, category = ?, notes = ?
           WHERE id = ? AND company_id = ?`,
          [nameAr, nameEn, category || 'General', notes || '', Number(id), user.companyId]
        );

        // Audit Log
        await db.execute(
          `INSERT INTO audit_logs (company_id, operator, action_type, details)
           VALUES (?, ?, 'Fixed Asset Edit', ?);`,
          [user.companyId, user.username, `Edited descriptive details of asset: ${nameEn} (${code})`]
        );

        await db.commit();
        return NextResponse.json({ message: 'Fixed Asset updated successfully / تم تعديل الأصل بنجاح' });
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
    console.error('API Error in assets/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
