# Al-Baraka ERP — Deferred Register & Risk Tracking

This document maintains the official register of deferred items, accepted security advisories, and post-Phase 5 production hardening prerequisites for the Al-Baraka ERP system.

---

## 1. Registered Deferred Items

### DEFERRED-SEC-DB-001: Production Database Credential Rotation
- **Status**: DEFERRED
- **Scope**: Production PostgreSQL / Supabase connection strings and database access roles.
- **Target Phase**: Post-Phase 20 (Final Production Release).
- **Rationale**: Local development and non-production staging currently operate under isolated development database credentials (`phase5_acceptance_clean`). Production credential rotation and secret manager integration are scheduled prior to live deployment.

### DEP-XLSX-001: Accepted High Dependency Advisory (SheetJS / xlsx)
- **Status**: ACCEPTED ADVISORY
- **Package**: `xlsx@0.18.5` (via `npm audit`)
- **Advisories**: `GHSA-4r6h-8v6p-xvw6` (Prototype Pollution), `GHSA-5pgg-2g8v-p4x9` (ReDoS)
- **Risk Assessment**: **LOW PRACTICAL EXPOSURE**
- **Mitigation & Safeguards**:
  1. `xlsx` is strictly used for **WRITE-ONLY / EXPORT-ONLY** report generation (`BIExportPrintEngine.ts`).
  2. The application performs **ZERO UNTRUSTED WORKBOOK PARSING OR IMPORTING**.
  3. Formula-injection protection is active across all spreadsheet exports via `sanitizeSpreadsheetValue()` in `src/components/reports/ExportPrintEngine.ts`.

### DEFERRED-CLOUD-STORAGE-001: Supabase Live-Cloud Storage Verification
- **Status**: DEFERRED / BLOCKED ON ENVIRONMENT
- **Scope**: Live Supabase Cloud S3/Storage bucket integration testing.
- **Rationale**: Real live-cloud bucket testing requires an authorized non-production private bucket provisioned in Supabase Cloud. Local storage provider proxy fallback (`src/services/storage/local-storage.ts`) is 100% verified and active for offline / local execution.

### DEFERRED-ESLINT-001: ESLint Baseline Technical Debt
- **Status**: DEFERRED (NON-BLOCKING)
- **Scope**: Pre-existing React / Next.js / CommonJS ESLint warnings in legacy UI and test scripts.
- **Metrics**: 0 Errors across codebase. Baseline debt consists of legacy React hook dependencies, `require()` style imports in root test runners, and unused catch parameters. Zero errors exist in production subscription services.

### DEFERRED-PROD-ACCEPTANCE-001: Final Security Hardening & Acceptance Gate
- **Status**: DEFERRED TO PHASE 20
- **Scope**: Penetration testing, production SSL/TLS termination checks, production WAF rules, and final production database migration execution.
- **Target Phase**: Phase 20 Final Release Gate.

---

## 2. Security & Compliance Statement
- **Hardcoded Secrets / Tokens**: `0` found in source code, migrations, or configurations.
- **Fail-Closed Policy**: All unauthenticated or missing-subscription tenant operations fail closed (`SUBSCRIPTION_MISSING` / `SUBSCRIPTION_INACTIVE`).
- **Production Migration Status**: No production migrations or remote pushes authorized during Phase 5.
