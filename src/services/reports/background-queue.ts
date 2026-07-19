import { dbService } from '../db';
import { assertApplicationWritesAllowed } from '../maintenance/core';

export interface BackgroundJob {
  id: number;
  company_id: number;
  user_id: number;
  report_id: string;
  params_json: string;
  status: 'Pending' | 'Running' | 'Completed' | 'Failed';
  progress: number;
  file_path?: string;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

export class BIBackgroundQueue {
  static async createJob(companyId: number, userId: number, reportId: string, params: any): Promise<number> {
    assertApplicationWritesAllowed();
    await dbService.initialize();
    const result = await dbService.execute(
      `INSERT INTO report_background_jobs (company_id, user_id, report_id, params_json, status, progress) 
       VALUES (?, ?, ?, ?, 'Pending', 0);`,
      [companyId, userId, reportId, JSON.stringify(params)]
    );
    return Number(result.lastID);
  }

  static async updateProgress(jobId: number, progress: number, status: 'Pending' | 'Running' | 'Completed' | 'Failed' = 'Running', filePath?: string, errMsg?: string) {
    assertApplicationWritesAllowed();
    await dbService.initialize();
    await dbService.execute(
      `UPDATE report_background_jobs 
       SET progress = ?, status = ?, file_path = ?, error_message = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE id = ?;`,
      [progress, status, filePath || null, errMsg || null, jobId]
    );
  }

  static async getJob(jobId: number): Promise<BackgroundJob | null> {
    await dbService.initialize();
    const rows = await dbService.query<BackgroundJob>(
      `SELECT * FROM report_background_jobs WHERE id = ?;`,
      [jobId]
    );
    return rows[0] || null;
  }

  static async listJobs(companyId: number, limit: number = 20): Promise<BackgroundJob[]> {
    await dbService.initialize();
    return dbService.query<BackgroundJob>(
      `SELECT * FROM report_background_jobs WHERE company_id = ? ORDER BY created_at DESC LIMIT ?;`,
      [companyId, limit]
    );
  }

  static async cancelJob(jobId: number) {
    assertApplicationWritesAllowed();
    await dbService.initialize();
    await dbService.execute(
      `UPDATE report_background_jobs SET status = 'Failed', error_message = 'Cancelled by user' WHERE id = ?;`,
      [jobId]
    );
  }
}

