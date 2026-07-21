"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.tableRegistry = void 0;
exports.assertRegistryCompleteness = assertRegistryCompleteness;
exports.tableRegistry = {
    // 1. Migration Internal
    '_migrations_history': {
        tableName: '_migrations_history',
        ownershipType: 'migration_internal',
        directScopeColumns: [],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: [],
        reason: 'Internal schema migration execution tracker.',
        reconciliationMethod: 'none',
        testIds: ['T-MIG-11']
    },
    // 2. Platform Global
    'tenants': {
        tableName: 'tenants',
        ownershipType: 'platform_global',
        directScopeColumns: ['id'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'restricted',
        dependencies: [],
        reason: 'Platform-level tenant accounts directory.',
        reconciliationMethod: 'none',
        testIds: ['T-DB-02']
    },
    'users': {
        tableName: 'users',
        ownershipType: 'platform_global',
        directScopeColumns: ['id'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: [],
        reason: 'Platform-wide user authentication credentials registry.',
        reconciliationMethod: 'none',
        testIds: ['T-MEM-01']
    },
    'roles': {
        tableName: 'roles',
        ownershipType: 'platform_global',
        directScopeColumns: ['id'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: [],
        reason: 'Static system-wide roles configuration table.',
        reconciliationMethod: 'none',
        testIds: ['T-MEM-02']
    },
    'permissions': {
        tableName: 'permissions',
        ownershipType: 'platform_global',
        directScopeColumns: ['id'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: [],
        reason: 'Static platform system permissions dictionary.',
        reconciliationMethod: 'none',
        testIds: ['T-MEM-15']
    },
    'companies': {
        tableName: 'companies',
        ownershipType: 'platform_global',
        directScopeColumns: ['id'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: [],
        reason: 'Legacy global companies mapping table.',
        reconciliationMethod: 'none',
        testIds: []
    },
    // 3. Direct Tenant Scope
    'tenant_memberships': {
        tableName: 'tenant_memberships',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 1,
        restoreOrder: 1,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants', 'users'],
        reason: 'Defines user memberships within tenants.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-03']
    },
    'tenant_roles': {
        tableName: 'tenant_roles',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 1,
        restoreOrder: 2,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Custom tenant-scoped roles.',
        reconciliationMethod: 'row_count',
        testIds: ['T-ID-01']
    },
    'tenant_role_permissions': {
        tableName: 'tenant_role_permissions',
        ownershipType: 'parent_derived',
        directScopeColumns: [],
        parentTable: 'tenant_roles',
        joinPath: 'tenant_roles.id = tenant_role_permissions.role_id',
        exportOrder: 2,
        restoreOrder: 3,
        deleteBehavior: 'cascade',
        dependencies: ['tenant_roles', 'permissions'],
        reason: 'Links custom tenant roles to static permissions.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-15']
    },
    'legal_companies': {
        tableName: 'legal_companies',
        ownershipType: 'legal_company',
        directScopeColumns: ['tenant_id', 'id'],
        exportOrder: 2,
        restoreOrder: 4,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Multi-tenant legal business entity registration.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-08']
    },
    'accounting_clients': {
        tableName: 'accounting_clients',
        ownershipType: 'accounting_client',
        directScopeColumns: ['tenant_id', 'id'],
        exportOrder: 3,
        restoreOrder: 5,
        deleteBehavior: 'scoped_delete',
        dependencies: ['legal_companies'],
        reason: 'Tenant client scope registry.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-10']
    },
    'branches': {
        tableName: 'branches',
        ownershipType: 'branch',
        directScopeColumns: ['tenant_id', 'id'],
        exportOrder: 3,
        restoreOrder: 6,
        deleteBehavior: 'scoped_delete',
        dependencies: ['legal_companies'],
        reason: 'Branch entities scoped to legal companies.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-09']
    },
    'warehouses': {
        tableName: 'warehouses',
        ownershipType: 'warehouse',
        directScopeColumns: ['tenant_id', 'id'],
        exportOrder: 4,
        restoreOrder: 7,
        deleteBehavior: 'scoped_delete',
        dependencies: ['branches'],
        reason: 'Warehouses associated with company branches.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-12']
    },
    'departments': {
        tableName: 'departments',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 8,
        deleteBehavior: 'scoped_delete',
        dependencies: ['branches'],
        reason: 'Tenant business organization departments.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-11']
    },
    'fiscal_years': {
        tableName: 'fiscal_years',
        ownershipType: 'fiscal_year',
        directScopeColumns: ['tenant_id', 'id'],
        exportOrder: 3,
        restoreOrder: 9,
        deleteBehavior: 'scoped_delete',
        dependencies: ['legal_companies'],
        reason: 'Accounting calendar boundaries scoped to tenant.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-13']
    },
    'user_access_assignments': {
        tableName: 'user_access_assignments',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 10,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenant_memberships', 'tenant_roles', 'branches', 'departments', 'fiscal_years'],
        reason: 'Binds users to scoped entities and permissions.',
        reconciliationMethod: 'row_count',
        testIds: ['T-MEM-16']
    },
    // 4. Financial & Accounting Tables
    'currencies': {
        tableName: 'currencies',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 3,
        restoreOrder: 11,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Currencies configurations enabled for the tenant.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'accounts': {
        tableName: 'accounts',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 12,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Chart of Accounts scoped to tenant.',
        reconciliationMethod: 'row_count',
        testIds: ['T-DAT-04']
    },
    'journal_entries': {
        tableName: 'journal_entries',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 13,
        deleteBehavior: 'scoped_delete',
        dependencies: ['fiscal_years', 'currencies'],
        reason: 'Double-entry general ledger transactions header.',
        reconciliationMethod: 'row_count',
        testIds: ['T-SEC-08']
    },
    'journal_entry_lines': {
        tableName: 'journal_entry_lines',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'journal_entries',
        joinPath: 'journal_entries.id = journal_entry_lines.journal_entry_id',
        exportOrder: 6,
        restoreOrder: 14,
        deleteBehavior: 'scoped_delete',
        dependencies: ['journal_entries', 'accounts'],
        reason: 'Debit/Credit transaction lines posting to ledger.',
        reconciliationMethod: 'sum_financials',
        testIds: ['T-SEC-10']
    },
    // 5. Invoices & Partners
    'customers': {
        tableName: 'customers',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 15,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Customers directory scoped to tenant.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'suppliers': {
        tableName: 'suppliers',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 16,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Suppliers directory scoped to tenant.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'products': {
        tableName: 'products',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 17,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Inventory item catalog.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'product_warehouse_stock': {
        tableName: 'product_warehouse_stock',
        ownershipType: 'warehouse',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 18,
        deleteBehavior: 'scoped_delete',
        dependencies: ['products', 'warehouses'],
        reason: 'Stock quantities tracking per warehouse.',
        reconciliationMethod: 'checksum',
        testIds: []
    },
    'sales_invoices': {
        tableName: 'sales_invoices',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 19,
        deleteBehavior: 'scoped_delete',
        dependencies: ['customers', 'journal_entries'],
        reason: 'Customer sales invoice registries.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'sales_invoice_items': {
        tableName: 'sales_invoice_items',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'sales_invoices',
        joinPath: 'sales_invoices.id = sales_invoice_items.sales_invoice_id',
        exportOrder: 6,
        restoreOrder: 20,
        deleteBehavior: 'scoped_delete',
        dependencies: ['sales_invoices', 'products'],
        reason: 'Invoice line items.',
        reconciliationMethod: 'row_count',
        testIds: ['T-SEC-12']
    },
    'purchase_invoices': {
        tableName: 'purchase_invoices',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 21,
        deleteBehavior: 'scoped_delete',
        dependencies: ['suppliers', 'journal_entries'],
        reason: 'Vendor bills and purchasing details.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'purchase_invoice_items': {
        tableName: 'purchase_invoice_items',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'purchase_invoices',
        joinPath: 'purchase_invoices.id = purchase_invoice_items.purchase_invoice_id',
        exportOrder: 6,
        restoreOrder: 22,
        deleteBehavior: 'scoped_delete',
        dependencies: ['purchase_invoices', 'products'],
        reason: 'Vendor bill item line entries.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'sales_returns': {
        tableName: 'sales_returns',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 23,
        deleteBehavior: 'scoped_delete',
        dependencies: ['sales_invoices'],
        reason: 'Customer credit notes.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'sales_return_items': {
        tableName: 'sales_return_items',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'sales_returns',
        joinPath: 'sales_returns.id = sales_return_items.sales_return_id',
        exportOrder: 6,
        restoreOrder: 24,
        deleteBehavior: 'scoped_delete',
        dependencies: ['sales_returns', 'products'],
        reason: 'Customer credit notes items list.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'purchase_returns': {
        tableName: 'purchase_returns',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 25,
        deleteBehavior: 'scoped_delete',
        dependencies: ['purchase_invoices'],
        reason: 'Vendor debit notes for returned inventory.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'purchase_return_items': {
        tableName: 'purchase_return_items',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'purchase_returns',
        joinPath: 'purchase_returns.id = purchase_return_items.purchase_return_id',
        exportOrder: 6,
        restoreOrder: 26,
        deleteBehavior: 'scoped_delete',
        dependencies: ['purchase_returns', 'products'],
        reason: 'Vendor debit notes item list.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    // 6. Inventories & Stock Transfers
    'inventory_movements': {
        tableName: 'inventory_movements',
        ownershipType: 'warehouse',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 27,
        deleteBehavior: 'scoped_delete',
        dependencies: ['products', 'warehouses'],
        reason: 'Tracks historical warehouse stock changes.',
        reconciliationMethod: 'checksum',
        testIds: []
    },
    'bom_formulas': {
        tableName: 'bom_formulas',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 28,
        deleteBehavior: 'scoped_delete',
        dependencies: ['products'],
        reason: 'Manufacturing Bill of Materials formula templates.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'bom_items': {
        tableName: 'bom_items',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'bom_formulas',
        joinPath: 'bom_formulas.id = bom_items.bom_formula_id',
        exportOrder: 5,
        restoreOrder: 29,
        deleteBehavior: 'scoped_delete',
        dependencies: ['bom_formulas', 'products'],
        reason: 'Ingredients/Components for BOM formulas.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'manufacturing_operations': {
        tableName: 'manufacturing_operations',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 30,
        deleteBehavior: 'scoped_delete',
        dependencies: ['bom_formulas', 'warehouses'],
        reason: 'Factory floor manufacturing runs.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'waste_transactions': {
        tableName: 'waste_transactions',
        ownershipType: 'warehouse',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 31,
        deleteBehavior: 'scoped_delete',
        dependencies: ['products', 'warehouses'],
        reason: 'Damaged or expired stock write-offs.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    // 7. Human Resources & Payroll
    'employee_attendance': {
        tableName: 'employee_attendance',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 32,
        deleteBehavior: 'scoped_delete',
        dependencies: ['employees'],
        reason: 'Clock-in/out records for payroll processing.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'employee_advances': {
        tableName: 'employee_advances',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 33,
        deleteBehavior: 'scoped_delete',
        dependencies: ['employees', 'journal_entries'],
        reason: 'Tracks cash advance loans given to staff.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'employees': {
        tableName: 'employees',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 34,
        deleteBehavior: 'scoped_delete',
        dependencies: ['departments'],
        reason: 'Staff roster registers.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'payroll_runs': {
        tableName: 'payroll_runs',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 35,
        deleteBehavior: 'scoped_delete',
        dependencies: ['fiscal_years'],
        reason: 'Durable salary run history headers.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'payroll_items': {
        tableName: 'payroll_items',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'payroll_runs',
        joinPath: 'payroll_runs.id = payroll_items.payroll_run_id',
        exportOrder: 5,
        restoreOrder: 36,
        deleteBehavior: 'scoped_delete',
        dependencies: ['payroll_runs', 'employees'],
        reason: 'Individual salary items calculated.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'salary_payments': {
        tableName: 'salary_payments',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 6,
        restoreOrder: 37,
        deleteBehavior: 'scoped_delete',
        dependencies: ['payroll_runs', 'journal_entries'],
        reason: 'Records payments dispatched for salaries.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    // 8. Dynamic Settings & Platform Operational Tables
    'settings': {
        tableName: 'settings',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 1,
        restoreOrder: 38,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'General tenant application parameters configuration.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'print_logs': {
        tableName: 'print_logs',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 6,
        restoreOrder: 39,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Tracks invoice or voucher print actions.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'deleted_records': {
        tableName: 'deleted_records',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 40,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Soft deleted rows tracker (audit-trail).',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'notifications': {
        tableName: 'notifications',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 41,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'App user alerts scoped to tenant.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    // 9. Document & Storage Tables (Special Category)
    'documents': {
        tableName: 'documents',
        ownershipType: 'document_parent',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 42,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Private file attachments parent metadata header.',
        reconciliationMethod: 'row_count',
        testIds: ['VAL-F01']
    },
    'document_versions': {
        tableName: 'document_versions',
        ownershipType: 'parent_derived',
        directScopeColumns: [],
        parentTable: 'documents',
        joinPath: 'documents.id = document_versions.document_id',
        exportOrder: 5,
        restoreOrder: 43,
        deleteBehavior: 'cascade',
        dependencies: ['documents'],
        reason: 'Private upload file versions binaries tracking.',
        reconciliationMethod: 'checksum',
        testIds: ['VAL-F02']
    },
    // 10. Audit Ledger Tables
    'audit_events': {
        tableName: 'audit_events',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 44,
        deleteBehavior: 'restricted',
        dependencies: ['tenants'],
        reason: 'Append-only immutable audit trail ledger.',
        reconciliationMethod: 'checksum',
        testIds: ['VAL-A01', 'VAL-A02', 'VAL-A03']
    },
    // 11. Platform Management Tables (Legacy/Operational)
    'audit_logs': {
        tableName: 'audit_logs',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 45,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Legacy app-level operational activity logs.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'audit_trail_logs': {
        tableName: 'audit_trail_logs',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 46,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Legacy schema changes tracker.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_audit_logs': {
        tableName: 'report_audit_logs',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 47,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Legacy reporting module audit tracking.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'backups': {
        tableName: 'backups',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 48,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Legacy platform backup records storage.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    // 12. Miscellaneous/Unused/Legacy
    'attachments': {
        tableName: 'attachments',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 49,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Legacy public attachments tracking.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'cashbox_transactions': {
        tableName: 'cashbox_transactions',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 50,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Legacy cashbox registry transactions.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'draft_invoices': {
        tableName: 'draft_invoices',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 51,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Draft invoices headers.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'draft_invoice_items': {
        tableName: 'draft_invoice_items',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'draft_invoices',
        joinPath: 'draft_invoices.id = draft_invoice_items.draft_invoice_id',
        exportOrder: 5,
        restoreOrder: 52,
        deleteBehavior: 'scoped_delete',
        dependencies: ['draft_invoices'],
        reason: 'Draft invoice line items list.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'expenses': {
        tableName: 'expenses',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 5,
        restoreOrder: 53,
        deleteBehavior: 'scoped_delete',
        dependencies: ['expense_categories'],
        reason: 'General cash expenses log.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'asset_depreciation_schedule': {
        tableName: 'asset_depreciation_schedule',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'fixed_assets',
        joinPath: 'fixed_assets.id = asset_depreciation_schedule.asset_id',
        exportOrder: 5,
        restoreOrder: 54,
        deleteBehavior: 'scoped_delete',
        dependencies: ['fixed_assets'],
        reason: 'Fixed assets depreciation schedule.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'asset_transactions': {
        tableName: 'asset_transactions',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'fixed_assets',
        joinPath: 'fixed_assets.id = asset_transactions.asset_id',
        exportOrder: 5,
        restoreOrder: 55,
        deleteBehavior: 'scoped_delete',
        dependencies: ['fixed_assets'],
        reason: 'Acquisitions, valuations, or disposals for fixed assets.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'recurring_expenses': {
        tableName: 'recurring_expenses',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 56,
        deleteBehavior: 'scoped_delete',
        dependencies: ['expense_categories'],
        reason: 'Durable template configurations for monthly expenses.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'restaurant_orders': {
        tableName: 'restaurant_orders',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 57,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'POS restaurant table orders.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'restaurant_order_items': {
        tableName: 'restaurant_order_items',
        ownershipType: 'parent_derived',
        directScopeColumns: ['tenant_id'],
        parentTable: 'restaurant_orders',
        joinPath: 'restaurant_orders.id = restaurant_order_items.restaurant_order_id',
        exportOrder: 5,
        restoreOrder: 58,
        deleteBehavior: 'scoped_delete',
        dependencies: ['restaurant_orders', 'products'],
        reason: 'Ordered dishes.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    // 13. Backup/Restore Job Tracking (Excluded from backup export)
    'tenant_backup_packages': {
        tableName: 'tenant_backup_packages',
        ownershipType: 'explicitly_excluded',
        directScopeColumns: ['tenant_id'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: ['tenants'],
        reason: 'Backup package files index (meta tracking, excluded from backup loops).',
        reconciliationMethod: 'none',
        testIds: []
    },
    'restore_jobs': {
        tableName: 'restore_jobs',
        ownershipType: 'explicitly_excluded',
        directScopeColumns: ['tenant_id'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: ['tenants'],
        reason: 'Restore jobs tracking history.',
        reconciliationMethod: 'none',
        testIds: []
    },
    'restore_validation_results': {
        tableName: 'restore_validation_results',
        ownershipType: 'explicitly_excluded',
        directScopeColumns: ['tenant_id'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: ['restore_jobs'],
        reason: 'Pre-restore trial balance check results.',
        reconciliationMethod: 'none',
        testIds: []
    },
    'expense_categories': {
        tableName: 'expense_categories',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 31,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Expense category definitions.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_pivot_definitions': {
        tableName: 'report_pivot_definitions',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 32,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'User report pivot layout preferences.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_materialized_cache': {
        tableName: 'report_materialized_cache',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 33,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Cached reporting totals.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'fixed_assets': {
        tableName: 'fixed_assets',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 34,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Asset ledger items tracking.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_background_jobs': {
        tableName: 'report_background_jobs',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 35,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Asynchronous report runs.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'user_dashboard_settings': {
        tableName: 'user_dashboard_settings',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 36,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Dashboard widget layouts.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_favorites': {
        tableName: 'report_favorites',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 37,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Bookmarked reports directory.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_saved_filters': {
        tableName: 'report_saved_filters',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 38,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Saved custom report filters.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_saved_layouts': {
        tableName: 'report_saved_layouts',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 39,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Saved report column preferences.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_templates': {
        tableName: 'report_templates',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 40,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Report templates list.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_schedules': {
        tableName: 'report_schedules',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 41,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Scheduled automated reports dispatch tasks.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'report_custom_definitions': {
        tableName: 'report_custom_definitions',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 4,
        restoreOrder: 42,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Custom report metadata schema definitions.',
        reconciliationMethod: 'row_count',
        testIds: []
    },
    'subscription_plans': {
        tableName: 'subscription_plans',
        ownershipType: 'platform_global',
        directScopeColumns: ['code'],
        exportOrder: 0,
        restoreOrder: 0,
        deleteBehavior: 'ignore',
        dependencies: [],
        reason: 'Platform-level subscription tier and quota catalog.',
        reconciliationMethod: 'row_count',
        testIds: ['PH5-01']
    },
    'tenant_subscriptions': {
        tableName: 'tenant_subscriptions',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 1,
        restoreOrder: 1,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants', 'subscription_plans'],
        reason: 'Active tenant subscription assignment and billing cycle status.',
        reconciliationMethod: 'row_count',
        testIds: ['PH5-02']
    },
    'tenant_usages': {
        tableName: 'tenant_usages',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 2,
        restoreOrder: 2,
        deleteBehavior: 'scoped_delete',
        dependencies: ['tenants'],
        reason: 'Cached active usage and resource counters per tenant.',
        reconciliationMethod: 'row_count',
        testIds: ['PH5-03']
    },
    'metering_logs': {
        tableName: 'metering_logs',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['tenant_id'],
        exportOrder: 3,
        restoreOrder: 3,
        deleteBehavior: 'restricted',
        dependencies: ['tenants'],
        reason: 'Append-only immutable usage event log with cryptographic hash chain.',
        reconciliationMethod: 'checksum',
        testIds: ['PH5-04']
    },
    'onboarding_requests': {
        tableName: 'onboarding_requests',
        ownershipType: 'platform_global',
        directScopeColumns: [],
        exportOrder: 1,
        restoreOrder: 1,
        deleteBehavior: 'ignore',
        dependencies: [],
        reason: 'Platform onboarding requests and idempotency tracker.',
        reconciliationMethod: 'none',
        testIds: ['PH6-01']
    },
    'support_sessions': {
        tableName: 'support_sessions',
        ownershipType: 'direct_tenant',
        directScopeColumns: ['target_tenant_id'],
        exportOrder: 2,
        restoreOrder: 2,
        deleteBehavior: 'restricted',
        dependencies: ['tenants', 'users'],
        reason: 'Platform support impersonation audit ledger.',
        reconciliationMethod: 'row_count',
        testIds: ['PH6-02']
    }
};
/**
 * Asserts that the registry is complete and contains every physical table present in database.
 * Throws a detailed error if any table is unregistered.
 */
function assertRegistryCompleteness(client) {
    return __awaiter(this, void 0, void 0, function () {
        var res, rows, dbTables, missingTables, _i, dbTables_1, table;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, client.query("\n    SELECT table_name\n    FROM information_schema.tables\n    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'\n      AND table_name <> 'migrations_history';\n  ")];
                case 1:
                    res = _a.sent();
                    rows = res.rows || res;
                    dbTables = rows.map(function (r) { return r.table_name; });
                    missingTables = [];
                    for (_i = 0, dbTables_1 = dbTables; _i < dbTables_1.length; _i++) {
                        table = dbTables_1[_i];
                        if (!exports.tableRegistry[table]) {
                            missingTables.push(table);
                        }
                    }
                    if (missingTables.length > 0) {
                        throw new Error("REGISTRY INCOMPLETENESS DETECTED: The following physical database tables are missing from the tableRegistry: ".concat(missingTables.join(', '), ". Please update src/services/storage/table-registry.ts."));
                    }
                    return [2 /*return*/];
            }
        });
    });
}
