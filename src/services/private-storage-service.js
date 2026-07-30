// src/services/private-storage-service.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAGIC_BYTES = {
  pdf: '25504446',       // %PDF
  png: '89504e47',       // PNG
  jpg: 'ffd8ff',          // JPEG
  jpeg: 'ffd8ff',         // JPEG
  gif: '47494638',       // GIF
  zip: '504b0304',       // ZIP
};

class PrivateStorageService {
  constructor(baseDir, secret) {
    this.baseStorageDir = baseDir || path.resolve(process.cwd(), 'private_storage');
    this.secretKey = secret || process.env.JWT_SECRET || 'SECRET_STORAGE_KEY_305';
    if (!fs.existsSync(this.baseStorageDir)) {
      fs.mkdirSync(this.baseStorageDir, { recursive: true });
    }
  }

  detectMagicBytes(buffer) {
    const hex = buffer.slice(0, 4).toString('hex').toLowerCase();
    for (const [ext, signature] of Object.entries(MAGIC_BYTES)) {
      if (hex.startsWith(signature)) {
        return ext;
      }
    }
    return 'unknown';
  }

  sanitizeFilename(filename) {
    const parsed = path.parse(filename);
    const safeName = parsed.name.replace(/[^a-zA-Z0-9_\-\.]/g, '_').substring(0, 100);
    const safeExt = parsed.ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    return `${safeName}.${safeExt}`;
  }

  validateFile(filename, mimeType, buffer, maxSizeBytes = 25 * 1024 * 1024) {
    if (!buffer || buffer.length === 0) {
      throw new Error('STORAGE_VALIDATION_ERROR: Empty file buffer.');
    }
    if (buffer.length > maxSizeBytes) {
      throw new Error(`STORAGE_VALIDATION_ERROR: File size exceeds maximum limit of ${maxSizeBytes} bytes.`);
    }

    const ext = path.extname(filename).replace('.', '').toLowerCase();
    if (!ext || ['exe', 'bat', 'cmd', 'sh', 'php', 'js', 'vbs', 'dll'].includes(ext)) {
      throw new Error(`STORAGE_VALIDATION_ERROR: Forbidden file extension .${ext}`);
    }

    // Path traversal check
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      throw new Error('STORAGE_VALIDATION_ERROR: Malicious path traversal characters detected in filename.');
    }

    // Binary Signature Check for known types
    const detected = this.detectMagicBytes(buffer);
    if (['pdf', 'png', 'jpg', 'jpeg', 'gif'].includes(ext) && detected !== 'unknown') {
      if (ext === 'jpg' && detected === 'jpeg') {
        // match
      } else if (detected !== ext) {
        throw new Error(`STORAGE_VALIDATION_ERROR: File binary signature mismatch. Extension claims .${ext} but signature indicates .${detected}`);
      }
    }
  }

  buildStoragePath(tenantId, companyId, documentId, filename) {
    const safeFilename = this.sanitizeFilename(filename);
    return path.join('tenants', tenantId, 'companies', String(companyId), 'documents', documentId, safeFilename).replace(/\\/g, '/');
  }

  async uploadDocument(pool, input) {
    this.validateFile(input.originalFilename, input.mimeType, input.fileBuffer);

    const docId = crypto.randomUUID();
    const safeDisplayName = this.sanitizeFilename(input.originalFilename);
    const ext = path.extname(safeDisplayName).replace('.', '').toLowerCase();
    const relStoragePath = this.buildStoragePath(input.tenantId, input.legalCompanyId, docId, safeDisplayName);
    const fullPhysicalPath = path.join(this.baseStorageDir, relStoragePath);

    fs.mkdirSync(path.dirname(fullPhysicalPath), { recursive: true });
    fs.writeFileSync(fullPhysicalPath, input.fileBuffer);

    const sha256 = crypto.createHash('sha256').update(input.fileBuffer).digest('hex');
    const signature = input.fileBuffer.slice(0, 4).toString('hex');

    const client = await pool.connect();
    try {
      await client.query('BEGIN;');
      await client.query("SET LOCAL app.bypass_rls = 'true';");

      const lcCheck = await client.query('SELECT tenant_id FROM legal_companies WHERE id = $1', [input.legalCompanyId]);
      if (lcCheck.rows.length === 0 || lcCheck.rows[0].tenant_id !== input.tenantId) {
        throw new Error(`STORAGE_VALIDATION_ERROR: Legal company ${input.legalCompanyId} does not belong to tenant ${input.tenantId}`);
      }

      const insertRes = await client.query(`
        INSERT INTO documents (
          id, tenant_id, legal_company_id, client_id, branch_id,
          source_entity_type, source_entity_id, document_category,
          original_filename, safe_display_name, storage_path, mime_type,
          file_signature, file_extension, file_size, sha256_hash,
          uploader_user_id, retention_policy
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18
        ) RETURNING *;
      `, [
        docId, input.tenantId, input.legalCompanyId, input.clientId || null, input.branchId || null,
        input.sourceEntityType, input.sourceEntityId, input.documentCategory,
        input.originalFilename, safeDisplayName, relStoragePath, input.mimeType,
        signature, ext, input.fileBuffer.length, sha256,
        input.uploaderUserId, input.retentionPolicy || 'STANDARD'
      ]);

      await client.query(`
        INSERT INTO security_audit_events (
          tenant_id, legal_company_id, user_id, actor_type, actor_username, action, entity_type, entity_id, result, correlation_id, safe_metadata, occurred_at
        ) VALUES ($1, $2, $3, 'User', 'system_user', 'DocumentUpload', 'documents', $4, 'Success', gen_random_uuid(), $5, NOW());
      `, [
        input.tenantId, input.legalCompanyId, input.uploaderUserId, docId,
        JSON.stringify({ documentId: docId, storagePath: relStoragePath, sha256 })
      ]);

      await client.query('COMMIT;');
      return insertRes.rows[0];
    } catch (err) {
      await client.query('ROLLBACK;');
      if (fs.existsSync(fullPhysicalPath)) {
        fs.unlinkSync(fullPhysicalPath);
      }
      throw err;
    } finally {
      client.release();
    }
  }

  generateSignedUrl(documentId, tenantId, userId, expiresInSeconds = 900) {
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const payload = `${documentId}:${tenantId}:${userId}:${expiresAt}`;
    const hmac = crypto.createHmac('sha256', this.secretKey).update(payload).digest('hex');
    return `/api/documents/download?docId=${documentId}&tenantId=${tenantId}&userId=${userId}&expires=${expiresAt}&sig=${hmac}`;
  }

  verifySignedUrl(documentId, tenantId, userId, expiresAt, signature) {
    const now = Math.floor(Date.now() / 1000);
    if (now > expiresAt) {
      return false; // Expired
    }
    if (!signature || typeof signature !== 'string' || signature.length !== 64) {
      return false;
    }
    const payload = `${documentId}:${tenantId}:${userId}:${expiresAt}`;
    const expectedSig = crypto.createHmac('sha256', this.secretKey).update(payload).digest('hex');
    const bufA = Buffer.from(signature, 'hex');
    const bufB = Buffer.from(expectedSig, 'hex');
    if (bufA.length !== bufB.length) {
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  }

  getPhysicalPath(relPath) {
    const norm = path.normalize(relPath).replace(/^(\.\.[\/\\])+/, '');
    return path.join(this.baseStorageDir, norm);
  }
}

module.exports = { PrivateStorageService };
