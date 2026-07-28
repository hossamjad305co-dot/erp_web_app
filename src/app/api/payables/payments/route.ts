// src/app/api/payables/payments/route.ts
import { NextResponse } from 'next/server';
import { getDb } from '@/services/db';
import { VendorPaymentService } from '@/services/ap/vendor-payment-service';

export async function GET(req: Request) {
  try {
    const db = await getDb();
    const tenantId = req.headers.get('x-tenant-id') || '00000000-0000-0000-0000-000000000001';

    const payments = await db.query(
      `SELECT id, voucher_no, amount, payment_mode, reference_no, status, voucher_date, beneficiary_name, created_by 
       FROM payment_vouchers 
       WHERE tenant_id = ? AND payment_type = 'SupplierPayment'
       ORDER BY voucher_date DESC`,
      [tenantId]
    );

    return NextResponse.json({ success: true, data: payments });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const tenantId = req.headers.get('x-tenant-id') || body.tenant_id || '00000000-0000-0000-0000-000000000001';

    const voucher = await VendorPaymentService.createVendorPayment({
      ...body,
      tenant_id: tenantId
    });

    return NextResponse.json({ success: true, data: voucher }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 400 });
  }
}
