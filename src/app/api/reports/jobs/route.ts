import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/services/api-guard';
import { BIBackgroundQueue } from '@/services/reports/background-queue';

export async function GET(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const limit = Number(req.nextUrl.searchParams.get('limit') || '20');
    const jobs = await BIBackgroundQueue.listJobs(user.companyId, limit);
    return NextResponse.json({ jobs });
  } catch (err: any) {
    return NextResponse.json({ message: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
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
        await BIBackgroundQueue.updateProgress(jobId, 10, 'Running');
        const { BIReportEngine } = await import('@/services/reports/engine');
        const res = await BIReportEngine.execute(user.companyId, user.userId, user.username, {
          reportId,
          version: params.version || '1.0.0',
          ...params
        });
        await BIBackgroundQueue.updateProgress(jobId, 100, 'Completed', `/api/reports/query-cache?hash=${jobId}`);
      } catch (workerErr: any) {
        await BIBackgroundQueue.updateProgress(jobId, 0, 'Failed', undefined, workerErr.message || 'Worker Failed');
      }
    }, 100);

    return NextResponse.json({ jobId, message: 'Background job scheduled successfully' });
  } catch (err: any) {
    return NextResponse.json({ message: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const jobId = Number(req.nextUrl.searchParams.get('jobId') || '0');
    await BIBackgroundQueue.cancelJob(jobId);
    return NextResponse.json({ message: 'Background job cancelled successfully' });
  } catch (err: any) {
    return NextResponse.json({ message: err.message }, { status: 500 });
  }
}
