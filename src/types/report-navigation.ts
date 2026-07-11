export interface ReportNavigationRequest {
  requestId: string;
  createdAt: string;
  reportId: string;
  startDate?: string;
  endDate?: string;
  branchId?: string;
  currencyCode?: string;
  filters?: Record<string, string>;
  source?: string;
}
