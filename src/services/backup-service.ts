// src/services/backup-service.ts
import { getDb } from './db';
import { getStorageProvider } from './storage';
import { tableRegistry, assertRegistryCompleteness } from './storage/table-registry';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';

const BACKUPS_DIR = path.join(process.cwd(), 'private_backups');
if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

export interface BackupManifest {
  packageId: string;
  tenantId: string;
  schemaVersion: string;
  exportedAt: string;
  exportedBy: string;
  tableInventory: Record<string, number>;
  fileInventory: Array<{ path: string; hash: string; size: number }>;
  totals: {
    debitCreditDiff: number;
    rowCount: number;
  };
}

/**
 * Gets sorted tables from registry based on order.
 */
function getOrderedTables(type: 'export' | 'restore'): string[] {
  const entries = Object.values(tableRegistry);
  if (type === 'export') {
    return entries
      .filter(e => e.ownershipType !== 'platform_global' && e.ownershipType !== 'migration_internal' && e.ownershipType !== 'explicitly_excluded')
      .sort((a, b) => a.exportOrder - b.exportOrder)
      .map(e => e.tableName);
  } else {
    return entries
      .filter(e => e.ownershipType !== 'platform_global' && e.ownershipType !== 'migration_internal' && e.ownershipType !== 'explicitly_excluded')
      .sort((a, b) => a.restoreOrder - b.restoreOrder)
      .map(e => e.tableName);
  }
}

/**
 * Exports single-tenant data and private document attachments safely.
 */
export async function exportTenantBackup(
  tenantId: string,
  operator: string,
  notes?: string
): Promise<string> {
  const db = await getDb();
  const storage = getStorageProvider();

  // 0. Registry Completeness Check
  await assertRegistryCompleteness(db);

  // Get active migrations count as schema version
  const migrationRows = await db.query<any>(`
    SELECT COUNT(*) as cnt FROM information_schema.tables WHERE table_name = '_migrations_history'
  `);
  const schemaVersion = migrationRows[0].cnt > 0 ? 'multi-migration-active' : 'v1.0';

  const orderedTables = getOrderedTables('export');
  const tablesData: Record<string, any[]> = {};
  let totalRowsCount = 0;

  // 1. Dump tenant rows for each scoped table based on ownership registry rules
  for (const tableName of orderedTables) {
    const entry = tableRegistry[tableName];
    try {
      let rows: any[] = [];
      if (entry.ownershipType === 'parent_derived') {
        // Retrieve rows via join with parent table
        const parentTable = entry.parentTable!;
        const parentEntry = tableRegistry[parentTable];
        if (parentEntry.directScopeColumns.includes('tenant_id')) {
          rows = await db.query<any>(
            `SELECT child.* FROM ${tableName} child
             JOIN ${parentTable} parent ON ${entry.joinPath}
             WHERE parent.tenant_id = ?`,
            [tenantId]
          );
        }
      } else if (entry.directScopeColumns.includes('tenant_id')) {
        rows = await db.query<any>(`SELECT * FROM ${tableName} WHERE tenant_id = ?`, [tenantId]);
      }

      tablesData[tableName] = rows;
      totalRowsCount += rows.length;
    } catch (err) {
      console.warn(`Skipped table ${tableName} during backup:`, err);
    }
  }

  // 2. Fetch tenant private files metadata and binary contents
  const files = await db.query<any>(`
    SELECT dv.storage_path, dv.sha256_hash, dv.size_bytes
    FROM documents d
    JOIN document_versions dv ON dv.document_id = d.id
    WHERE d.tenant_id = ? AND d.status = 'Active' AND dv.upload_state = 'Active'
  `, [tenantId]);

  const fileInventory: Array<{ path: string; hash: string; size: number }> = [];
  const filesData: Record<string, string> = {}; // base64 encoded file buffers

  for (const f of files) {
    try {
      const buffer = await storage.readObject(f.storage_path);
      filesData[f.storage_path] = buffer.toString('base64');
      fileInventory.push({
        path: f.storage_path,
        hash: f.sha256_hash,
        size: Number(f.size_bytes)
      });
    } catch (err) {
      console.error(`Failed to read file ${f.storage_path} from storage:`, err);
    }
  }

  // 3. Compute ledger totals for reconciliation
  const ledgerRows = await db.query<any>(`
    SELECT COALESCE(SUM(debit) - SUM(credit), 0) as diff
    FROM journal_entry_lines
    WHERE tenant_id = ?
  `, [tenantId]);
  const debitCreditDiff = Number(ledgerRows[0].diff);

  const packageId = crypto.randomUUID();
  const payloadDigest = crypto.createHash('sha256').update(JSON.stringify(tablesData)).digest('hex');

  const manifest = {
    packageId,
    formatVersion: '1.0',
    schemaVersion,
    migrationVersion: '0019',
    tenantId,
    scope: {},
    registryVersion: '1.0',
    tableInventory: orderedTables,
    rowCounts: Object.fromEntries(Object.entries(tablesData).map(([t, r]) => [t, r.length])),
    objectInventory: fileInventory,
    accountingTotals: { debitCreditDiff },
    receivablePayableTotals: {},
    inventoryTotals: {},
    encryptionMetadata: {},
    createdAt: new Date().toISOString(),
    createdBy: operator,
    payloadDigest
  };

  const packagePayload = {
    manifest,
    data: tablesData,
    files: filesData
  };

  // Compress to canonical Gzip format
  const jsonStr = JSON.stringify(packagePayload);
  const compressed = zlib.gzipSync(Buffer.from(jsonStr));

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `tenant_${tenantId}_backup_${timestamp}.json.gz`;
  const filePath = path.join(BACKUPS_DIR, fileName);

  fs.writeFileSync(filePath, compressed);

  const fileHash = crypto.createHash('sha256').update(compressed).digest('hex');

  // Insert metadata record in tenant_backup_packages
  await db.execute(
    `INSERT INTO tenant_backup_packages (
      id, tenant_id, package_name, export_version, schema_version,
      file_path, file_size, sha256_hash, created_by, notes
    ) VALUES (?, ?, ?, '1.0', ?, ?, ?, ?, ?, ?);`,
    [packageId, tenantId, fileName, schemaVersion, filePath, compressed.length, fileHash, operator, notes || '']
  );

  return filePath;
}

