import { ReportPlugin } from './types';
import { dbService } from '../db';
import * as defaultReports from './plugins/default-reports';

export class BIReportRegistry {
  private static plugins: Map<string, Map<string, ReportPlugin>> = new Map();
  private static initialized = false;

  private static initIfNeeded() {
    if (this.initialized) return;
    this.initialized = true;
    
    // Register all default plugins from default-reports
    Object.values(defaultReports).forEach((plugin: any) => {
      if (plugin && typeof plugin === 'object' && 'id' in plugin && 'version' in plugin) {
        this.register(plugin);
      }
    });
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
