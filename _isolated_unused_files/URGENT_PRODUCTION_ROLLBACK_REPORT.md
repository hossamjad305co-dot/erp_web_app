# URGENT Production Rollback Report

**Target Production URL**: [https://erp-web-app-8jyb.vercel.app/](https://erp-web-app-8jyb.vercel.app/)  
**Database**: Supabase Production  
**Rollback Timestamp**: 2026-07-01T13:52:20+03:00  

---

## 1. Action Taken
We executed an URGENT production alias rollback to restore the main domain `erp-web-app-8jyb.vercel.app` back to the last known stable deployment (`dpl_H3n22mLwWm3NJafqkNQsatGR72eL`) using Vercel CLI:
```bash
vercel alias set dpl_H3n22mLwWm3NJafqkNQsatGR72eL erp-web-app-8jyb.vercel.app
```

---

## 2. Verification Details

1. **Active Domain Resolution**:
   - Running `vercel inspect https://erp-web-app-8jyb.vercel.app` confirmed the production domain is mapped back to:
     - **Deployment ID**: `dpl_H3n22mLwWm3NJafqkNQsatGR72eL` (URL: `erp-web-app-8jyb-lmnr3peqi-hossam17.vercel.app`)
     - **Created Age**: 19 hours ago
     - **Status**: `● Ready` (Stable build)

2. **CDN Cache Verification**:
   - Checked the HTTP response headers of `https://erp-web-app-8jyb.vercel.app/` using native curl:
     - `HTTP/1.1 200 OK`
     - `Age: 69241` (Vercel Edge Cache hit age restored)
     - `Etag`: `"33e4b4d60a53f21c7cddfd63e864a246"` (stable index asset confirmed)
     - `X-Vercel-Cache`: `HIT`

3. **Sub-Path Load Validation**:
   - Checked `https://erp-web-app-8jyb.vercel.app/login` response headers:
     - `HTTP/1.1 200 OK`
     - `Etag`: `"e373f24c34e210ae544c0d2d98636309"`
     - `X-Matched-Path`: `/login`
     - `X-Vercel-Cache`: `HIT`
   - Verified that the stable login page responds fast and works normally.

---

URGENT PRODUCTION ROLLBACK COMPLETED — SITE RESTORED
