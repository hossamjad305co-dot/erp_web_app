// src/types/tenant.ts
// Scoping type declarations for multi-tenant context and permissions.

export interface ActiveContext {
  userId: number;
  tenantId: string;
  companyId: number;
  branchId: number;
  fiscalYearId: number;
  accountingClientId?: number;
  departmentId?: number;
  warehouseId?: number;
  isSupportImpersonating?: boolean;
  ticketReference?: string;
  permissions: Record<string, {
    view: boolean;
    add: boolean;
    edit: boolean;
    delete: boolean;
  }>;
}
