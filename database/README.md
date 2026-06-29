# Al-Barakah ERP - PostgreSQL Database Foundation

This directory contains the PostgreSQL schema definitions, versioned migrations, utility scripts, and automation tasks for managing the enterprise database.

---

## 1. Environment Configuration

To configure the application to run with PostgreSQL, update your `.env` or `.env.local` file in the project root:

```env
# Database Type (postgres is mandatory for production)
DB_TYPE=postgres

# PostgreSQL Connection URL
# Format: postgresql://[user]:[password]@[host]:[port]/[database]
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/erp

# Secret key used for JWT auth tokens signing
JWT_SECRET=erp-web-app-secured-secret-key-PalestinianShekelILS-2026
```

> [!IMPORTANT]
> Starting the application in production (`NODE_ENV=production`) with `DB_TYPE=sqlite` is strictly forbidden by the system configuration guard and will throw a startup compile/runtime error.

---

## 2. Running PostgreSQL Locally

### Option A: Using the Local Sandbox Engine (Recommended for Development)
PostgreSQL is pre-configured to run from the extracted portable binaries inside this workspace.

1. **Initialize the database cluster** (only needed once):
   ```bash
   database/pg_temp/pgsql/bin/initdb.exe -D database/pg_data -U postgres -A trust -E UTF8
   ```

2. **Start the database server**:
   ```bash
   database/pg_temp/pgsql/bin/postgres.exe -D database/pg_data -p 5433
   ```
   *The database will now be active on port `5433`.*

3. **Create the target database**:
   ```bash
   database/pg_temp/pgsql/bin/createdb.exe -h 127.0.0.1 -p 5433 -U postgres erp
   ```

---

## 3. Database Package Scripts

The following commands are registered in `package.json` for database lifecycle automation:

### 1. Run Migrations
Applies DDL schema schemas and seeds default configurations:
```bash
npm run db:migrate
```

### 2. Import SQLite Data
Imports historical data from `erp_new.db` / `erp.db` into PostgreSQL, mapping schemas dynamically and validating row counts:
```bash
npm run db:import-sqlite
```

### 3. Verify Database Integrity
Performs structural sanity checks on database connections, tables, indexes, constraints, audit logs, and invoice sequences:
```bash
npm run db:verify
```

### 4. Create Database Backup
Creates a compressed `.json.gz` export of the database state in the `database/backups` directory:
```bash
npm run db:backup
```

### 5. Restore Database from Backup
Restores the database state from a specified Gzip JSON backup file path:
```bash
npm run db:restore -- C:\path\to\backup_file.json.gz
```