/**
 * Validates and restores a single-tenant backup package cleanly (no TRUNCATE).
 */
export async function restoreTenantBackup(
  tenantId: string,
  backupPackageId: string,
  operator: string
): Promise<void> {
  const db = await getDb();
  const storage = getStorageProvider();

  // 0. Production & Durable Storage Guards
  const isProd = process.env.NODE_ENV === 'production' || process.env.RUNNING_IN_PRODUCTION === 'true';
  const isLocal = process.env.STORAGE_PROVIDER === 'local' || !process.env.STORAGE_PROVIDER;
  if (isProd) {
    throw new Error("Security Safeguard: Database restore operations are disabled in production environments.");
  }
  if (isLocal) {
    if (process.env.NODE_ENV !== 'development') {
      throw new Error("Security Safeguard: Local filesystem restore is restricted to development environments only. Durable rollback provider is unavailable.");
    }
  }

  // 1. Registry Completeness Check
  await assertRegistryCompleteness(db);

  // 2. Existing Tenant Replacement Guard
  // Verify target tenant is completely empty across all registered tables to prevent data overwrite
  for (const tableName of Object.keys(tableRegistry)) {
    const entry = tableRegistry[tableName];
    if (entry.directScopeColumns.includes('tenant_id')) {
      const check = await db.query<any>(
        `SELECT COUNT(*) as cnt FROM ${tableName} WHERE tenant_id = ?`,
        [tenantId]
      );
      if (Number(check[0].cnt) > 0) {
        throw new Error(`Security Safeguard: Replacement restore of an existing active tenant is disabled. Table ${tableName} contains active rows.`);
      }
    }
  }

  // Create restore job record
  const jobId = crypto.randomUUID();
  await db.execute(
    `INSERT INTO restore_jobs (id, tenant_id, backup_package_id, status, started_by)
     VALUES (?, ?, ?, 'Validating', ?);`,
    [jobId, tenantId, backupPackageId, operator]
  );

  const writeValidationResult = async (type: string, status: 'Success' | 'Failure', details: string) => {
    await db.execute(
      `INSERT INTO restore_validation_results (id, restore_job_id, tenant_id, check_type, status, details)
       VALUES (gen_random_uuid(), ?, ?, ?, ?, ?);`,
      [jobId, tenantId, type, status, details]
    );
  };

  try {
    // Fetch package info
    const pkgRows = await db.query<any>(
      `SELECT file_path, sha256_hash FROM tenant_backup_packages WHERE id = ? AND tenant_id = ?`,
      [backupPackageId, tenantId]
    );

    if (pkgRows.length === 0) {
      throw new Error('Backup package not found or permission denied.');
    }

    const { file_path: filePath, sha256_hash: expectedHash } = pkgRows[0];

    if (!fs.existsSync(filePath)) {
      throw new Error(`Backup file does not exist at local path: ${filePath}`);
    }

    // Validate file checksum
    const buffer = fs.readFileSync(filePath);
    const actualHash = crypto.createHash('sha256').update(buffer).digest('hex');
    if (actualHash !== expectedHash) {
      await writeValidationResult('ChecksumValidation', 'Failure', 'SHA-256 package hash mismatch.');
      throw new Error('Backup package integrity check failed (hash mismatch).');
    }
    await writeValidationResult('ChecksumValidation', 'Success', 'Package hash matches database manifest.');

    // Decompress and parse payload
    const decompressed = zlib.gunzipSync(buffer).toString('utf8');
    const { manifest, data: tablesData, files: filesData } = JSON.parse(decompressed);

    if (manifest.tenantId !== tenantId) {
      await writeValidationResult('TenantMismatch', 'Failure', 'Backup tenant does not match destination tenant.');
      throw new Error('Security Error: Restoring a package intended for another tenant is prohibited.');
    }

    // Ledger reconciliation check
    if (Math.abs(manifest.accountingTotals.debitCreditDiff) > 0.01) {
      await writeValidationResult('LedgerReconciliation', 'Failure', `Imbalanced trial balance detected in backup (Diff: ${manifest.accountingTotals.debitCreditDiff}).`);
      throw new Error('Validation Error: Trial balance is not balanced in the backup package.');
    }
    await writeValidationResult('LedgerReconciliation', 'Success', 'Ledger matches trial balance standards.');

    const orderedTables = getOrderedTables('restore');

    // 3. Take rollback snapshot of current tenant partition (will be empty)
    const rollbackFileName = `rollback_tenant_${tenantId}_job_${jobId}.json.gz`;
    const rollbackPath = path.join(BACKUPS_DIR, rollbackFileName);

    const rollbackTablesData: Record<string, any[]> = {};
    for (const table of orderedTables) {
      const entry = tableRegistry[table];
      try {
        let rows = [];
        if (entry.directScopeColumns.includes('tenant_id')) {
          rows = await db.query<any>(`SELECT * FROM ${table} WHERE tenant_id = ?`, [tenantId]);
        }
        rollbackTablesData[table] = rows;
      } catch {
        rollbackTablesData[table] = [];
      }
    }
    fs.writeFileSync(rollbackPath, zlib.gzipSync(Buffer.from(JSON.stringify(rollbackTablesData))));
    await writeValidationResult('RollbackSnapshot', 'Success', `Rollback snapshot saved securely at development-only path ${rollbackPath}`);

    // 4. Execute data replacement inside transaction following restore dependency order (no deletion performed)
    await db.runInTransaction(async (tx) => {
      // Re-insert rows following restore order
      for (const table of orderedTables) {
        if (table === 'audit_events') continue; // Exclude audit_events from restore package data mapping

        const rows = tablesData[table];
        if (!rows || rows.length === 0) continue;

        const entry = tableRegistry[table];

        for (const row of rows) {
          if (entry.directScopeColumns.includes('tenant_id')) {
            row.tenant_id = tenantId;
          }
          const keys = Object.keys(row);
          const values = Object.values(row);
          const placeholders = keys.map(() => '?').join(', ');
          const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders});`;
          await tx.execute(sql, values);
        }
      }

      // Restore document attachment files in storage bucket
      for (const [fPath, base64Content] of Object.entries(filesData || {})) {
        const fileBuf = Buffer.from(base64Content as string, 'base64');
        await storage.writeObject(fPath, fileBuf, 'application/octet-stream');
      }

      // Re-verify serial sequences in database
      await tx.execute(`
        DO $$
        DECLARE
            r RECORD;
        BEGIN
            FOR r IN (
                SELECT table_name, column_name
                FROM information_schema.columns
                WHERE table_schema = 'public' AND column_default LIKE 'nextval%'
            ) LOOP
                IF pg_get_serial_sequence(r.table_name, r.column_name) IS NOT NULL THEN
                    EXECUTE 'SELECT setval(pg_get_serial_sequence(''' || r.table_name || ''', ''' || r.column_name || '''), COALESCE(MAX(' || r.column_name || '), 1)) FROM ' || r.table_name;
                END IF;
            END LOOP;
        END $$;
      `);
    });

    // Mark restore job completed
    await db.execute(
      `UPDATE restore_jobs SET status = 'Completed', completed_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [jobId]
    );

    await writeValidationResult('RestoreCompletion', 'Success', 'Staged single-tenant restore completed safely.');
  } catch (err: any) {
    console.error('Error during tenant restore job:', err);
    await db.execute(
      `UPDATE restore_jobs SET status = 'Failed', error_message = ? WHERE id = ?`,
      [err.message || 'Unknown error', jobId]
    );
    throw err;
  }
}
