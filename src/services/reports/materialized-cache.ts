import { dbService } from '../db';

export class BIMaterializedCache {
  /**
   * Retrieves a cached report value if it exists and hasn't expired.
   */
  static async getCache(companyId: number, reportId: string, paramsHash: string): Promise<any | null> {
    await dbService.initialize();
    const rows = await dbService.query<any>(
      `SELECT cache_data, expires_at FROM report_materialized_cache 
       WHERE company_id = ? AND report_id = ? AND params_hash = ?;`,
      [companyId, reportId, paramsHash]
    );

    if (rows.length === 0) return null;

    const entry = rows[0];
    const expiry = new Date(entry.expires_at).getTime();
    const now = new Date().getTime();

    if (now > expiry) {
      // Clean up expired cache entry in the background
      this.clearSpecificCache(companyId, reportId, paramsHash);
      return null;
    }

    try {
      return JSON.parse(entry.cache_data);
    } catch {
      return null;
    }
  }

  /**
   * Saves a report result to the cache with an expiration policy (default 60 minutes).
   */
  static async saveCache(
    companyId: number,
    reportId: string,
    paramsHash: string,
    data: any,
    ttlMinutes: number = 60
  ): Promise<void> {
    await dbService.initialize();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60000).toISOString().replace('T', ' ').substring(0, 19);
    const serializedData = JSON.stringify(data);

    // Upsert logic for SQLite / Postgres
    await dbService.execute(
      `DELETE FROM report_materialized_cache WHERE company_id = ? AND report_id = ? AND params_hash = ?;`,
      [companyId, reportId, paramsHash]
    );

    await dbService.execute(
      `INSERT INTO report_materialized_cache (company_id, report_id, params_hash, cache_data, expires_at) 
       VALUES (?, ?, ?, ?, ?);`,
      [companyId, reportId, paramsHash, serializedData, expiresAt]
    );
  }

  static async clearSpecificCache(companyId: number, reportId: string, paramsHash: string) {
    await dbService.execute(
      `DELETE FROM report_materialized_cache WHERE company_id = ? AND report_id = ? AND params_hash = ?;`,
      [companyId, reportId, paramsHash]
    );
  }

  static async clearAllCache(companyId: number) {
    await dbService.initialize();
    await dbService.execute(
      `DELETE FROM report_materialized_cache WHERE company_id = ?;`,
      [companyId]
    );
  }
}
