import { assertApplicationWritesAllowed, MaintenanceModeError } from '@/services/maintenance/core';
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, hasApiPermission, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';
import { addExchangeRate, getEffectiveExchangeRate, convertForeignToBaseCurrency } from '@/services/currency-service';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const db = await getDb();

    // Fetch company base currency
    const compRes = await db.query<any>(
      `SELECT base_currency FROM legal_companies WHERE id = ? AND tenant_id = ?`,
      [context.companyId, context.tenantId]
    );
    const baseCurrency = compRes.length > 0 ? compRes[0].base_currency : 'ILS';

    // Fetch rates
    const rates = await db.query<any>(
      `SELECT id, base_currency as "baseCurrency", target_currency as "targetCurrency", 
              rate_base_per_target as "rateBasePerTarget", effective_date as "effectiveDate", source_type as "sourceType"
       FROM exchange_rates 
       WHERE tenant_id = ? AND legal_company_id = ?
       ORDER BY effective_date DESC`,
      [context.tenantId, context.companyId]
    );

    return NextResponse.json({ baseCurrency, rates });
  } catch (err) {
    if (err instanceof MaintenanceModeError || (err && (err as any).code === 'MAINTENANCE_MODE')) {
      throw err;
    }
    console.error('API Error in currencies GET:', err);
    return NextResponse.json({ message: 'An unexpected server error occurred.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const isAuthorized = await hasApiPermission(user, 'Chart_of_Accounts', 'edit');
    if (!isAuthorized) {
      return NextResponse.json({ message: 'Access Denied' }, { status: 403 });
    }

    const { baseCurrency, targetCurrency, rateBasePerTarget, effectiveDate, sourceType } = await req.json();

    if (!baseCurrency || !targetCurrency || !rateBasePerTarget || !effectiveDate) {
      return NextResponse.json({ message: 'Required exchange rate parameters missing' }, { status: 400 });
    }

    const rate = await addExchangeRate(
      {
        tenantId: context.tenantId,
        companyId: context.companyId,
        userId: user.userId || 1,
        username: user.username || 'User'
      },
      {
        baseCurrency,
        targetCurrency,
        rateBasePerTarget: Number(rateBasePerTarget),
        effectiveDate,
        sourceType
      }
    );

    return NextResponse.json({ message: 'Exchange rate added successfully', rate });
  } catch (err: any) {
    if (err instanceof MaintenanceModeError || (err && err.code === 'MAINTENANCE_MODE')) {
      throw err;
    }
    console.error('API Error in currencies POST:', err);
    return NextResponse.json({ message: err.message || 'Server error' }, { status: 400 });
  }
}
