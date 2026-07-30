// src/services/tenant-backup-service.ts
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Pool } from 'pg';

export interface BackupManifest {
  packageId: string;
  tenantId: string;
  packageName: string;
  schemaVersion: string;
  createdAt: string;
  createdBy: number;
  rowCounts: Record<string, number>;
  sha256Hash: string;
  tablesExported: string[];
}

export interface BackupPackageResult {
  packageId: string;
  tenantId: string;
  storagePath: string;
  fileSize: number;
  sha256Hash: string;
  manifest: BackupManifest;
}

export class TenantBackupService {
  private baseStorageDir: string;

  constructor(baseDir?: string) {
    this.baseStorageDir = baseDir || path.resolve(process.cwd(), 'private_storage');
  }

  public async exportTenantBackup(pool: Pool, tenantId: string, userId: number): Promise<BackupPackageResult> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      // Verify tenant exists
      const tRes = await client.query('SELECT id, code, name FROM tenants WHERE id = $1', [tenantId]);
      if (tRes.rows.length === 0) {
        throw new Error(`TENANT_BACKUP_ERROR: Tenant ${tenantId} not found.`);
      }

      const tenant = tRes.rows[0];
      const packageId = crypto.randomUUID();
      const timestampStr = new Date().toISOString().replace(/[:\.]/g, '-');
      const packageName = `backup_${tenant.code}_${timestampStr}.json`;
      const relStoragePath = path.join('tenants', tenantId, 'backups', packageId, packageName).replace(/\\/g, '/');
      const fullPath = path.join(this.baseStorageDir, relStoragePath);

      // Export tenant-scoped tables only
      const tablesToBackup = [
        'legal_companies',
        'branches',
        'fiscal_years',
        'accounts',
        'customers',
        'suppliers',
        'user_access_assignments',
        'tenant_memberships',
        'security_audit_events'
      ];

      const backupData: Record<string, any[]> = {};
      const rowCounts: Record<string, number> = {};

      for (const tbl of tablesToBackup) {
        let query = '';
        let params: any[] = [tenantId];
        if (['legal_companies', 'branches', 'fiscal_years', 'accounts', 'customers', 'suppliers', 'security_audit_events'].includes(tbl)) {
          query = `SELECT * FROM ${tbl} WHERE tenant_id = $1`;
        } else if (tbl === 'tenant_memberships') {
          query = `SELECT * FROM tenant_memberships WHERE tenant_id = $1`;
        } else if (tbl === 'user_access_assignments') {
          query = `SELECT * FROM user_access_assignments WHERE user_id IN (SELECT user_id FROM tenant_memberships WHERE tenant_id = $1)`;
        }

        if (query) {
          const res = await client.query(query, params);
          backupData[tbl] = res.rows;
          rowCounts[tbl] = res.rows.length;
        }
      }

      const manifestContent = JSON.stringify({
        packageId,
        tenantId,
        packageName,
        schemaVersion: '1.0.0',
        createdAt: new Date().toISOString(),
        createdBy: userId,
        rowCounts,
        tablesExported: tablesToBackup,
        data: backupData
      }, null, 2);

      const buffer = Buffer.from(manifestContent, 'utf8');
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, buffer);

      // Insert record in tenant_backup_packages
      await client.query(`
        INSERT INTO tenant_backup_packages (
          id, tenant_id, package_name, storage_path, schema_version,
          row_counts_json, file_size, sha256_hash, created_by, status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Ready');
      `, [
        packageId, tenantId, packageName, relStoragePath, '1.0.0',
        JSON.stringify(rowCounts), buffer.length, sha256, userId
      ]);

      // Record audit event
      await client.query(`
        INSERT INTO security_audit_events (
          tenant_id, user_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id, safe_metadata, occurred_at
        ) VALUES ($1, $2, 'User', 'system_user', 'TenantBackupCreated', 'tenant_backup_packages', $3, 'Success', gen_random_uuid(), $4, NOW());
      `, [
        tenantId, userId, packageId,
        JSON.stringify({ packageId, packageName, fileSize: buffer.length, sha256 })
      ]);

      await client.query('COMMIT;');

      const manifest: BackupManifest = {
        packageId,
        tenantId,
        packageName,
        schemaVersion: '1.0.0',
        createdAt: new Date().toISOString(),
        createdBy: userId,
        rowCounts,
        sha256Hash: sha256,
        tablesExported: tablesToBackup
      };

      return {
        packageId,
        tenantId,
        storagePath: relStoragePath,
        fileSize: buffer.length,
        sha256Hash: sha256,
        manifest
      };
    } catch (err) {
      await client.query('ROLLBACK;');
      throw err;
    } finally {
      client.release();
    }
  }

  public async validateBackupPackage(fullPath: string, expectedTenantId: string): Promise<any> {
    if (!fs.existsSync(fullPath)) {
      throw new Error(`TENANT_RESTORE_ERROR: Backup package file not found at ${fullPath}`);
    }

    const content = fs.readFileSync(fullPath, 'utf8');
    const buffer = Buffer.from(content, 'utf8');
    const actualSha256 = crypto.createHash('sha256').update(buffer).digest('hex');

    let parsed: any;
    try {
      parsed = JSON.parse(content);
    } catch (e) {
      throw new Error('TENANT_RESTORE_ERROR: Corrupted backup package. Invalid JSON format.');
    }

    if (parsed.tenantId !== expectedTenantId) {
      throw new Error(`TENANT_RESTORE_ERROR: Cross-tenant restore blocked! Package tenant (${parsed.tenantId}) does not match target tenant (${expectedTenantId}).`);
    }

    if (parsed.sha256Hash && parsed.sha256Hash !== actualSha256) {
      throw new Error('TENANT_RESTORE_ERROR: Backup package integrity check failed. SHA-256 hash mismatch.');
    }

    return parsed;
  }

  public async restoreTenantBackupDryRun(pool: Pool, packagePath: string, tenantId: string): Promise<{ rowCounts: Record<string, number>; validationStatus: string }> {
    const fullPath = path.join(this.baseStorageDir, packagePath);
    const parsed = await this.validateBackupPackage(fullPath, tenantId);
    return {
      rowCounts: parsed.rowCounts || {},
      validationStatus: 'DRY_RUN_PASSED'
    };
  }
}
