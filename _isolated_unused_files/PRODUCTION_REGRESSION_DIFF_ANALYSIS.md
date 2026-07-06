# Root Cause Regression Diff Analysis

**Target Environment**: Production ONLY  
**Working Deployment**: `dpl_H3n22mLwWm3NJafqkNQsatGR72eL` (Stable)  
**Broken Deployment**: `dpl_Gw4EsKmswrhuJmQvpJdBJn3eQieW` (Slow / Stuck on Login)  

---

## 1. File-by-File Analysis of Changes

### File: `src/app/layout.tsx`
- **Commit Diff**: Wraps the layout's root `{children}` subtree inside a stateful `<ToastProvider>` component.
- **App Startup Execution**: Yes. Mounts on app initialization.
- **Login Execution**: Yes. Wraps the login page since `/login` inherits `RootLayout`.
- **Hydration Impact**: High. Stateful client component injected at the very root of the document body.
- **Middleware Impact**: No.
- **Rendering Block**: High if ToastProvider fails to mount or hydrate.
- **Risk Level**: **High**

---

### File: `src/components/toast-provider.tsx` (NEW)
- **Commit Diff**: Injects a client context provider containing a state array `toasts`, context callback `showToast`, and a fixed-position container rendering notifications.
- **App Startup Execution**: Yes. Instantiated immediately at root level.
- **Login Execution**: Yes. Mounted as a wrapper of the login page.
- **Hydration Impact**: High. Renders a portal-like empty notification div (`<div className="fixed bottom-20... z-50">`) on the client side.
- **Middleware Impact**: No.
- **Rendering Block**: High. Imports heavy component packages statically.
- **Risk Level**: **High**

---

### File: `src/app/page.tsx`
- **Commit Diff**: Imports `useToast`, adds `formSubmitting` guards on submits, replaces `alert()` with `showToast()`, adds visual required asterisks (`*`), auto-focuses modal fields, and sets a global `Escape` key handler on `window`.
- **App Startup Execution**: Yes. Resolves on `/` load.
- **Login Execution**: No. Only executes after successful redirection to `/`.
- **Hydration Impact**: Medium. Handles client-side escape listeners and DOM state changes.
- **Middleware Impact**: No.
- **Rendering Block**: Medium.
- **Risk Level**: **Medium**

---

### File: `src/components/cashier-dashboard.tsx` / `invoice-form.tsx` / `journal-entry.tsx`
- **Commit Diff**: Replaces local alert states and success/error displays with calls to `showToast()`, adds loading guards to prevent double-clicks, and preserves cart states on failures.
- **App Startup Execution**: No. Resolved only when corresponding modules mount.
- **Login Execution**: No.
- **Hydration Impact**: Low.
- **Middleware Impact**: No.
- **Rendering Block**: Low.
- **Risk Level**: **Low**

---

## 2. Suspected Files & Evidence

### Suspect 1: `src/components/toast-provider.tsx` & `src/app/layout.tsx`
- **Evidence**: 
  - Vercel server logs show that `/api/auth/login` executes successfully and returns `200 OK`. 
  - However, no subsequent requests (such as `GET /` or `GET /api/auth/me`) are initiated, indicating the browser gets stuck client-side immediately after login success.
- **Reasoning**: 
  - Statically importing multiple icons from `lucide-react` (`import { CheckCircle, AlertTriangle, AlertCircle, Info, X } from 'lucide-react'`) inside a root-level client component wrapper (`ToastProvider`) causes Vercel's Next.js Turbopack compiler to bundle large portions of the Lucide library into the main JS chunks.
  - This balloons the initial bundle size, causing severe rendering latency, hydration freezes, or browser execution timeouts during chunk download.
- **Confidence Level**: **High (85%)**

### Suspect 2: `src/app/layout.tsx` (Hydration Mismatches)
- **Evidence**:
  - Introduction of a Client Component provider (`ToastProvider`) at the root server layout.
- **Reasoning**:
  - If Next.js pre-rendered HTML differs from the client-side initial render when the Toast Container is mounted, it triggers a hydration mismatch.
  - In certain React 19/Next.js builds, hydration mismatches freeze client-side JavaScript execution, locking router transitions (`router.push('/')`) and making buttons unresponsive.
- **Confidence Level**: **Medium (60%)**

---

## 3. Ranked Root Cause List

1. **Most Likely Root Cause**: Heavy JS bundle size compilation overhead and hydration block due to static destructuring imports of `lucide-react` icons inside `ToastProvider`.
2. **Second Most Likely Root Cause**: Hydration freeze caused by mounting stateful Client Component container (`ToastProvider`) at the root body layer of Server-rendered `layout.tsx`.
3. **Third Most Likely Root Cause**: Client-side transition lockups between the `/login` router handler and `/` mount execution triggers.

---

ROOT CAUSE DIFF ANALYSIS COMPLETED — NO CODE MODIFIED
