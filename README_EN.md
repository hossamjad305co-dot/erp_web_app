# Al-Barakah Accounting & Inventory ERP Web Application

A professional double-entry accounting and warehouse ERP system built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, and a swappable database service interface supporting **SQLite** (local default) and **PostgreSQL/Supabase** (cloud deployment).

---

## 🔑 Default Authentication Credentials
* **Username:** `admin`
* **Password:** `admin123`

---

## ⚙️ Local Development Setup & Execution

Follow these steps to run the application locally on your Windows machine:

1. **Install Project Packages & Dependencies:**
   Ensure Node.js is configured. Execute:
   ```bash
   $env:PATH = "C:\Program Files\nodejs;" + $env:PATH
   & "C:\Program Files\nodejs\npm.cmd" install
   ```

2. **Start the Local Development Web Server:**
   ```bash
   & "C:\Program Files\nodejs\npm.cmd" run dev
   ```

3. **Open the Web Application in Browser:**
   Browse to: [http://localhost:3000](http://localhost:3000)

---

## 📊 Database Schema Summary (21 Tables)
The database, tables structure, and default settings are auto-scaffolded and seeded on first request boot:
1. `companies` - Multi-company profiles.
2. `users` - Secure encrypted operators.
3. `roles` - Access roles.
4. `permissions` - Detailed permission flags matrix.
5. `currencies` - ILS (Israeli New Shekel ₪ base currency) and USD ($ secondary currency).
6. `accounts` - Interactive Chart of Accounts and live balances.
7. `products` - Barcodes, units, safety stock, cost, and sales price fields.
8. `customers` - Credit limit, tax number, and receivables ledger.
9. `suppliers` - Payables ledger, payment terms, and vendor codes.
10. `sales_invoices` - Sales invoicing headers.
11. `sales_invoice_items` - Sales details and lines cost/profit metrics.
12. `purchase_invoices` - Stock acquisitions headers.
13. `purchase_invoice_items` - Itemized purchase costs.
14. `inventory_movements` - Log of stock additions/reductions.
15. `cashbox_transactions` - Receipt/Payment vouchers and cash movement.
16. `expenses` - Operating expenses vouchers (Rent, Salaries, Utilities).
17. `journal_entries` - Balanced general ledger voucher headers.
18. `journal_entry_lines` - Split Debits and Credits ledger transactions.
19. `settings` - Store configurations and VAT rates.
20. `attachments` - Linked files metadata (stored in `public/uploads/`).
21. `user_dashboard_settings` - User-level widget layout cards customizations.

---

## 📁 Key File Locations & Directories
* [db-interface.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/db-interface.ts) - Database abstraction contract.
* [sqlite-service.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/sqlite-service.ts) - SQLite driver implementation.
* [postgres-service.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/postgres-service.ts) - PostgreSQL/Supabase driver implementation.
* [accounting-engine.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/accounting-engine.ts) - Bookkeeping and GL posting coordinator.
* [inventory-engine.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/inventory-engine.ts) - Unit converter and stock levels calculator.
* [report-engine.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/report-engine.ts) - Generates 15 accounting, ledger, and management sheets.
