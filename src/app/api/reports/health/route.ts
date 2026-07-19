import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { dbService } from '@/services/db';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user || user.role !== 'Administrator') {
      return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
    }

    await dbService.initialize();

    // 1. Slowest reports
    const slowest = await dbService.query<any>(`
      SELECT report_id, AVG(execution_duration_ms) as avg_duration, COUNT(*) as exec_count
      FROM report_audit_logs
      WHERE company_id = ?
      GROUP BY report_id
      ORDER BY avg_duration DESC
      LIMIT 5;
    `, [user.companyId]);

    // 2. Most frequently used reports
    const mostUsed = await dbService.query<any>(`
      SELECT report_id, COUNT(*) as exec_count
      FROM report_audit_logs
      WHERE company_id = ?
      GROUP BY report_id
      ORDER BY exec_count DESC
      LIMIT 5;
    `, [user.companyId]);

    // 3. Cache performance stats
    const cacheStats = await dbService.query<any>(`
      SELECT 
        SUM(CASE WHEN action_type LIKE '%Cache%' THEN 1 ELSE 0 END) as cache_hits,
        SUM(CASE WHEN action_type = 'Execute' THEN 1 ELSE 0 END) as direct_runs
      FROM report_audit_logs
      WHERE company_id = ?;
    `, [user.companyId]);

    // 4. Background jobs summary
    const backgroundJobs = await dbService.query<any>(`
      SELECT status, COUNT(*) as job_count
      FROM report_background_jobs
      WHERE company_id = ?
      GROUP BY status;
    `, [user.companyId]);

    return NextResponse.json({
      slowest,
      mostUsed,
      cacheStats: cacheStats[0] || { cache_hits: 0, direct_runs: 0 },
      backgroundJobs
    });
  } catch (err: any) {
    return NextResponse.json({ message: (err as any).message }, { status: 500 });
  }
}
