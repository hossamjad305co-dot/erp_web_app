export interface ReportColumn {
  key: string;
  labelAr: string;
  labelEn: string;
  type: 'text' | 'number' | 'date' | 'currency' | 'percent';
  sortable?: boolean;
  groupable?: boolean;
  isSummaryField?: boolean;
  summaryType?: 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX';
}

export interface ReportFilterConfig {
  key: string;
  labelAr: string;
  labelEn: string;
  type: 'text' | 'number' | 'date' | 'select' | 'boolean';
  options?: { value: string | number; labelAr: string; labelEn: string }[];
}

export interface ReportPlugin {
  id: string;
  version: string;
  category: 'ACCOUNTING' | 'WAREHOUSE' | 'CUSTOMERS' | 'SUPPLIERS' | 'EMPLOYEES' | 'SALES' | 'PURCHASES' | 'BANKS' | 'FINANCE' | 'TAX' | 'CUSTOM';
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  icon: string;
  requiredPermissions: string[];
  supportedFilters: string[]; // e.g. ['startDate', 'endDate', 'accountCode', 'customerId', 'supplierId', 'productId', 'employeeId']
  columns: ReportColumn[];
  defaultSort: { key: string; direction: 'ASC' | 'DESC' };
  defaultGrouping?: string[];
  isTrusted?: boolean;
  
  // Dynamic SQL / Query Builder
  buildSql(companyId: number, filters: Record<string, any>): { sql: string; params: any[] };
  
  // Drill-down target configuration
  getDrillDownTarget?(row: any, clickedColumn: string): { reportId: string; version: string; filterParams: Record<string, any> } | null;
  
  // KPI computation definition
  getKpis?(companyId: number): Promise<any[]>;

  // Generic detailed rows support
  detailsColumns?: ReportColumn[];
  buildDetailsSql?(companyId: number, parentKeys: any[], filters: Record<string, any>): { sql: string; params: any[] };
}

export interface AdvancedFilterCondition {
  field: string;
  operator: 'AND' | 'OR' | 'Equals' | 'Not Equals' | 'Contains' | 'Starts With' | 'Ends With' | 'Greater Than' | 'Less Than' | 'Between' | 'IN' | 'NOT IN' | 'NULL' | 'NOT NULL';
  value: any;
}

export interface ReportQueryParams {
  reportId: string;
  version: string;
  startDate?: string;
  endDate?: string;
  branchId?: number;
  warehouseId?: number;
  warehouse?: string;
  branch?: string;
  customerId?: number;
  supplierId?: number;
  productId?: number;
  employeeId?: number;
  accountCode?: string;
  currency?: string;
  project?: string;
  costCenter?: string;
  searchQuery?: string;
  
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortDir?: 'ASC' | 'DESC';
  groupBy?: string[];
  
  advancedFilters?: AdvancedFilterCondition[];
  formulaDefinitions?: { key: string; formula: string }[];

  displayMode?: 'summary' | 'normal' | 'detailed' | 'detailed_simple' | 'detailed_full';
  fetchDetailsForKeys?: any[];
}

