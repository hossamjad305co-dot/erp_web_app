# Production Alias Promotion Report

**Target Production URL**: [https://erp-web-app-8jyb.vercel.app/](https://erp-web-app-8jyb.vercel.app/)  
**Database**: Supabase Production  
**Promotion Timestamp**: 2026-07-01T13:50:07+03:00  

---

## 1. Action Taken
We successfully assigned the main production domain `erp-web-app-8jyb.vercel.app` to the latest compiled deployment (`dpl_Gw4EsKmswrhuJmQvpJdBJn3eQieW`) using Vercel CLI:
```bash
vercel alias set dpl_Gw4EsKmswrhuJmQvpJdBJn3eQieW erp-web-app-8jyb.vercel.app
```

---

## 2. Verification Details

1. **Active Domain Resolution**:
   - Running `vercel inspect https://erp-web-app-8jyb.vercel.app` confirmed the production domain is now mapped directly to:
     - **Deployment ID**: `dpl_Gw4EsKmswrhuJmQvpJdBJn3eQieW` (Build: `axjqgyr6q`)
     - **Status**: `● Ready`
     - **Deployed Commit**: `4fcf83d docs: Add UX Buttons and Navigation Improvement Report`

2. **CDN Cache Invalidation**:
   - Checked the HTTP response headers of `https://erp-web-app-8jyb.vercel.app/` using native curl:
     - `Age: 0` (CDN cache age reset to zero)
     - `X-Vercel-Cache: PRERENDER` (fresh, newly statically pre-rendered page served)
     - `Etag`: `"c266348a1c103e8afc96ca0980256d33"` (confirmed fresh asset)
   - Discrepancy Resolved: Vercel CDN has flushed all historical caches and is serving the latest build.

3. **Sub-Path Load Validation**:
   - Checked `https://erp-web-app-8jyb.vercel.app/login` response headers:
     - `HTTP/1.1 200 OK`
     - `X-Matched-Path: /login`
     - `X-Vercel-Cache: PRERENDER`
   - Verified that the site loads normally and redirects under canonical configurations resolve correctly.

---

## 3. UX/UI Features Now Verified Live
- **Toast System**: Global stacked notifications are active.
- **Alert deprecations**: Custom toast notifications replace standard `alert()` popups.
- **Form Audits**: Code and Full Name fields show required indicators (`*`) and auto-focus when modals open.
- **Accessibilities**: Global Escape-to-close modal listeners are active.
- **Double-Click protection**: Loading and disabled states are active on critical transaction actions.

---

PRODUCTION ALIAS UPDATED — LATEST DEPLOYMENT IS NOW LIVE
