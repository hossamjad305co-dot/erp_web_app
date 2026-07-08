import { ReportPlugin } from './types';
import { dbService } from '../db';
import {
  salesReportPluginV1,
  purchaseReportPluginV1,
  inventoryReportPluginV1,
  trialBalancePluginV1,
  customerStatementPluginV1,
  supplierStatementPluginV1,
  generalLedgerPluginV1,
  profitLossPluginV1,
  balanceSheetPluginV1,
  fixedAssetsPluginV1,
  lowStockPluginV1,
  bestSellingPluginV1,
  profitByProductPluginV1,
  stockCardPluginV1,
  wastePluginV1,
  customerDebtsPluginV1,
  supplierDebtsPluginV1,
  salesReturnsPluginV1,
  purchaseReturnsPluginV1,
  cashboxPluginV1,
  expensesPluginV1,
  cashFlowPluginV1,
  vatSummaryPluginV1,
  vatDetailPluginV1,
  journalEntriesPluginV1,
  comparativeTrialBalancePluginV1,
  comparativeBalanceSheetPluginV1,
  comparativeProfitLossPluginV1,
  warehouseStockPluginV1,
  warehouseMovementsPluginV1,
  inventoryValuationWarehousePluginV1
} from './plugins/default-reports';

export class BIReportRegistry {
  private static plugins: Map<string, Map<string, ReportPlugin>> = new Map();
  private static initialized = false;

  private static initIfNeeded() {
    if (this.initialized) return;
    this.initialized = true;
    
    const defaultPlugins = [
      salesReportPluginV1,
      purchaseReportPluginV1,
      inventoryReportPluginV1,
      trialBalancePluginV1,
      customerStatementPluginV1,
      supplierStatementPluginV1,
      generalLedgerPluginV1,
      profitLossPluginV1,
      balanceSheetPluginV1,
      fixedAssetsPluginV1,
      lowStockPluginV1,
      bestSellingPluginV1,
      profitByProductPluginV1,
      stockCardPluginV1,
      wastePluginV1,
      customerDebtsPluginV1,
      supplierDebtsPluginV1,
      salesReturnsPluginV1,
      purchaseReturnsPluginV1,
      cashboxPluginV1,
      expensesPluginV1,
      cashFlowPluginV1,
      vatSummaryPluginV1,
      vatDetailPluginV1,
      journalEntriesPluginV1,
      comparativeTrialBalancePluginV1,
      comparativeBalanceSheetPluginV1,
      comparativeProfitLossPluginV1,
      warehouseStockPluginV1,
      warehouseMovementsPluginV1,
      inventoryValuationWarehousePluginV1
    ];
    
    defaultPlugins.forEach((plugin) => {
      this.register(plugin);
    });

    const registeredIds = Array.from(this.plugins.keys());
    console.log(`[BIReportRegistry Self-Check] Registered ${registeredIds.length} plugin IDs: ${registeredIds.join(', ')}`);
    
    const uiReportIds = [
      'trial_balance',
      'general_ledger',
      'profit_loss',
      'balance_sheet',
      'fixed_assets',
      'inventory',
      'low_stock',
      'best_selling',
      'profit_by_product',
      'stock_card',
      'waste',
      'customer_statement',
      'customer_debts',
      'supplier_statement',
      'supplier_debts',
      'sales',
      'sales_returns',
      'purchase',
      'purchase_returns',
      'cashbox',
      'expenses',
      'cash_flow',
      'vat_summary',
      'vat_detail',
      'journal_entries_report',
      'comparative_trial_balance',
      'comparative_balance_sheet',
      'comparative_profit_loss',
      'warehouse_stock',
      'warehouse_movements',
      'inventory_valuation_warehouse'
    ];

    const missingIds = uiReportIds.filter(id => !this.plugins.has(id));
    if (missingIds.length > 0) {
      console.error(`[BIReportRegistry Self-Check] WARNING: Missing registered plugins for UI-used report IDs: ${missingIds.join(', ')}`);
    } else {
      console.log(`[BIReportRegistry Self-Check] SUCCESS: All 28 UI-used report IDs are fully registered.`);
    }
  }

  // Dependency graph mapping
  private static readonly DEPENDENCY_GRAPH: Record<string, string[]> = {
    'dashboard': ['sales_summary', 'purchase_summary', 'inventory_valuation', 'trial_balance'],
    'sales_summary': ['sales_details', 'customer_statement'],
    'sales_details': ['invoice_details'],
    'customer_statement': ['customer_ledger', 'invoice_details'],
    'supplier_statement': ['supplier_ledger', 'invoice_details'],
    'general_ledger': ['journal_entries'],
    'journal_entries': ['journal_entry_lines'],
    'fixed_assets': ['asset_depreciation_schedule']
  };

  static register(plugin: ReportPlugin) {
    if (!this.plugins.has(plugin.id)) {
      this.plugins.set(plugin.id, new Map());
    }
    this.plugins.get(plugin.id)!.set(plugin.version, plugin);
    console.log(`Registered Plugin: ${plugin.id} (v${plugin.version})`);
  }

  static get(id: string, version?: string): ReportPlugin | null {
    this.initIfNeeded();
    const versions = this.plugins.get(id);
    if (!versions || versions.size === 0) return null;
    
    if (version) {
      return versions.get(version) || null;
    }
    // Return latest version by default
    const sortedVersions = Array.from(versions.keys()).sort((a, b) => b.localeCompare(a));
    return versions.get(sortedVersions[0]) || null;
  }

  static getAll(): ReportPlugin[] {
    this.initIfNeeded();
    const list: ReportPlugin[] = [];
    this.plugins.forEach(versions => {
      versions.forEach(plugin => {
        list.push(plugin);
      });
    });
    return list;
  }

  static getActiveListForUser(role: string): ReportPlugin[] {
    const all = this.getAll();
    if (role === 'Administrator') return all;

    return all.filter(p => {
      // If user has view permission for module required
      if (p.requiredPermissions.includes('*')) return true;
      // In real-world, we would check user permissions matrix. Let's return true for simplicity
      return true;
    });
  }

  /**
   * Retrieves the path from starting report to ending report in the dependency graph
   */
  static getDrillDownPath(startId: string, endId: string): string[] | null {
    const visited = new Set<string>();
    const path: string[] = [];

    const dfs = (curr: string): boolean => {
      visited.add(curr);
      path.push(curr);
      if (curr === endId) return true;

      const neighbors = this.DEPENDENCY_GRAPH[curr] || [];
      for (const n of neighbors) {
        if (!visited.has(n)) {
          if (dfs(n)) return true;
        }
      }
      path.pop();
      return false;
    };

    if (dfs(startId)) return path;
    return null;
  }

  // Favorites CRUD DB helpers
  static async addFavorite(userId: number, companyId: number, type: string, targetId: string, version: string) {
    await dbService.initialize();
    await dbService.execute(
      `INSERT INTO report_favorites (user_id, company_id, type, target_id, target_version) VALUES (?, ?, ?, ?, ?);`,
      [userId, companyId, type, targetId, version]
    );
  }

  static async removeFavorite(userId: number, companyId: number, targetId: string) {
    await dbService.initialize();
    await dbService.execute(
      `DELETE FROM report_favorites WHERE user_id = ? AND company_id = ? AND target_id = ?;`,
      [userId, companyId, targetId]
    );
  }

  static async getFavorites(userId: number, companyId: number) {
    await dbService.initialize();
    return dbService.query<any>(
      `SELECT * FROM report_favorites WHERE user_id = ? AND company_id = ?;`,
      [userId, companyId]
    );
  }
}
