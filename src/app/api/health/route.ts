// C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/app/api/health/route.ts
import { NextResponse } from 'next/server';
import { isFullMaintenance } from '@/services/maintenance/core';

export async function GET() {
  return NextResponse.json(
    { status: 'OK', maintenance: isFullMaintenance() },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate'
      }
    }
  );
}
