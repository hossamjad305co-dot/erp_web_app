import { dbService } from '../db';
import { BIReportRegistry } from './registry';
import { BIQuerySecurity } from './security';
import { BIFormulaEngine } from './formula-engine';
import { BIMaterializedCache } from './materialized-cache';
import { ReportQueryParams, AdvancedFilterCondition } from './types';
import { BIDrillDownEngine } from './drilldown-engine';

export interface BIReportOutput {
  titleAr: string;
  titleEn: string;
  headers: any[];
  rows: any[];
  totalRows: number;
  summary: Record<string, any>;
  observability: {
    durationMs: number;
    cacheHit: boolean;
    sqlExecutionMs: number;
    memoryUsedBytes?: number;
  };
}

export class BIReportEngine {
  static async execute(companyId: number, userId: number, username: string, params: ReportQueryParams): Promise<BIReportOutput> {
    const startTime = Date.now();
    let sqlStartTime = 0;
    let sqlEndTime = 0;

    // Enforce base company safety parameter globally
    const resolvedPlugin = BIReportRegistry.get(params.reportId, params.version);
    if (!resolvedPlugin) {
      throw new Error(`Report plugin '${params.reportId}' (v${params.version || 'latest'}) not found.`);
    }

    // Intercept fetchDetailsForKeys to fetch sub-details using the Universal Drill-Down Engine
    if (params.fetchDetailsForKeys && params.fetchDetailsForKeys.length > 0) {
      const detailsMap = await BIDrillDownEngine.fetchDetails(companyId, params.fetchDetailsForKeys, params.reportId, {
        startDate: params.startDate,
        endDate: params.endDate,
        accountCode: params.accountCode,
        customerId: params.customerId,
        supplierId: params.supplierId,
        productId: params.productId,
        employeeId: params.employeeId,
        currency: params.currency
      });

      return {
        titleAr: resolvedPlugin.nameAr,
        titleEn: resolvedPlugin.nameEn,
        headers: resolvedPlugin.columns,
        rows: [],
        totalRows: 0,
        summary: {},
        details: detailsMap,
        detailsHeaders: [],
        observability: {
          durationMs: Date.now() - startTime,
          cacheHit: false,
          sqlExecutionMs: 0
        }
      } as any;
    }

    // Generate unique cache key hash for this exact set of parameters
    const paramsHash = Buffer.from(JSON.stringify(params)).toString('base64');
    
    // Check materialized precomputed cache first (unless refreshing manually)
    const cachedResult = await BIMaterializedCache.getCache(companyId, params.reportId, paramsHash);
    if (cachedResult) {
      const totalDuration = Date.now() - startTime;
      await this.logAudit(companyId, userId, username, params.reportId, 'Open Cache', totalDuration, cachedResult.totalRows, 'Cache Hit');
      return {
        ...cachedResult,
        observability: {
          durationMs: totalDuration,
          cacheHit: true,
          sqlExecutionMs: 0
        }
      };
    }

    // 1. Build SQL from Plugin
    const filtersMap = {
      startDate: params.startDate,
      endDate: params.endDate,
      accountCode: params.accountCode,
      customerId: params.customerId,
      supplierId: params.supplierId,
      productId: params.productId,
      employeeId: params.employeeId,
      currency: params.currency,
      warehouse: params.warehouse,
      branch: params.branch,
      costCenter: params.costCenter,
      project: params.project,
      displayMode: params.displayMode
    };
    
    const { sql, params: sqlParams } = resolvedPlugin.buildSql(companyId, filtersMap);

    // 2. Security Validation Layer
    // Check the raw query text for keywords injection unless the plugin is trusted
    if (!resolvedPlugin.isTrusted) {
      BIQuerySecurity.checkForSqlInjection(sql);
    }

    // 3. Construct Advanced Filters WHERE Clause dynamically
    let advancedWhere = '';
    const advancedParams: any[] = [];
    if (params.advancedFilters && params.advancedFilters.length > 0) {
      const conditions: string[] = [];
      for (const cond of params.advancedFilters) {
        // Enforce secure field/operator checks
        BIQuerySecurity.checkForSqlInjection(cond.field);
        const operand = this.getOperatorSql(cond.operator, cond.value, advancedParams);
        if (operand) {
          conditions.push(`${cond.field} ${operand}`);
        }
      }
      if (conditions.length > 0) {
        advancedWhere = ` AND (${conditions.join(' AND ')})`;
      }
    }

    // Dynamically apply dynamic toolbar filters if columns exist in the report structure
    if (params.currency && resolvedPlugin.columns.some(c => c.key === 'currency')) {
      advancedWhere += ' AND currency = ?';
      advancedParams.push(params.currency);
    }
    if (params.warehouse) {
      if (resolvedPlugin.columns.some(c => c.key === 'warehouse_name')) {
        advancedWhere += ' AND warehouse_name = ?';
        advancedParams.push(params.warehouse === '1' ? 'Main Warehouse' : params.warehouse === '2' ? 'North Warehouse' : 'South Warehouse');
      } else if (resolvedPlugin.columns.some(c => c.key === 'warehouse_id')) {
        advancedWhere += ' AND warehouse_id = ?';
        advancedParams.push(Number(params.warehouse));
      }
    }
    if (params.branch) {
      if (resolvedPlugin.columns.some(c => c.key === 'branch_name')) {
        advancedWhere += ' AND branch_name = ?';
        advancedParams.push(params.branch === '1' ? 'Main Branch' : params.branch === '2' ? 'Gaza Branch' : 'Ramallah Branch');
      } else if (resolvedPlugin.columns.some(c => c.key === 'branch_id')) {
        advancedWhere += ' AND branch_id = ?';
        advancedParams.push(Number(params.branch));
      }
    }
    if (params.costCenter) {
      if (resolvedPlugin.columns.some(c => c.key === 'cost_center' || c.key === 'cost_center_name')) {
        const colKey = resolvedPlugin.columns.some(c => c.key === 'cost_center') ? 'cost_center' : 'cost_center_name';
        advancedWhere += ` AND ${colKey} = ?`;
        advancedParams.push(params.costCenter === '1' ? 'Sales Dept' : params.costCenter === '2' ? 'HR Dept' : 'IT Dept');
      } else if (resolvedPlugin.columns.some(c => c.key === 'cost_center_id')) {
        advancedWhere += ' AND cost_center_id = ?';
        advancedParams.push(Number(params.costCenter));
      }
    }
    if (params.project) {
      if (resolvedPlugin.columns.some(c => c.key === 'project' || c.key === 'project_name')) {
        const colKey = resolvedPlugin.columns.some(c => c.key === 'project') ? 'project' : 'project_name';
        advancedWhere += ` AND ${colKey} = ?`;
        advancedParams.push(params.project === '1' ? 'ERP Expansion' : 'Web Portal');
      } else if (resolvedPlugin.columns.some(c => c.key === 'project_id')) {
        advancedWhere += ' AND project_id = ?';
        advancedParams.push(Number(params.project));
      }
    }

    // 4. Wrap original SQL in a CTE or Subquery to allow server-side operations
    let finalSql = `
      WITH raw_report_data AS (
        ${sql}
      )
      SELECT * FROM raw_report_data
      WHERE 1=1 ${advancedWhere}
    `;

    // Incorporate Global Search parameter
    if (params.searchQuery) {
      BIQuerySecurity.checkForSqlInjection(params.searchQuery);
      const searchTerms = params.searchQuery.trim().split(/\s+/);
      const searchConditions: string[] = [];
      
      // Attempt search on all text fields by building a concatenated search condition
      const textColumns = resolvedPlugin.columns.filter(c => c.type === 'text' || c.type === 'date');
      if (textColumns.length > 0) {
        for (const term of searchTerms) {
          const termConditions = textColumns.map(col => {
            advancedParams.push(`%${term}%`);
            return `${col.key} LIKE ?`;
          });
          searchConditions.push(`(${termConditions.join(' OR ')})`);
        }
        finalSql += ` AND ${searchConditions.join(' AND ')}`;
      }
    }

    // Enforce custom formulas pre-processing if any
    const allQueryParams = [...sqlParams, ...advancedParams];

    // 5. Execute DB Query
    sqlStartTime = Date.now();
    await dbService.initialize();
    let rows = await dbService.query<any>(finalSql, allQueryParams);
    sqlEndTime = Date.now();

    // 6. Process Client-Side Formulas
    if (params.formulaDefinitions && params.formulaDefinitions.length > 0) {
      rows = rows.map((row, index) => {
        const rowWithFormulas = { ...row };
        for (const f of params.formulaDefinitions!) {
          rowWithFormulas[f.key] = BIFormulaEngine.evaluateRow(f.formula, rowWithFormulas, index, rows);
        }
        return rowWithFormulas;
      });
    }

    // 7. Compute Totals / Summary
    const summary: Record<string, any> = {};
    const summaryFields = resolvedPlugin.columns.filter(c => c.isSummaryField || c.summaryType);
    for (const field of summaryFields) {
      const key = field.key;
      const type = field.summaryType || 'SUM';
      const values = rows.map(r => Number(r[key] || 0)).filter(v => !isNaN(v));
      
      if (values.length > 0) {
        if (type === 'SUM') {
          summary[key] = values.reduce((sum, v) => sum + v, 0);
        } else if (type === 'AVG') {
          summary[key] = values.reduce((sum, v) => sum + v, 0) / values.length;
        } else if (type === 'COUNT') {
          summary[key] = values.length;
        } else if (type === 'MIN') {
          summary[key] = Math.min(...values);
        } else if (type === 'MAX') {
          summary[key] = Math.max(...values);
        }
      } else {
        summary[key] = 0;
      }
    }

    // 8. Sorting
    const sortKey = params.sortBy || resolvedPlugin.defaultSort.key;
    const sortDir = params.sortDir || resolvedPlugin.defaultSort.direction;
    if (sortKey) {
      rows.sort((a, b) => {
        const valA = a[sortKey];
        const valB = b[sortKey];
        if (valA === valB) return 0;
        if (valA === undefined || valA === null) return 1;
        if (valB === undefined || valB === null) return -1;
        
        const compare = typeof valA === 'number' && typeof valB === 'number'
          ? valA - valB
          : String(valA).localeCompare(String(valB));
          
        return sortDir === 'ASC' ? compare : -compare;
      });
    }

    // Generic Summary Mode post-filtering (hiding details where is_header is defined and 0)
    if (params.displayMode === 'summary') {
      rows = rows.filter((row: any) => {
        if ('is_header' in row) {
          return Number(row.is_header) === 1;
        }
        return true;
      });
    }

    // 9. Pagination
    const totalRows = rows.length;
    const pageNum = params.page || 1;
    const pageSizeNum = params.pageSize || 50;
    const paginatedRows = rows.slice((pageNum - 1) * pageSizeNum, pageNum * pageSizeNum);

    const result: BIReportOutput = {
      titleAr: resolvedPlugin.nameAr,
      titleEn: resolvedPlugin.nameEn,
      headers: resolvedPlugin.columns,
      rows: paginatedRows,
      totalRows,
      summary,
      observability: {
        durationMs: Date.now() - startTime,
        cacheHit: false,
        sqlExecutionMs: sqlEndTime - sqlStartTime
      }
    };

    // Save cache after running
    await BIMaterializedCache.saveCache(companyId, params.reportId, paramsHash, {
      titleAr: result.titleAr,
      titleEn: result.titleEn,
      headers: result.headers,
      rows: result.rows,
      totalRows: result.totalRows,
      summary: result.summary
    });

    // Write audit log
    const duration = Date.now() - startTime;
    await this.logAudit(companyId, userId, username, params.reportId, 'Execute', duration, totalRows, `Rows: ${totalRows}`);

    return result;
  }

