// src/services/document-numbering-service.ts
import { PoolClient } from 'pg';

export class DocumentNumberingService {
  /**
   * Configures a document numbering sequence scope.
   */
  static async configureSequence(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    documentType: string,
    prefix: string = '',
    suffix: string = '',
    padding: number = 6,
    branchId?: number,
    fiscalYearId?: number
  ) {
    const existing = await client.query(
      `SELECT id FROM numbering_sequences
       WHERE tenant_id = $1 AND legal_company_id = $2 AND document_type = $3
         AND (branch_id = $4 OR (branch_id IS NULL AND $4 IS NULL))
         AND (fiscal_year_id = $5 OR (fiscal_year_id IS NULL AND $5 IS NULL))`,
      [tenantId, legalCompanyId, documentType, branchId || null, fiscalYearId || null]
    );

    if (existing.rows.length > 0) {
      const res = await client.query(
        `UPDATE numbering_sequences
         SET prefix = $1, suffix = $2, padding = $3, updated_at = CURRENT_TIMESTAMP
         WHERE id = $4
         RETURNING id, document_type, prefix, suffix, current_number, padding`,
        [prefix, suffix, padding, existing.rows[0].id]
      );
      return res.rows[0];
    } else {
      const res = await client.query(
        `INSERT INTO numbering_sequences (
          tenant_id, legal_company_id, document_type, branch_id, fiscal_year_id, prefix, suffix, current_number, padding
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8)
        RETURNING id, document_type, prefix, suffix, current_number, padding`,
        [tenantId, legalCompanyId, documentType, branchId || null, fiscalYearId || null, prefix, suffix, padding]
      );
      return res.rows[0];
    }
  }

  /**
   * Generates next document number atomically with row-level locking.
   */
  static async getNextNumber(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    documentType: string,
    branchId?: number,
    fiscalYearId?: number
  ): Promise<string> {
    // Row lock on sequence configuration
    let seqRes = await client.query(
      `SELECT id, prefix, suffix, current_number, padding FROM numbering_sequences
       WHERE tenant_id = $1 AND legal_company_id = $2 AND document_type = $3
         AND (branch_id = $4 OR (branch_id IS NULL AND $4 IS NULL))
         AND (fiscal_year_id = $5 OR (fiscal_year_id IS NULL AND $5 IS NULL))
       FOR UPDATE`,
      [tenantId, legalCompanyId, documentType, branchId || null, fiscalYearId || null]
    );

    if (seqRes.rows.length === 0) {
      // Auto-create default sequence
      const defaultPrefix = `${documentType}-`;
      const created = await this.configureSequence(
        client, tenantId, legalCompanyId, documentType, defaultPrefix, '', 6, branchId, fiscalYearId
      );
      seqRes = await client.query(
        `SELECT id, prefix, suffix, current_number, padding FROM numbering_sequences WHERE id = $1 FOR UPDATE`,
        [created.id]
      );
    }

    const seq = seqRes.rows[0];
    const nextVal = seq.current_number + 1;

    await client.query(
      `UPDATE numbering_sequences SET current_number = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [nextVal, seq.id]
    );

    const paddedNum = String(nextVal).padStart(seq.padding || 6, '0');
    return `${seq.prefix || ''}${paddedNum}${seq.suffix || ''}`;
  }
}
