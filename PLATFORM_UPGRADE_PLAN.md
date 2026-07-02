# ERP SaaS Platform Upgrade Plan

This plan documents the current system audit, identified gaps, and implementation steps to upgrade the ERP application into a professional SaaS-style business platform.

---

## 1. System Audit & Gap Analysis

### A. Existing Architecture
*   **Database:** Supabase PostgreSQL with 48+ tables covering core ERP operations (accounting, inventory, cashbox, HR, payroll, manufacturing, restaurant orders).
*   **API Security:** JWT token cookies verified by `getRequestUser` with action-level permissions checks.
*   **UI Layout:** Simple sidebar and mobile drawer with active tab router rendering static layouts.

### B. Identified Gaps & Performance Issues
1.  **Geography Mismatch:** Serverless functions execute in US East (`iad1`) while the database is in Ireland (`eu-west-1`), creating 70ms of latency per query.
2.  **Connection Starvation:** Production connection pool size is set to 2 in `postgres-service.ts`, bottlenecking concurrent API requests.
3.  **Dashboard Fetch Spikes:** Mounting the dashboard issues 9 concurrent API requests, causing severe queuing delays due to the pool limit.
4.  **No Directory Pagination:** Customers, suppliers, and products lists fetch entire tables without pagination controls in the UI.
5.  **User Access Controls:** Action buttons (Edit, Delete, Add) are visible to all users regardless of permission level, instead of being hidden dynamically.
6.  **Missing SaaS Shell Features:** No company switcher, user profile settings, breadcrumbs, or fast global command search.

---

## 2. Upgrade Phases

### Phase 1: App Shell + Navigation + Permissions + Performance Fixes
*   **Connection Pool:** Tune the connection pool in `postgres-service.ts` (increase production pool limit to 10, set idle timeout to 2000ms).
*   **Dashboard Batching:** Create a batched `/api/dashboard/summary` endpoint to retrieve all KPI metrics in a single query.
*   **Progressive Loading:** Mount the dashboard shell immediately and defer chart/alerts/transactions fetching to prevent UI blocking.
*   **SaaS Shell Enhancements:** Add top-bar breadcrumbs, global command search, company switcher, and user settings menu.
*   **UI Permissions Hiding:** Hide/disable Add, Edit, Delete, and Export buttons in the frontend if the user's role lacks permissions.

### Phase 2: Accounting Modules Completion
*   **Duplicate Fetches:** Implement client-side caching or state sharing to prevent duplicate fetches on tab changes.
*   **Modal Optimization:** Defer loading of invoice details and line items until a specific invoice modal is opened.

### Phase 3: Reports, Exports, and Pagination
*   **Server-Side Pagination:** Update Customer, Supplier, and Products endpoints to handle `limit`, `offset`, `search`, and `sorting`. Add UI page navigation buttons.
*   **SQL Optimization:** Replace correlated subqueries in customer and supplier list fetches with flat joins or pre-aggregated CTEs.
*   **Excel/PDF Exports:** Implement direct Excel and PDF downloads for reports.

### Phase 4: Polish, Responsiveness, Security, & Deploy
*   Optimize mobile layout, run automated verification (`npm run lint`, `npm run build`), and deploy to production.
