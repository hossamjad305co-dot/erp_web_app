// src/services/accounting-dimensions-service.ts
import { PoolClient } from 'pg';

export class AccountingDimensionsService {
  /**
   * Creates a cost center.
   */
  static async createCostCenter(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    code: string,
    nameAr: string,
    nameEn?: string,
    parentId?: number
  ) {
    const dup = await client.query(
      `SELECT id FROM cost_centers WHERE tenant_id = $1 AND legal_company_id = $2 AND code = $3`,
      [tenantId, legalCompanyId, code]
    );
    if (dup.rows.length > 0) {
      throw new Error(`DIMENSION_CODE_DUPLICATE: Cost center code '${code}' already exists.`);
    }

    if (parentId) {
      const parentRes = await client.query(
        `SELECT id FROM cost_centers WHERE tenant_id = $1 AND legal_company_id = $2 AND id = $3`,
        [tenantId, legalCompanyId, parentId]
      );
      if (parentRes.rows.length === 0) {
        throw new Error(`DIMENSION_PARENT_NOT_FOUND: Parent cost center '${parentId}' does not exist.`);
      }
    }

    const res = await client.query(
      `INSERT INTO cost_centers (tenant_id, legal_company_id, code, name_ar, name_en, parent_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, tenant_id, legal_company_id, code, name_ar, name_en, parent_id, is_active`,
      [tenantId, legalCompanyId, code, nameAr, nameEn || nameAr, parentId || null]
    );

    return res.rows[0];
  }

  /**
   * Creates a tag group.
   */
  static async createTagGroup(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    code: string,
    nameAr: string,
    nameEn?: string
  ) {
    const dup = await client.query(
      `SELECT id FROM tag_groups WHERE tenant_id = $1 AND legal_company_id = $2 AND code = $3`,
      [tenantId, legalCompanyId, code]
    );
    if (dup.rows.length > 0) {
      throw new Error(`DIMENSION_CODE_DUPLICATE: Tag group code '${code}' already exists.`);
    }

    const res = await client.query(
      `INSERT INTO tag_groups (tenant_id, legal_company_id, code, name_ar, name_en)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, tenant_id, legal_company_id, code, name_ar, name_en, is_active`,
      [tenantId, legalCompanyId, code, nameAr, nameEn || nameAr]
    );

    return res.rows[0];
  }

  /**
   * Creates a tag within a tag group.
   */
  static async createTag(
    client: PoolClient,
    tenantId: string,
    tagGroupId: number,
    code: string,
    nameAr: string,
    nameEn?: string
  ) {
    const groupCheck = await client.query(
      `SELECT id FROM tag_groups WHERE tenant_id = $1 AND id = $2`,
      [tenantId, tagGroupId]
    );
    if (groupCheck.rows.length === 0) {
      throw new Error(`DIMENSION_GROUP_NOT_FOUND: Tag group '${tagGroupId}' not found.`);
    }

    const dup = await client.query(
      `SELECT id FROM tags WHERE tenant_id = $1 AND tag_group_id = $2 AND code = $3`,
      [tenantId, tagGroupId, code]
    );
    if (dup.rows.length > 0) {
      throw new Error(`DIMENSION_CODE_DUPLICATE: Tag code '${code}' already exists in this group.`);
    }

    const res = await client.query(
      `INSERT INTO tags (tenant_id, tag_group_id, code, name_ar, name_en)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, tenant_id, tag_group_id, code, name_ar, name_en, is_active`,
      [tenantId, tagGroupId, code, nameAr, nameEn || nameAr]
    );

    return res.rows[0];
  }

  /**
   * Creates a generic analytical dimension.
   */
  static async createDimension(
    client: PoolClient,
    tenantId: string,
    legalCompanyId: number,
    dimensionType: 'Branch' | 'Department' | 'CostCenter' | 'ProjectRef' | 'TagGroup' | 'Custom',
    code: string,
    nameAr: string,
    nameEn?: string
  ) {
    const dup = await client.query(
      `SELECT id FROM accounting_dimensions WHERE tenant_id = $1 AND (legal_company_id = $2 OR legal_company_id IS NULL) AND dimension_type = $3 AND code = $4`,
      [tenantId, legalCompanyId, dimensionType, code]
    );
    if (dup.rows.length > 0) {
      throw new Error(`DIMENSION_CODE_DUPLICATE: Dimension '${dimensionType}:${code}' already exists.`);
    }

    const res = await client.query(
      `INSERT INTO accounting_dimensions (tenant_id, legal_company_id, dimension_type, code, name_ar, name_en)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, tenant_id, legal_company_id, dimension_type, code, name_ar, name_en, is_active`,
      [tenantId, legalCompanyId, dimensionType, code, nameAr, nameEn || nameAr]
    );

    return res.rows[0];
  }
}
