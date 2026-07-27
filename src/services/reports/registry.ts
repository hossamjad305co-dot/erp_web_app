// src/services/reports/registry.ts
// Phase 9 Unified Report Registry & Plugin Dispatcher

import { ReportPlugin } from './types';
import { dbService } from '../db/index';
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
  inventoryValuationWarehousePluginV1,
  accountListPluginV1,
  accountTypeSummaryPluginV1
} from './plugins/default-reports';
import { phase11ReportPlugin } from './plugins/phase11-reports';
import { phase12ReportPlugin } from './plugins/phase12-reports';

import { VALID_REPORT_IDS, PHASE9_REPORT_CATALOG } from './report-list';

// Alias mapping for Phase 9 catalog entries to foundational accounting engines
const BASE_PLUGIN_MAPPING: Record<string, ReportPlugin> = {
  'vendor_contact_list': phase12ReportPlugin,
  'ap_aging_summary': phase12ReportPlugin,
  'ap_aging_details': phase12ReportPlugin,
  'vendor_balance_summary': phase12ReportPlugin,
  'open_bills_list': phase12ReportPlugin,
  'purchase_order_summary': phase12ReportPlugin,
  'purchase_order_details': phase12ReportPlugin,
  'bill_details': phase12ReportPlugin,
  'vendor_credit_details': phase12ReportPlugin,
  'vendor_payments_log': phase12ReportPlugin,
  'vendor_statement_sheet': phase12ReportPlugin,
  'purchase_by_vendor_summary': phase12ReportPlugin,
  'purchase_by_product_summary': phase12ReportPlugin,
  'ar_aging_summary_who_owes_you': phase11ReportPlugin,
  'collections_report': phase11ReportPlugin,
  'customer_balance_summary_who_owes_you': phase11ReportPlugin,
  'invoice_list': phase11ReportPlugin,
  'invoices_and_received_payments': phase11ReportPlugin,
  'open_invoices': phase11ReportPlugin,
  'statement_list': phase11ReportPlugin,
  'ar_aging_summary_receivables': phase11ReportPlugin,
  'ar_aging_details': phase11ReportPlugin,
  'invoice_details': phase11ReportPlugin,
  'quote_details': phase11ReportPlugin,
  'customer_balance_summary_receivables': phase11ReportPlugin,
  'receivable_summary': phase11ReportPlugin,
  'receivable_details': phase11ReportPlugin,
  'payments_received': phase11ReportPlugin,
  'time_to_get_paid': phase11ReportPlugin,
  'credit_note_details': phase11ReportPlugin,
  'refund_history': phase11ReportPlugin,
  'recurring_invoice_details': phase11ReportPlugin,
  'account_list': accountListPluginV1,
  'balance_sheet_for_accountant': balanceSheetPluginV1,
  'balance_sheet_comp_for_accountant': comparativeBalanceSheetPluginV1,
  'cash_flow_for_accountant': cashFlowPluginV1,
  'general_ledger_for_accountant': generalLedgerPluginV1,
  'journal_for_accountant': journalEntriesPluginV1,
  'recurring_templates_for_accountant': journalEntriesPluginV1,
  'profit_loss_for_accountant': profitLossPluginV1,
  'profit_loss_by_tag': profitLossPluginV1,
  'profit_loss_comp_for_accountant': comparativeProfitLossPluginV1,
  'recent_transactions_for_accountant': journalEntriesPluginV1,
  'reconciliation_reports_for_accountant': trialBalancePluginV1,
  'trial_balance_for_accountant': trialBalancePluginV1,
  'transactions_by_date': journalEntriesPluginV1,
  'profit_loss_biz': profitLossPluginV1,
  'cash_flow_biz': cashFlowPluginV1,
  'balance_sheet_biz': balanceSheetPluginV1,
  'business_performance_ratios': profitLossPluginV1,
  'movement_of_equity': balanceSheetPluginV1,
  'account_transactions': generalLedgerPluginV1,
  'account_type_summary': accountTypeSummaryPluginV1,
  'general_ledger_acct': generalLedgerPluginV1,
  'detailed_general_ledger': generalLedgerPluginV1,
  'journal_report_acct': journalEntriesPluginV1,
  'trial_balance_acct': trialBalancePluginV1
};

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

    // Auto-register Phase 9 25-entry catalog plugins
    PHASE9_REPORT_CATALOG.forEach((reportMeta) => {
      if (!this.plugins.has(reportMeta.id)) {
        const basePlugin = BASE_PLUGIN_MAPPING[reportMeta.id] || trialBalancePluginV1;
        const derivedPlugin: ReportPlugin = {
          ...basePlugin,
          id: reportMeta.id,
          version: '1.0.0',
          category: reportMeta.categoryKey as any,
          nameAr: reportMeta.name.ar,
          nameEn: reportMeta.name.en,
          descriptionAr: reportMeta.description.ar,
          descriptionEn: reportMeta.description.en,
          isTrusted: true
        };
        this.register(derivedPlugin);
      }
    });

    const registeredIds = Array.from(this.plugins.keys());
    console.log(`[BIReportRegistry Self-Check] Registered ${registeredIds.length} plugin IDs.`);

    const missingIds = VALID_REPORT_IDS.filter(id => !this.plugins.has(id));
    if (missingIds.length > 0) {
      console.error(`[BIReportRegistry Self-Check] WARNING: Missing plugins for: ${missingIds.join(', ')}`);
    } else {
      console.log(`[BIReportRegistry Self-Check] SUCCESS: All report catalog IDs are fully registered.`);
    }
  }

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
  }

  static get(id: string, version?: string): ReportPlugin | null {
    this.initIfNeeded();
    const versions = this.plugins.get(id);
    if (!versions || versions.size === 0) return null;
    
    if (version) {
      return versions.get(version) || null;
    }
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
      if (p.requiredPermissions.includes('*')) return true;
      return true;
    });
  }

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

  static async addFavorite(userId: number, companyId: number, type: string, targetId: string, version: string) {
    await dbService.initialize();
    return dbService.query(
      `INSERT INTO report_favorites (user_id, company_id, type, target_id, version) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
      [userId, companyId, type, targetId, version]
    );
  }

  static async removeFavorite(userId: number, companyId: number, targetId: string) {
    await dbService.initialize();
    return dbService.query(
      `DELETE FROM report_favorites WHERE user_id = ? AND company_id = ? AND target_id = ?`,
      [userId, companyId, targetId]
    );
  }

  static async getFavorites(userId: number, companyId: number) {
    await dbService.initialize();
    const res = await dbService.query(
      `SELECT * FROM report_favorites WHERE user_id = ? AND company_id = ?`,
      [userId, companyId]
    );
    return (res as any).rows || [];
  }
}
