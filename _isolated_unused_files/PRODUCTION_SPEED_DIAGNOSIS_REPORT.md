# Production Speed Diagnosis Report

This report outlines the comprehensive diagnostic findings, root cause analysis, and recommended fixes for the production speed and latency issues on the live ERP web application.

**Production Website:** [https://erp-web-app-8jyb.vercel.app/](https://erp-web-app-8jyb.vercel.app/)  
**Database:** Supabase PostgreSQL Production (`eu-west-1`)  
**Deployment Region:** Vercel serverless function (`iad1` US East)  

---

## 1. Executive Summary & Root Cause Analysis

Based on our analysis of the codebase, live network headers, and API timings, we have identified two critical structural issues and three architectural design flaws that combine to cause slow page loads and API delays.

### A. Critical Suspect 1: Transatlantic Network Latency Mismatch (Deployment Issue)
*   **Evidence:** In the HTTP response headers of the live website, the `X-Vercel-Id` header (e.g., `fra1::iad1::rxf4x-...`) shows that while the user request is received at `fra1` (Frankfurt, Germany), the Next.js Serverless Function executes in **`iad1` (Washington, D.C., USA)**. 
*   **Database Geography:** The database URL in `.env` points to `aws-0-eu-west-1.pooler.supabase.com` which is located in **`eu-west-1` (Ireland, Europe)**.
*   **Impact:** Every single database query must travel across the Atlantic Ocean from the US East serverless function to the Ireland database and back. This adds **70–80ms of network latency per query roundtrip**. For endpoints making multiple queries sequentially, this latency multiplies.

### B. Critical Suspect 2: Production Connection Pool Starvation (Backend Issue)
*   **Evidence:** In [postgres-service.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/postgres-service.ts) (line 43), the connection pool is configured as:
    ```typescript
    max: process.env.NODE_ENV === 'production' ? 2 : 10
    ```
    This sets the maximum connection pool size in production to **only 2**, while development gets 10. This contradicts previous reports claiming the production pool was increased to 10.
*   **Impact:** With only 2 connections allowed in production, concurrent requests are forced to queue. If multiple users are active, or if a single page triggers multiple concurrent requests, requests will hang waiting for a connection to free up.

### C. Bottleneck 3: Dashboard Concurrent Request Spikes (Frontend/API Issue)
*   **Evidence:** In [dashboard-kpis.tsx](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/components/dashboard-kpis.tsx) and [cashier-dashboard.tsx](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/components/cashier-dashboard.tsx), mounting the dashboard triggers **9 parallel API fetches** (`/api/settings`, `/api/backups`, `/api/reports?type=sales`, `/api/reports?type=sales_dashboard`, `/api/reports?type=purchase`, `/api/reports?type=cashbox`, `/api/accounts`, `/api/waste?type=alerts`, and `/api/reports?type=chart_data`).
*   **Queuing Overhead:** Because the connection pool size is capped at 2, these 9 concurrent requests are queued. Combined with the 75ms transatlantic roundtrip per query, the 9th request will wait at least **300-400ms** just for connection acquisition, resulting in a laggy dashboard experience.

### D. Bottleneck 4: Unpaginated Directory Endpoints (Database/API Issue)
*   **Evidence:** The GET handlers for `/api/partners/customers` and `/api/partners/suppliers` load the **entire table** without limit/offset pagination. Furthermore, they perform correlated aggregate subqueries (`SUM` of invoices and cashbox transactions) for *every single row* directly in the SQL statement.
*   **Impact:** As the customer and supplier databases grow to hundreds or thousands of rows, these unpaginated subqueries will cause severe CPU load and database execution delays, eventually triggering gateway timeouts.

### E. Bottleneck 5: Missing Product List Pagination on Frontend
*   **Evidence:** The API `/api/products` correctly enforces a default server-side limit of 100 rows. However, the main page ([page.tsx](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/app/page.tsx)) fetches products without parameters (`fetch('/api/products')`) and the UI lacks pagination controls.
*   **Impact:** Users can only view the first 100 products. The remaining products are inaccessible via the directory.

---

## 2. Live Production Timings (Measured on Live Site)

We measured the response latencies of the production website (unauthenticated requests returning static HTML or 401 Unauthorized API responses):

| Endpoint / Page | Latency (Cold Start) | Latency (Warm) | Notes / Findings |
| :--- | :--- | :--- | :--- |
| `/login` Static Page | 1856.4 ms | **676.8 ms** | Fast initial HTML transmission. |
| `/` Root | - | **443.9 ms** | Instant redirect to login when unauthenticated. |
| `GET /api/auth/me` | 1007.3 ms | **581.7 ms** | Checks cookies, returns 401. High warm time due to Serverless launch overhead. |
| `GET /api/settings` | - | **224.7 ms** | Returns 401 immediately without opening DB connections. |
| `GET /api/products` | - | **247.7 ms** | Returns 401 immediately. |
| `GET /api/partners/customers` | - | **496.0 ms** | Returns 401 immediately. |
| `GET /api/partners/suppliers` | 1001.1 ms | **473.3 ms** | Returns 401 immediately. |

*Note: Since these requests were unauthenticated, they bypassed database queries. Under authenticated state with queries executing over the transatlantic link, latencies are expected to increase by 100-300ms depending on the number of sequential queries.*

---

## 3. Audited Areas & Verified Non-Issues

We audited the following suspects and verified that they do **not** contribute to the production speed issues:
1.  **DB Schema Initializations & DDL Checks:** Verified that database schema migrations/DDLs do NOT run during normal production requests. The fast sentinel check (`SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'users')` in `init-db.ts`) successfully intercepts and skips all DDL checks.
2.  **Middleware Latency:** Audited [middleware.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/middleware.ts). It runs completely edge-compatible, memory-only rate limiting, and does not open any database connections, producing sub-millisecond overhead.
3.  **Heavy Imports on `/login`:** Verified that `/login` page imports are extremely clean. Heavy `lucide-react` icons were successfully replaced with lightweight inline SVGs, keeping the initial JS bundle size at a low ~153 KB.

---

## 4. Problem Categorization & Risk Assessment

| Issue | Category | Responsible Files | Risk Level | Fix Priority |
| :--- | :--- | :--- | :--- | :--- |
| **Vercel/Supabase Transatlantic Latency** | Deployment | Vercel Deployment Config | **High** | 1 (Immediate) |
| **Connection Pool Size Capped at 2** | Backend / Database | [postgres-service.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/postgres-service.ts) | **Critical** | 2 (Immediate) |
| **Unpaginated Customer/Supplier Routes** | Backend / API | [customers/route.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/app/api/partners/customers/route.ts), [suppliers/route.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/app/api/partners/suppliers/route.ts) | **High** | 3 |
| **9 Concurrent Fetches on Dashboard** | Frontend | [dashboard-kpis.tsx](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/components/dashboard-kpis.tsx) | **Medium** | 4 |
| **Missing Product Pagination Controls** | Frontend | [page.tsx](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/app/page.tsx) | **Medium** | 5 |

---

## 5. Summary of Audit Progress

### What was completed before interruption:
*   Sentinel table check implemented in `init-db.ts` to prevent schema deadlock.
*   Consolidated dashboard KPI query implemented in `report-engine.ts` (reducing KPI fetches from 6 queries to 2).
*   Added indexes for company, products, invoices, and audit logs.
*   Login page performance optimized with lightweight inline SVGs and keyboard navigation handlers.

### What was completed after continuation (Current Audit):
*   Discovered the critical transatlantic geography mismatch (`iad1` Vercel function to `eu-west-1` Supabase DB).
*   Discovered the connection pool size mismatch (`max: 2` in production instead of `10` in `postgres-service.ts`).
*   Measured and compared live endpoint latencies for cold and warm states.
*   Audited middleware and confirmed it has no database overhead.
*   Identified lack of pagination and correlated subquery bottlenecks on customer and supplier routes.
*   Identified product list query mismatch (API limits to 100, but frontend has no pagination controls).

---

## 6. Implementation Plan for Speed Resolution

### Step 1: Fix Connection Pool Sizing (Backend)
Modify [postgres-service.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/postgres-service.ts) line 43 to increase the production pool size:
```typescript
max: process.env.NODE_ENV === 'production' ? 10 : 10
```

### Step 2: Align Serverless Region with Database (Deployment)
In the Vercel Dashboard, go to **Settings → Function Region** and change the serverless region from `iad1` (Washington, D.C.) to **`dub1` (Dublin, Ireland)** or **`fra1` (Frankfurt, Germany)** to co-locate the backend execution container with the Supabase database. This will drop database query latency from ~75ms to <5ms.

### Step 3: Implement Pagination for Customers and Suppliers (API & Frontend)
1.  Update `/api/partners/customers` and `/api/partners/suppliers` GET handlers to support `limit` and `offset` search parameters.
2.  Refactor the SQL query to avoid running correlated subqueries for every row by pre-aggregating balances in a join or caching balances.
3.  Add infinity scrolling or pagination buttons in the customer and supplier lists on the frontend.

### Step 4: Cache and Deduplicate Dashboard Fetches (Frontend)
1.  Wrap the dashboard mounting fetches in a React Context or use `SWR` / `React Query` to cache data, preventing duplicate requests when navigating between tabs.
2.  Consolidate the parallel queries in `dashboard-kpis.tsx` into a single batch endpoint if possible.
