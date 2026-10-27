# Al-Barakah ERP | Professional Accounting & Inventory Web Platform

[![Live Demo](https://img.shields.io/badge/Demo-Live_on_Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://erp-web-app-8jyb.vercel.app/)
[![Next.js](https://img.shields.io/badge/Next.js-16_(App_Router)-black?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Database](https://img.shields.io/badge/Database-SQLite_%7C_PostgreSQL-336791?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)

A full-fledged, double-entry accounting and warehouse inventory enterprise web application built for businesses and financial operations. Designed with modern aesthetics, Arabic RTL native support (Cairo typography), dual-currency operations, and high-performance financial ledger mechanics.

🌐 **Live Deployment**: [https://erp-web-app-8jyb.vercel.app/](https://erp-web-app-8jyb.vercel.app/)

---

## ⚡ Default Demo Credentials

| Role | Username | Password | Access Level |
| :--- | :---: | :---: | :--- |
| **Super Admin** | `admin` | `admin123` | Full access across all companies, ledgers & system settings |

---

## 🚀 Key Features & Modules

### 1. General Ledger & Double-Entry Accounting
* **Interactive Chart of Accounts (COA)**: Hierarchical account tree with real-time balance calculations.
* **Balanced Journal Entries**: Multi-line split debit and credit entries with strict mathematical equality enforcement.
* **Receipt & Payment Vouchers**: Direct cashbox and bank movement tracking.
* **Operational Expenses**: Granular categorization (Salaries, Rent, Utilities, Maintenance).

### 2. Warehouse & Inventory Management
* **Smart Product Catalog**: Barcode management, unit conversions (Carton / Box / Piece), and low-stock reorder alerts.
* **Invoicing System**: Automated cost & profit calculations for Sales and Purchase Invoices.
* **Inventory Movements Audit**: Complete audit trail of all warehouse additions, deductions, and transfers.

### 3. Financial Reporting Engine (15+ Statements)
* Comprehensive real-time generation of:
  * **Balance Sheet (قائمة المركز المالي)**
  * **Income Statement / P&L (قائمة الأرباح والخسائر)**
  * **Trial Balance (ميزان المراجعة)**
  * **Customer & Vendor Aging Statements (أعمار الديون والذمم)**
  * **Tax / VAT Declarations (إقرارات ضريبة القيمة المضافة)**
* Server-side PDF export and printing engine powered by Puppeteer.

### 4. Enterprise Architecture & Flexibility
* **Swappable Database Layer**: Standard contract interface (`db-interface.ts`) seamlessly switching between **SQLite** (local development/offline) and **PostgreSQL / Supabase** (cloud production).
* **Multi-Currency Engine**: Dual ILS (₪ Israeli Shekel) and USD ($) support with configurable conversion rates.
* **Multi-Company Support**: Complete company-level data isolation and role-based permissions matrix.

---

## 🛠️ Database Schema Summary (21 Tables)

The system automatically initializes and seeds all required structures upon first launch:

```text
├── Organization & Security: companies, users, roles, permissions, user_dashboard_settings
├── Accounting & Finance:   currencies, accounts, journal_entries, journal_entry_lines, cashbox_transactions, expenses
├── Catalog & Inventory:    products, inventory_movements, attachments
├── Commercial Operations:  customers, suppliers, sales_invoices, sales_invoice_items, purchase_invoices, purchase_invoice_items
└── System & Config:        settings
```

---

## 💻 Local Development Setup

### Prerequisites
* **Node.js**: 20+ & npm

### Installation & Run
```bash
# 1. Clone the repository
git clone https://github.com/hossamjad305co-dot/erp_web_app.git
cd erp_web_app

# 2. Install dependencies
npm install

# 3. Start local development server
npm run dev
```

Open your browser and navigate to `http://localhost:3000`.

---

## 🌐 Production Deployment

The project is pre-configured for seamless zero-config deployment on **Vercel** (`vercel.json`) with automated PostgreSQL connection pooling.

```bash
# Production build
npm run build
```

---

## 📄 Documentation

* [README_AR.md](README_AR.md) - الدليل الكامل والتوثيق المفصل باللغة العربية.
* [README_EN.md](README_EN.md) - Extended technical reference in English.
