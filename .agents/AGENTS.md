# Master Orchestration Rules
- Before processing any request, invoke the **Enterprise ERP Architect** master skill.
- Parse the user's intent, query `.agents/skills/skills_registry.json` and `routing_rules.json`, and load only the minimum set of necessary skills.
- Safely unload skills once their respective tasks are completed.
- Resolve any architectural, accounting, database, or styling conflicts using the prioritization matrix in `ORCHESTRATION_GUIDE.md`.

# Production Operating Rules

Default Environment:
- LIVE PRODUCTION ONLY

Before every task, print:

Environment: Production
Website: https://erp-web-app-8jyb.vercel.app/
Database: Supabase Production
Mode: READ ONLY or WRITE

Rules:

1. Never use the local database as the source of truth.
2. Never verify functionality using local-only results.
3. All diagnostics must reflect the live production environment.
4. Any WRITE operation requires explicit user approval.
5. Any deployment requires explicit user approval.
6. Never create a new Vercel project.
7. Always use the existing production project.
8. Never change the production URL.
9. If production and local differ, always report both and identify which one is authoritative.
10. If production cannot be reached, stop and report the issue instead of switching to local automatically.

## Accounting, Inventory, and Financial Logic Rules
Before modifying any accounting, inventory, financial, backup, or posting logic:
1. Perform a complete production audit.
2. Verify the issue with evidence.
3. Explain the accounting impact.
4. Explain the database impact.
5. Explain the inventory impact.
6. Explain the financial statement impact.
7. Wait for user approval before modifying any business logic.

Never change accounting calculations without proving they comply with:
- IFRS
- IAS
- GAAP
- Double-entry accounting principles

Every accounting fix must preserve:
- Assets = Liabilities + Equity
- Total Debits = Total Credits

Never modify production accounting logic without an audit report and explicit approval.

