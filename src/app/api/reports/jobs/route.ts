import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { BIBackgroundQueue } from '@/services/reports/background-queue';
import { assertApplicationWritesAllowed } from '@/services/maintenance/core';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const limit = Number(req.nextUrl.searchParams.get('limit') || '20');
    const jobs = await BIBackgroundQueue.listJobs(user.companyId, limit);
    return NextResponse.json({ jobs });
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
    return NextResponse.json({ message: (err as any).message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) { return withContext(req, (context) => POST_handler(req, context)); }
async function POST_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { reportId, params } = await req.json();
    const jobId = await BIBackgroundQueue.createJob(user.companyId, user.userId, reportId, params);
    
    // Simulate background processing worker running asynchronously
    // In real environment, this is picked up by a separate worker service.
    // For Vercel Serverless environment, we trigger a microtask to execute it.
    setTimeout(async () => {
      try {
        // Double check maintenance mode at the start of background task
        assertApplicationWritesAllowed();

        await BIBackgroundQueue.updateProgress(jobId, 10, 'Running');
        const { BIReportEngine } = await import('@/services/reports/engine');
        const res = await BIReportEngine.execute(user.companyId, user.userId, user.username, {
          reportId,
          version: params.version || '1.0.0',
          ...params
        });
        
        // Double check maintenance mode before completion write
        assertApplicationWritesAllowed();
        await BIBackgroundQueue.updateProgress(jobId, 100, 'Completed', `/api/reports/query-cache?hash=${jobId}`);
      } catch (workerErr: any) {
    if (workerErr && (workerErr.name === 'MaintenanceModeError' || (workerErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (workerErr as any).messageAr || workerErr.message,
        messageEn: (workerErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
        try {
          // Double check maintenance mode before writing failure progress
          assertApplicationWritesAllowed();
          await BIBackgroundQueue.updateProgress(jobId, 0, 'Failed', undefined, workerErr.message || 'Worker Failed');
        } catch (failErr) {
    if (failErr && ((failErr as any).name === 'MaintenanceModeError' || (failErr as any).code === 'MAINTENANCE_MODE')) {
      return NextResponse.json({
        message: (failErr as any).messageAr || (failErr as any).message,
        messageEn: (failErr as any).messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
          // If maintenance mode is active, do not write failure progress, just exit cleanly
          console.warn('Could not write worker failure state due to maintenance mode');
        }
      }
    }, 100);

    return NextResponse.json({ jobId, message: 'Background job scheduled successfully' });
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
    // If it's a MaintenanceModeError, let it be caught by the standard handler or propagate
    if (err.code === 'MAINTENANCE_MODE') {
      return NextResponse.json({
        message: err.messageAr,
        messageEn: err.messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
    return NextResponse.json({ message: (err as any).message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) { return withContext(req, (context) => DELETE_handler(req, context)); }
async function DELETE_handler(req: NextRequest, context: any) {
  try {
    assertApplicationWritesAllowed();
    assertApplicationWritesAllowed();
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const jobId = Number(req.nextUrl.searchParams.get('jobId') || '0');
    await BIBackgroundQueue.cancelJob(jobId);
    return NextResponse.json({ message: 'Background job cancelled successfully' });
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
    if (err.code === 'MAINTENANCE_MODE') {
      return NextResponse.json({
        message: err.messageAr,
        messageEn: err.messageEn,
        error: 'Service Unavailable',
        code: 'MAINTENANCE_MODE'
      }, {
        status: 503,
        headers: { 'Retry-After': '120', 'Cache-Control': 'no-store' }
      });
    }
    return NextResponse.json({ message: (err as any).message }, { status: 500 });
  }
}

