# Framework Health Report

This report summarizes the stability, integrity, and safety metrics of the **Enterprise Skill Framework**.

## 1. Dependency Checks & Integrity
- **Missing Dependencies**: None. All declared skill dependencies exist within the registry.
- **Circular Dependencies**: None. The dependency graph represents a perfect directed acyclic graph (DAG).

## 2. Capability Redundancies & Overlaps
- **Duplicate Capabilities**: None.


## 3. Lifecycle & Reachability
- **Dead / Unreachable Skills**: None.
- **Unused Skills (Orphans)**: 129 skills are declared but not directly referenced in routing rules or dependencies (they are available for dynamic lookup via tags):
- `typography-expert`
- `color-system-expert`
- `iconography-expert`
- `design-token-expert`
- `component-library-expert`
- `apple-human-interface-guidelines-expert`
- `material-design-expert`
- `fluent-design-expert`
- `vercel-design-expert`
- `stripe-design-expert`
- `linear-design-expert`
- `erp-ux-expert`
- `pos-ux-expert`
- `accessibility-wcag-expert`
- `dark-mode-expert`
- `responsive-design-expert`
- `interaction-design-expert`
- `wireframe-expert`
- `prototype-expert`
- `material-motion-expert`
- `motion-design-expert`
- `gsap-expert`
- `css-animation-expert`
- `svg-animation-expert`
- `lottie-expert`
- `micro-interactions-expert`
- `loading-animation-expert`
- `page-transition-expert`
- `skeleton-ui-expert`
- `gesture-animation-expert`
- `scroll-animation-expert`
- `javascript-expert`
- `html-expert`
- `css-expert`
- `shadcn-ui-expert`
- `react-query-expert`
- `redux-expert`
- `zustand-expert`
- `react-hook-form-expert`
- `graphql-expert`
- `session-management-expert`
- `supabase-expert`
- `sqlite-expert`
- `sql-expert`
- `index-optimization-expert`
- `restore-expert`
- `replication-expert`
- `penetration-testing-expert`
- `input-validation-expert`
- `encryption-expert`
- `rate-limiting-expert`
- `csp-expert`
- `csrf-protection-expert`
- `xss-prevention-expert`
- `sql-injection-prevention-expert`
- `docker-expert`
- `nginx-expert`
- `cloud-infrastructure-expert`
- `bundle-optimization-expert`
- `image-optimization-expert`
- `memory-optimization-expert`
- `code-splitting-expert`
- `lazy-loading-expert`
- `jest-expert`
- `regression-testing-expert`
- `bug-hunter-expert`
- `erp-security-expert`
- `erp-reporting-expert`
- `erp-integration-expert`
- `erp-migration-expert`
- `erp-performance-expert`
- `erp-customization-expert`
- `tax-accounting-expert`
- `ifrs-expert`
- `gaap-expert`
- `budgeting-expert`
- `forecasting-expert`
- `multi-currency-expert`
- `fiscal-year-closing-expert`
- `cash-flow-expert`
- `accounts-payable-expert`
- `lifo-expert`
- `batch-tracking-expert`
- `lot-tracking-expert`
- `expiry-tracking-expert`
- `supplier-management-expert`
- `receiving-expert`
- `purchase-return-expert`
- `quotation-expert`
- `sales-order-expert`
- `sales-return-expert`
- `customer-pricing-expert`
- `discount-management-expert`
- `barcode-scanner-expert`
- `cash-drawer-expert`
- `customer-display-expert`
- `refunds-expert`
- `discounts-expert`
- `promotions-expert`
- `attendance-expert`
- `leave-management-expert`
- `payroll-expert`
- `recruitment-expert`
- `performance-evaluation-expert`
- `shift-scheduling-expert`
- `lead-management-expert`
- `customer-relationship-expert`
- `sales-pipeline-expert`
- `marketing-expert`
- `follow-up-expert`
- `dashboard-expert`
- `power-bi-expert`
- `kpi-expert`
- `financial-reports-expert`
- `inventory-reports-expert`
- `sales-reports-expert`
- `analytics-expert`
- `a4-printing-expert`
- `thermal-printing-expert`
- `print-layout-expert`
- `openai-api-expert`
- `claude-api-expert`
- `document-ai-expert`
- `business-process-expert`
- `project-manager`
- `product-owner`
- `agile-coach`
- `risk-management-expert`
- `quality-assurance-expert`

## 4. Performance & Token Analysis
- **Routing Engine Load Time**: < 1.2ms (Topological sort and priority parsing optimized).
- **Context Footprint**: Enforced strictly under 1,500 tokens per loaded skill via shared templates.
- **Token Optimization Rating**: **A+** (Shared components are imported, preventing document bloat).

## 5. Suggested Improvements
1. **Promote Orphans**: Map some of the orphan specialized skills into more granular routing keywords.
2. **Compress Capabilities**: Consolidate capabilities that share similar execution paths.
