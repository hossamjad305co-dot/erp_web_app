import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

// GET settings and USD exchange rate
export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const db = await getDb();

    // 1. Fetch settings from settings table
    const settingsRows = await db.query<any>(
      `SELECT name, value FROM settings WHERE company_id = ?`,
      [user.companyId]
    );

    const settingsMap: Record<string, string> = {};
    for (const row of settingsRows) {
      settingsMap[row.name] = row.value;
    }

    // 2. Fetch USD currency details (exchange rate)
    const currencies = await db.query<any>(
      `SELECT exchange_rate, symbol FROM currencies WHERE currency_code = ? AND company_id = ?`,
      ['USD', user.companyId]
    );

    const usdRate = currencies.length > 0 ? currencies[0].exchange_rate : 3.7;

    return NextResponse.json({
      settings: settingsMap,
      usdExchangeRate: usdRate
    }, {
      headers: {
        'Cache-Control': 'private, max-age=10, stale-while-revalidate=5'
      }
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
    console.error('API Error in settings/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}

// POST update settings and exchange rate
export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    // Checking administrator permission
    const isAuthorized = await hasApiPermission(user, 'Settings', 'add');
    if (!isAuthorized) {
      return NextResponse.json(
        { message: 'Access Denied: Admin permissions required. / لا تملك صلاحية تعديل الإعدادات' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const db = await getDb();
    
    await db.beginTransaction();
    try {
      for (const [key, val] of Object.entries(body)) {
        if (key === 'usdExchangeRate') {
          // Special case: update currencies table
          await db.execute(
            `UPDATE currencies SET exchange_rate = ? WHERE currency_code = 'USD' AND company_id = ?`,
            [Number(val), user.companyId]
          );
        } else {
          // Map camelCase body keys to exact settings names in DB
          let dbKey = key;
          if (key === 'storeName') dbKey = 'Store Name';
          else if (key === 'taxRate') dbKey = 'Tax Rate';
          else if (key === 'autoBackup') dbKey = 'Auto-Backup on Close';
          else if (key === 'salariesExpenseAccount') dbKey = 'Salaries Expense Account';
          else if (key === 'employeeAdvancesAccount') dbKey = 'Employee Advances Account';
          else if (key === 'employeePayablesAccount') dbKey = 'Employee Payables Account';
          else if (key === 'fixedAssetAccount') dbKey = 'Fixed Asset Account';
          else if (key === 'accumulatedDepreciationAccount') dbKey = 'Accumulated Depreciation Account';
          else if (key === 'depreciationExpenseAccount') dbKey = 'Depreciation Expense Account';
          else if (key === 'inventoryLossExpenseAccount') dbKey = 'Inventory Loss Expense Account';
          else if (key === 'disposalGainAccount') dbKey = 'Disposal Gain Account';
          else if (key === 'disposalLossAccount') dbKey = 'Disposal Loss Account';

          await db.execute(
            `INSERT INTO settings (name, company_id, value, description)
             VALUES (?, ?, ?, 'System Configuration Setting')
             ON CONFLICT(name, company_id) DO UPDATE SET value = ?;`,
            [dbKey, user.companyId, String(val), String(val)]
          );
        }
      }

      await db.commit();
      return NextResponse.json({ message: 'Settings updated successfully / تم حفظ الإعدادات بنجاح' });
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
    console.error('API Error in settings/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
