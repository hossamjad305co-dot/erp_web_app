import { dbService } from './index';

const REQUIRED_TABLES = [
  'companies',
  'roles',
  'users',
  'permissions',
  'currencies',
  'accounts',
  'products',
  'customers',
  'suppliers',
  'sales_invoices',
  'sales_invoice_items',
  'purchase_invoices',
  'purchase_invoice_items',
  'inventory_movements',
  'cashbox_transactions',
  'expenses',
  'journal_entries',
  'journal_entry_lines',
  'settings',
  'attachments',
  'user_dashboard_settings',
  'sales_returns',
  'sales_return_items',
  'purchase_returns',
  'purchase_return_items',
  'audit_logs',
  'print_logs',
  'waste_transactions',
  'draft_invoices',
  'draft_invoice_items',
  'expense_categories',
  'recurring_expenses',
  'employees',
  'employee_advances',
  'payroll_runs',
  'payroll_items',
  'fixed_assets',
  'asset_depreciation_schedule',
  'asset_transactions',
  'deleted_records',
  'backups',
  'notifications',
  'employee_attendance',
  'salary_payments',
  'bom_formulas',
  'bom_items',
  'manufacturing_operations',
  'restaurant_orders',
  'restaurant_order_items',
  'audit_trail_logs',
  'report_favorites',
  'report_saved_filters',
  'report_saved_layouts',
  'report_templates',
  'report_schedules',
  'report_custom_definitions',
  'report_pivot_definitions',
  'report_background_jobs',
  'report_materialized_cache',
  'report_audit_logs',
];

/**
 * Runtime startup must not create or mutate the financial schema.
 * Schema changes are owned by database/migrations and applied explicitly.
 */
export async function initializeDatabase() {
  await dbService.initialize();

  const rows = await dbService.query<{ table_name: string }>(
    `
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
        AND table_name = ANY(?::text[])
    `,
    [REQUIRED_TABLES]
  );

  const existing = new Set(rows.map((row) => row.table_name));
  const missing = REQUIRED_TABLES.filter((table) => !existing.has(table));

  if (missing.length > 0) {
    throw new Error(
      `Database schema is incomplete. Missing tables: ${missing.join(', ')}. ` +
        'Run npm run db:migrate against the target PostgreSQL database before starting the app.'
    );
  }
}
