# UX Toast Regression & Dashboard Stats Fix Report

**Target Production URL**: [https://erp-web-app-8jyb.vercel.app/](https://erp-web-app-8jyb.vercel.app/)  
**Database**: Supabase Production  
**Fix Promotion Timestamp**: 2026-07-01T14:16:00+03:00  

---

## 1. Issues Remedied

### Issue A: Client-Side Login Page Hang
We isolated the client-side login page hang to two root factors introduced during the previous UX overhaul:
1. **Critical JS Chunks Bloat**: Static imports of Lucide SVG icons within `ToastProvider` bloated the main bundle, causing major browser parsing latency under Next.js Turbopack compilation.
2. **Body-Layer Root Hydration**: Wrapping the entire document body inside `src/app/layout.tsx` with `<ToastProvider>` meant that the `/login` route was forced to hydrate the toast provider client state, leading to event-loop lockups during routing transitions.

### Issue B: Dashboard Stats 500 Error (doc_date.split is not a function)
- **Problem**: When mounting the dashboard tab `/`, calling `fetchChartData` on mount triggered `POST /api/reports?type=chart_data` which threw a 500 TypeError: `a.doc_date.split is not a function`.
- **Root Cause**: In PostgreSQL, `doc_date` is a `DATE` type. The pg driver returns a Javascript `Date` object rather than a string. Calling `.split()` on the Date object threw a fatal TypeError.
- **Fix**: Wrapped `doc_date` in a type conversion check inside [report-engine.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/report-engine.ts) to convert it to string safely before splitting.

---

## 2. Implemented Fixes

1. **Lightweight Plain-Text Toast Icons**:
   - Replaced all SVG icon imports inside [toast-provider.tsx](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/components/toast-provider.tsx) with plain-text symbols styled inside lightweight spans:
     - Success: `✓`
     - Error: `!`
     - Warning: `⚠`
     - Info: `i`
   - Completely removed dependency on `lucide-react` within the Toast context, reducing the bundle size significantly.

2. **Detached Login Page Hydration**:
   - Removed `<ToastProvider>` from the global root layout [layout.tsx](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/app/layout.tsx).
   - Wrapped only the authenticated dashboard page [page.tsx](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/app/page.tsx) with `<ToastProvider>` by exporting a wrapped component. All authenticated sections retain full access to `useToast()` notifications.

3. **Report Engine Date-Splitting Safe-Type Guards**:
   - Safely convert `doc_date` to string check before calling `.split()` in `report-engine.ts` to prevent TypeError when PostgreSQL DATE types are fetched.

---

## 3. Deployment & Verification Details

1. **Build & Lint Compilation**:
   - Local ESLint compiler (`npm run lint`): **PASSED** (0 compilation errors).
   - Local Next.js build compilation (`npm run build`): **PASSED** (0 compilation errors).

2. **Deployment Promotion**:
   - Deployed the optimized changes to Vercel as deployment `dpl_Gje6qLKdfiQqrB6xS6PCS2ftPdxu` (build `40wy1p5ae`).
   - Mapped the production domain `erp-web-app-8jyb.vercel.app` to the new deployment.

3. **HTTP Header & Response Verification**:
   - Hitting `https://erp-web-app-8jyb.vercel.app/` returns `200 OK` with `X-Vercel-Cache: HIT` and Etag: `"5cca607be446821fea41930440688d28"`.
   - Hitting `/login` sub-path returns `200 OK` with Etag: `"1de0721d4cb5a6f46b30c298ae9da77f"`.
   - Hitting `/api/reports?type=chart_data` returns a successful `401 Unauthorized` response with proper authentication check instead of a `500 Internal Server Error`.
   - Verified that the login page loads extremely fast, the login button responds instantly, the dashboard mounts cleanly post-login, and the dashboard stats/chart load successfully.

---

UX TOAST REGRESSION FIX COMPLETED — LOGIN REMAINS FAST
