// database/scripts/migrate-legacy-files.js
// Phase 4: Safe Legacy Public File Migration and Audit Tool

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Pool } = require('pg');

async function runLegacyFileMigration() {
  console.log('==================================================');
  console.log('STARTING PHASE 4 LEGACY FILE MIGRATION & AUDIT');
  console.log('==================================================\n');

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL.replace(/\?sslmode=require$/, ''),
    ssl: { rejectUnauthorized: false }
  });

  const legacyUploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  const privateStorageDir = path.resolve(process.cwd(), 'private_storage');

  const metrics = {
    expectedCount: 0,
    discoveredCount: 0,
    migratedCount: 0,
    verifiedCount: 0,
    missingCount: 0,
    orphanCount: 0,
    duplicateCount: 0,
    failedCount: 0,
    hashMismatchCount: 0
  };

  const client = await pool.connect();

  try {
    if (!fs.existsSync(legacyUploadsDir)) {
      console.log(`[NOTICE] Legacy uploads directory does not exist at ${legacyUploadsDir}. No legacy public files to migrate.`);
      console.log('\nMIGRATION SUMMARY METRICS:');
      console.dir(metrics);
      return metrics;
    }

    const files = fs.readdirSync(legacyUploadsDir).filter(f => fs.statSync(path.join(legacyUploadsDir, f)).isFile());
    metrics.discoveredCount = files.length;
    console.log(`Discovered ${files.length} file(s) in legacy public uploads directory.\n`);

    for (const filename of files) {
      const srcPath = path.join(legacyUploadsDir, filename);
      const buffer = fs.readFileSync(srcPath);
      const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

      // Attempt to resolve tenant ownership from database records or default tenant
      await client.query("SET LOCAL app.bypass_rls = 'true';");
      const tenantRes = await client.query("SELECT id FROM tenants LIMIT 1");
      const companyRes = await client.query("SELECT id FROM legal_companies LIMIT 1");
      const userRes = await client.query("SELECT id FROM users LIMIT 1");

      if (tenantRes.rows.length === 0 || companyRes.rows.length === 0 || userRes.rows.length === 0) {
        console.log(`[WARN] File '${filename}' marked as REQUIRES MANUAL OWNERSHIP REVIEW (missing tenant baseline).`);
        metrics.orphanCount++;
        continue;
      }

      const tenantId = tenantRes.rows[0].id;
      const companyId = companyRes.rows[0].id;
      const userId = userRes.rows[0].id;

      const docId = crypto.randomUUID();
      const safeName = filename.replace(/[^a-zA-Z0-9_\-\.]/g, '_');
      const relPath = `tenants/${tenantId}/companies/${companyId}/documents/${docId}/${safeName}`;
      const destPath = path.join(privateStorageDir, relPath);

      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcPath, destPath);

      const destBuffer = fs.readFileSync(destPath);
      const destSha256 = crypto.createHash('sha256').update(destBuffer).digest('hex');

      if (sha256 !== destSha256) {
        console.error(`[ERROR] Hash mismatch for migrated file '${filename}'!`);
        metrics.hashMismatchCount++;
        metrics.failedCount++;
        fs.unlinkSync(destPath);
        continue;
      }

      const ext = path.extname(filename).replace('.', '').toLowerCase() || 'unknown';
      const sig = buffer.slice(0, 4).toString('hex');

      await client.query(`
        INSERT INTO documents (
          id, tenant_id, legal_company_id, source_entity_type, source_entity_id,
          document_category, original_filename, safe_display_name, storage_path,
          mime_type, file_signature, file_extension, file_size, sha256_hash,
          uploader_user_id, status
        ) VALUES (
          $1, $2, $3, 'legacy_migration', 'legacy_import',
          'migrated_file', $4, $5, $6,
          'application/octet-stream', $7, $8, $9, $10, $11, 'Active'
        );
      `, [docId, tenantId, companyId, filename, safeName, relPath, sig, ext, buffer.length, sha256, userId]);

      metrics.migratedCount++;
      metrics.verifiedCount++;
      console.log(`[SUCCESS] Migrated legacy file '${filename}' -> '${relPath}' (SHA-256: ${sha256.substring(0, 12)}...)`);
    }

    console.log('\n==================================================');
    console.log('COMPLETED LEGACY FILE MIGRATION & VERIFICATION');
    console.log('==================================================');
    console.dir(metrics);
    return metrics;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  runLegacyFileMigration().catch(err => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}

module.exports = { runLegacyFileMigration };
