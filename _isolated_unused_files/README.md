# Isolated Unused and Temporary Files

This directory contains files that have been isolated from the repository root and `src/` directory because they are temporary, debug, test-only, generated, or obsolete and not required for production.

## Documented Isolated Files

| File Name | Original Location | Category | Reason for Isolation | Can Safely Delete Later? |
|---|---|---|---|---|
| `lh.json` | `/lh.json` | Generated | Lighthouse report output from performance audit | Yes |
| `lh_desktop.json` | `/lh_desktop.json` | Generated | Lighthouse report output from desktop performance audit | Yes |
| `chrome.log` | `/chrome.log` | Debug / Temp | Log file generated during browser/headless tests | Yes |
| `src/temp_db_count.ts` | `/src/temp_db_count.ts` | Test / Temp | Temporary scratch script to count DB rows | Yes |
| `src/test-db.ts` | `/src/test-db.ts` | Test / Temp | Temporary scratch script to test DB connection | Yes |
| `audit_framework.js` | `/audit_framework.js` | Test | Unused framework auditing utility script | Yes |
| `validate_framework.js` | `/validate_framework.js` | Test | Unused framework validation utility script | Yes |
| `generate_skills.js` | `/generate_skills.js` | Tool / Obsolete | Script to auto-generate agent skills | Yes |
| `get_headers.js` | `/get_headers.js` | Debug | Script to print request headers | Yes |
| `verify-system.js` | `/verify-system.js` | Test / Seeding | SQLite database verification and seeding script | Yes |
| `CLAUDE.md` | `/CLAUDE.md` | Config / Obsolete | Short file referencing AGENTS.md | Yes |
| `BRANDING_CORRECTION_REPORT.md` | `/BRANDING_CORRECTION_REPORT.md` | Generated Report | Report documenting branding correction steps | Yes |
| `COMPANY_REBRANDING_REPORT.md` | `/COMPANY_REBRANDING_REPORT.md` | Generated Report | Report documenting company rebranding steps | Yes |
| `DEPLOY.md` | `/DEPLOY.md` | Generated Report | Report/guide documenting deployment | Yes (moved for safety, can be restored if needed) |
| `LIVE_LOGIN_SPEED_KEYBOARD_NAV_FIX_REPORT.md` | `/LIVE_LOGIN_SPEED_KEYBOARD_NAV_FIX_REPORT.md` | Generated Report | Report on login speed and keyboard navigation fix | Yes |
| `LOADING_LOGO_SIZE_WRITEON_COMPANY_FIX_REPORT.md` | `/LOADING_LOGO_SIZE_WRITEON_COMPANY_FIX_REPORT.md` | Generated Report | Report on loading logo size and company fix | Yes |
| `PLATFORM_UPGRADE_PLAN.md` | `/PLATFORM_UPGRADE_PLAN.md` | Generated Report | Plan on upgrading the platform | Yes |
| `PREMIUM_SIDEBAR_DOCK_V2_REPORT.md` | `/PREMIUM_SIDEBAR_DOCK_V2_REPORT.md` | Generated Report | Report on premium sidebar dock V2 | Yes |
| `PREMIUM_UI_MOTION_SYSTEM_V2_REPORT.md` | `/PREMIUM_UI_MOTION_SYSTEM_V2_REPORT.md` | Generated Report | Report on premium UI motion system V2 | Yes |
| `PRODUCTION_API_DATABASE_LATENCY_FIX_REPORT.md` | `/PRODUCTION_API_DATABASE_LATENCY_FIX_REPORT.md` | Generated Report | Report on production database latency fix | Yes |
| `SIDEBAR_ICON_GLOW_REPORT.md` | `/SIDEBAR_ICON_GLOW_REPORT.md` | Generated Report | Report on sidebar icon glow effect | Yes |
| `SIDEBAR_MOTION_VISIBILITY_FIX_REPORT.md` | `/SIDEBAR_MOTION_VISIBILITY_FIX_REPORT.md` | Generated Report | Report on sidebar motion visibility fix | Yes |
| `UI_MOTION_UX_IMPROVEMENT_REPORT.md` | `/UI_MOTION_UX_IMPROVEMENT_REPORT.md` | Generated Report | Report on UI motion UX improvements | Yes |
| `UX_BUTTONS_AND_NAVIGATION_IMPROVEMENT_REPORT.md` | `/UX_BUTTONS_AND_NAVIGATION_IMPROVEMENT_REPORT.md` | Generated Report | Report on buttons and navigation improvements | Yes |
| `UX_TOAST_REGRESSION_FIX_REPORT.md` | `/UX_TOAST_REGRESSION_FIX_REPORT.md` | Generated Report | Report on toast regression fix | Yes |
| `PHASE_1_PLATFORM_SPEED_ACCESS_REPORT.md` | `/PHASE_1_PLATFORM_SPEED_ACCESS_REPORT.md` | Generated Report | Phase 1 speed and access analysis report | Yes |
| `PRODUCTION_ALIAS_PROMOTION_REPORT.md` | `/PRODUCTION_ALIAS_PROMOTION_REPORT.md` | Generated Report | Report on production alias promotion | Yes |
| `PRODUCTION_API_DATABASE_LATENCY_CONTINUATION_REPORT.md` | `/PRODUCTION_API_DATABASE_LATENCY_CONTINUATION_REPORT.md` | Generated Report | Continuation report on database latency | Yes |
| `PRODUCTION_DEPLOYMENT_MISMATCH_REPORT.md` | `/PRODUCTION_DEPLOYMENT_MISMATCH_REPORT.md` | Generated Report | Report on production deployment mismatch | Yes |
| `PRODUCTION_REGRESSION_DIFF_ANALYSIS.md` | `/PRODUCTION_REGRESSION_DIFF_ANALYSIS.md` | Generated Report | Regression diff analysis report | Yes |
| `PRODUCTION_SPEED_DIAGNOSIS_REPORT.md` | `/PRODUCTION_SPEED_DIAGNOSIS_REPORT.md` | Generated Report | Speed diagnosis and audit report | Yes |
| `REAL_LOGIN_TRANSITION_DELAY_REPORT.md` | `/REAL_LOGIN_TRANSITION_DELAY_REPORT.md` | Generated Report | Report on login transition delay | Yes |
| `UI_MOTION_THEME_NAV_FIX_REPORT.md` | `/UI_MOTION_THEME_NAV_FIX_REPORT.md` | Generated Report | Theme and navigation motion fix report | Yes |
| `URGENT_PRODUCTION_ROLLBACK_REPORT.md` | `/URGENT_PRODUCTION_ROLLBACK_REPORT.md` | Generated Report | Urgent rollback action report | Yes |