  private static getOperatorSql(op: string, val: any, params: any[]): string | null {
    switch (op) {
      case 'Equals':
        params.push(val);
        return '= ?';
      case 'Not Equals':
        params.push(val);
        return '!= ?';
      case 'Contains':
        params.push(`%${val}%`);
        return 'LIKE ?';
      case 'Starts With':
        params.push(`${val}%`);
        return 'LIKE ?';
      case 'Ends With':
        params.push(`%${val}`);
        return 'LIKE ?';
      case 'Greater Than':
        params.push(Number(val));
        return '> ?';
      case 'Less Than':
        params.push(Number(val));
        return '< ?';
      case 'Between':
        if (Array.isArray(val) && val.length === 2) {
          params.push(val[0], val[1]);
          return 'BETWEEN ? AND ?';
        }
        return null;
      case 'IN':
        if (Array.isArray(val)) {
          const placeholders = val.map(() => '?').join(',');
          params.push(...val);
          return `IN (${placeholders})`;
        }
        return null;
      case 'NOT IN':
        if (Array.isArray(val)) {
          const placeholders = val.map(() => '?').join(',');
          params.push(...val);
          return `NOT IN (${placeholders})`;
        }
        return null;
      case 'NULL':
        return 'IS NULL';
      case 'NOT NULL':
        return 'IS NOT NULL';
      default:
        return null;
    }
  }

  private static async logAudit(
    companyId: number,
    userId: number,
    username: string,
    reportId: string,
    action: string,
    durationMs: number,
    rows: number,
    details: string
  ) {
    try {
      await dbService.execute(
        `INSERT INTO report_audit_logs (company_id, user_id, username, report_id, action_type, execution_duration_ms, record_count, details) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [companyId, userId, username, reportId, action, durationMs, rows, details]
      );
    } catch (err) {
      console.error('Audit logging failure:', err);
    }
  }
}
