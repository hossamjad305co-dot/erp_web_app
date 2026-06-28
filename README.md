# Advanced localized ERP Web Application

A localized Enterprise Resource Planning (ERP) Web Application built with Next.js App Router (Turbopack), TailwindCSS v4, and React 19. It features double-entry bookkeeping, multi-currency support (ILS/USD/JOD), advanced inventory traceability (batches, expiries, waste), employee payroll with advances, fixed asset management (depreciation schedules), an integrated recycle bin with audit logs, and automated notifications.

---

## Features

- **Double-Entry Accounting:** Automated general ledger entries for invoicing, returns, and cash/expense transactions.
- **Bilingual Support:** Full Right-to-Left (RTL) Arabic and Left-to-Right (LTR) English interfaces.
- **Inventory Management:** Product catalog, stock tracking, and automated stock cards with full movement traceability.
- **Sales & Purchase Invoices:** Credit/cash billing, VAT calculation (default 16%), returns processing, and automated ledger postings.
- **Cashbox & Expenses:** Multi-currency cashbox transactions and expense tracking.
- **Human Resources & Payroll:** Employee profiles, salary advance requests, and net payroll calculations.
- **Fixed Asset Management:** Purchase registry, asset accounts, contra-asset accumulation, and depreciation schedules.
- **Security & Recycle Bin:** Soft-deletes across all data records, user authorization permission checks, and audit trails.

---

## 🛠 Tech Stack

- **Core Framework:** Next.js 16.2.9 (App Router)
- **UI Logic:** React 19.2.4
- **Database Engine:** Dual-driver layer supporting SQLite (Local Development) & PostgreSQL/Supabase (Production)
- **Styling:** TailwindCSS v4 + Vanilla CSS Design tokens
- **Auth:** HTTP-Only Lax Secure JWT Sessions + Bcrypt hashing

---

## 🔒 Configuration & Environment Variables

Create a `.env` or `.env.local` file in the project root:

```env
# Database Type: 'postgres' or 'sqlite'
DB_TYPE=sqlite

# Database Connection:
# For SQLite (Local dev): Path to db file (e.g., erp.db)
# For PostgreSQL (Production): postgresql://user:password@host:port/database
DATABASE_URL=erp.db

# JWT Secret Session Key (Mandatory, must be a secure key in production)
JWT_SECRET=your_secure_jwt_secret_here

# Environment Type: 'development' or 'production'
NODE_ENV=development
```

---

## 🚀 Getting Started

### 1. Installation

Install project dependencies:
```bash
npm install
```

### 2. Development Setup

Start the dev server (defaults to SQLite local storage):
```bash
npm run dev
```

The database tables will automatically create and seed with default demo records (Company, Chart of Accounts, Admin User `admin` / `admin123`) on your first request.

### 3. Production Build

Verify linting and build optimization:
```bash
npm run lint
npm run build
npm start
```

---

## 📄 Database Portability Architecture

The application implements a unique `DbService` interface that dynamically routes queries through either `SqliteDbService` or `PostgresDbService` based on the value of `DB_TYPE`.
- SQL queries are dynamically translated using a custom dialect converter in `PostgresDbService` to translate SQLite syntax (such as `AUTOINCREMENT`, `DATETIME`, and `strftime`) to standard PostgreSQL/Supabase SQL.
- Primary key sequence values are dynamically synchronized after database restores to ensure no conflicts occur during normal operation.
