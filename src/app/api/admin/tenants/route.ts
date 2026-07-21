// src/app/api/admin/tenants/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '../../../../services/api-guard';
import { AdminService } from '../../../../services/admin-service';

export async function GET(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getRequestUser(req);
    if (!user || (user.role !== 'PlatformOperator' && user.role !== 'SupportAgent')) {
      return NextResponse.json(
        { message: 'Forbidden: Platform Administration restricted to Platform Operators or Support Agents.' },
        { status: 403 }
      );
    }

    const tenants = await AdminService.listTenants();
    return NextResponse.json(tenants);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ message: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const user = await getRequestUser(req);
    // Platform Operator separation: Must have PlatformOperator role for mutations.
    if (!user || user.role !== 'PlatformOperator') {
      return NextResponse.json(
        { message: 'Forbidden: Tenant plan and status mutations restricted to Platform Operators.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { action, tenantId, planCode, reason } = body;

    if (!action || !tenantId || !reason) {
      return NextResponse.json({ message: 'Missing action, tenantId, or reason' }, { status: 400 });
    }

    if (action === 'suspend') {
      await AdminService.suspendTenant(tenantId, reason);
      return NextResponse.json({ message: 'Tenant suspended successfully / تم إيقاف المستأجر بنجاح' });
    } else if (action === 'reactivate') {
      await AdminService.reactivateTenant(tenantId, reason);
      return NextResponse.json({ message: 'Tenant reactivated successfully / تم إعادة تفعيل المستأجر بنجاح' });
    } else if (action === 'change_plan') {
      if (!planCode) {
        return NextResponse.json({ message: 'planCode is required for change_plan action' }, { status: 400 });
      }
      await AdminService.changeTenantPlan(tenantId, planCode, reason);
      return NextResponse.json({ message: 'Tenant subscription plan changed successfully / تم تغيير الباقة بنجاح' });
    } else {
      return NextResponse.json({ message: `Invalid action: ${action}` }, { status: 400 });
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal Server Error';
    return NextResponse.json({ message: msg }, { status: 500 });
  }
}
