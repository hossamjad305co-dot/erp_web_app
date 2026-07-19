// src/app/api/settings/maintenance/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/services/db';
import { backup, restore } from '../../../../../database/scripts/backup-restore';
import path from 'path';
import fs from 'fs';
import { handleApiRoute } from '@/services/route-helper';
import { MaintenanceSchema } from '@/services/validation';
import { withContext } from '@/services/api-guard';

const tablesList = [
  'companies', 'roles', 'users', 'permissions', 'currencies', 'accounts',
  'products', 'customers', 'suppliers', 'sales_invoices', 'sales_invoice_items',
  'purchase_invoices', 'purchase_invoice_items', 'inventory_movements',
  'cashbox_transactions', 'expenses', 'journal_entries', 'journal_entry_lines',
  'settings', 'attachments', 'user_dashboard_settings', 'sales_returns',
  'sales_return_items', 'purchase_returns', 'purchase_return_items', 'audit_logs',
  'print_logs', 'waste_transactions', 'draft_invoices', 'draft_invoice_items',
  'expense_categories', 'recurring_expenses', 'employees', 'employee_advances',
  'payroll_runs', 'payroll_items', 'fixed_assets', 'asset_depreciation_schedule',
  'asset_transactions', 'deleted_records', 'backups', 'notifications',
  'employee_attendance', 'salary_payments', 'bom_formulas', 'bom_items',
  'manufacturing_operations', 'restaurant_orders', 'restaurant_order_items',
  'audit_trail_logs', 'report_favorites', 'report_saved_filters',
  'report_saved_layouts', 'report_templates', 'report_schedules',
  'report_custom_definitions', 'report_pivot_definitions',
  'report_background_jobs', 'report_materialized_cache', 'report_audit_logs'
];

const POST_handler = handleApiRoute(
  {
    requireAuth: true,
    requireAdmin: true,
    schema: MaintenanceSchema,
  },
  async (req, { body, user }) => {
    const { action, backupFile } = body;
    const db = await getDb();

    if (action === 'get-stats') {
      // 1. Get database size
      const sizeRes = await db.query<any>("SELECT pg_size_pretty(pg_database_size(current_database())) as size;");
      const dbSize = sizeRes.length > 0 ? sizeRes[0].size : '0 bytes';

      // 2. Count tables
      const tableCount = tablesList.length;

      // 3. Count total records
      let recordCount = 0;
      const tableCounts: Record<string, number> = {};
      for (const table of tablesList) {
        try {
          const countRes = await db.query<any>(`SELECT COUNT(*) as cnt FROM ${table}`);
          const cnt = parseInt(countRes[0]?.cnt || '0', 10);
          tableCounts[table] = cnt;
          recordCount += cnt;
        } catch (e) {
          tableCounts[table] = 0;
        }
      }

      // 4. Index statistics
      const indexStats = await db.query<any>(`
        SELECT 
          indexrelname as index_name, 
          relname as table_name, 
          idx_scan, 
          idx_tup_read, 
          idx_tup_fetch 
        FROM pg_stat_user_indexes
        ORDER BY idx_scan DESC 
        LIMIT 10;
      `);

      // 5. Backups history
      const backupsDir = path.join(process.cwd(), 'database', 'backups');
      let backupFiles: any[] = [];
      if (fs.existsSync(backupsDir)) {
        backupFiles = fs.readdirSync(backupsDir)
          .filter(f => f.endsWith('.json.gz'))
          .map(f => {
            const stats = fs.statSync(path.join(backupsDir, f));
            return {
              filename: f,
              sizeBytes: stats.size,
              createdAt: stats.mtime.toISOString()
            };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      }

      return NextResponse.json({
        dbSize,
        tableCount,
        recordCount,
        tableCounts,
        indexStats,
        backups: backupFiles
      });
    }

    if (action === 'vacuum') {
      console.log('Running database vacuum optimize...');
      await db.execute('VACUUM ANALYZE;');
      return NextResponse.json({ message: 'Database optimized successfully / تم تحسين وتنظيف قاعدة البيانات بنجاح' });
    }

    if (action === 'reindex') {
      console.log('Reindexing user tables...');
      for (const table of tablesList) {
        try {
          await db.execute(`REINDEX TABLE ${table};`);
        } catch (err) {
          console.warn(`Could not reindex table ${table}:`, err);
        }
      }
      return NextResponse.json({ message: 'Indexes rebuilt successfully / تم إعادة فهرسة الجداول بنجاح' });
    }

    if (action === 'create-backup') {
      await backup('admin_panel_backup');
      return NextResponse.json({ message: 'Database backup created / تم إنشاء النسخة الاحتياطية بنجاح' });
    }

    if (action === 'restore-backup') {
      if (!backupFile) {
        return NextResponse.json({ message: 'Backup filename is required. / اسم ملف النسخة الاحتياطية مطلوب' }, { status: 400 });
      }

      // Safe check to avoid directory traversal / path manipulation
      if (backupFile.includes('..') || !/^[a-zA-Z0-9_\-\.]+$/.test(backupFile)) {
        return NextResponse.json({ message: 'Invalid backup path. / مسار غير صحيح' }, { status: 400 });
      }

      const backupsDir = path.join(process.cwd(), 'database', 'backups');
      const backupPath = path.resolve(backupsDir, backupFile);

      if (!backupPath.startsWith(backupsDir)) {
        return NextResponse.json({ message: 'Invalid backup path. / مسار غير صحيح' }, { status: 400 });
      }

      await restore(backupPath);
      return NextResponse.json({ message: 'Database restored successfully / تم استعادة قاعدة البيانات بنجاح' });
    }

    return NextResponse.json({ message: 'Invalid action / إجراء غير مدعوم' }, { status: 400 });
  }
);

export async function POST(req: NextRequest) {
  return withContext(req, () => POST_handler(req));
}
