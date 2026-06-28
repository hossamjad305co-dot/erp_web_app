# Production Deployment Guide - ERP Web Application

This document provides step-by-step instructions on deploying the ERP Web Application to **Vercel** with a **Supabase PostgreSQL** database.

---

## 🌐 Environment Variables Configuration

In production (e.g., Vercel Dashboard), you must configure the following environment variables:

| Variable Name | Required | Default Value (Dev) | Description |
| :--- | :--- | :--- | :--- |
| `DB_TYPE` | Yes | `sqlite` | Set to `postgres` in production. SQLite is strictly forbidden in production. |
| `DATABASE_URL` | Yes | `erp.db` | The connection string for your PostgreSQL database (starts with `postgresql://` or `postgres://`). |
| `JWT_SECRET` | Yes | N/A | A highly secure, random secret key for signing session tokens. **Do not use the development fallback.** |
| `NODE_ENV` | Yes | `development` | Set to `production` in your hosting dashboard. |

---

## 🚀 Database Setup: Supabase PostgreSQL

1. **Create a Supabase Project:**
   - Log in to [Supabase](https://supabase.com/).
   - Click **New Project**, choose a name, select a secure database password, and set your region.

2. **Retrieve Connection String:**
   - Go to your Supabase Project Dashboard.
   - Navigate to **Project Settings** > **Database**.
   - Copy the **URI** connection string under **Connection string** (ensure you choose the **Transaction** pooler mode (port 6543) or direct connection mode (port 5432) depending on serverless concurrency).
   - The URI should look like: `postgresql://postgres.[username]:[password]@aws-0-[region].pooler.supabase.com:6543/postgres`
   - Swap the password placeholder with the database password you chose during project creation.

3. **Database Auto-Schema Generation & Seeding:**
   - The ERP app uses a dynamic schema synchronization layer. You do **not** need to run manual SQL setup files!
   - On the very first request to any page or API route, the app will connect to Supabase, run the PostgreSQL dialect translator, build all required tables (`companies`, `users`, `roles`, etc.), set up permissions, and create the default admin user:
     - **Username:** `admin`
     - **Password:** `admin123` (Change this password immediately in the Settings Panel!)

---

## 🚀 Frontend Deployment: Vercel

1. **Deploy Repository:**
   - Create a repository on GitHub/GitLab/Bitbucket and push the codebase.
   - Link your repository to your [Vercel](https://vercel.com/) account.
   - Click **Add New** > **Project** and select your repository.

2. **Configure Build Settings:**
   - Vercel automatically detects Next.js configuration. Keep default framework settings.
   - Expand the **Environment Variables** accordion and add the following keys:
     - `DB_TYPE=postgres`
     - `DATABASE_URL=your_supabase_connection_uri`
     - `JWT_SECRET=your_long_random_jwt_secret_string`
     - `NODE_ENV=production`

3. **Deploy:**
   - Click **Deploy**. Vercel will install dependencies, compile TypeScript, run the ESLint checks, build optimized pages, and launch your application.

---

## 🛠 Troubleshooting Production Issues

### 1. Database Connection Failures (SSL Errors)
- **Symptom:** Next.js logs `Failed to connect to PostgreSQL database: self-signed certificate`.
- **Solution:** Our `PostgresDbService` automatically configures SSL connection rules in production with `{ rejectUnauthorized: false }` to support self-signed certificates (such as those used by Supabase/Render/Heroku RDS). Ensure your `NODE_ENV` is set to `production`.

### 2. Startup Fail-Fast Errors
- **Symptom:** Next.js build fails or page crash with `CRITICAL CONFIGURATION ERROR` message.
- **Solution:** This indicates a missing or invalid environment configuration. Check Vercel logs and ensure `DB_TYPE` is set to `postgres` (lowercase) and `DATABASE_URL` starts with `postgresql://` or `postgres://`.

### 3. Session Authentication Expired immediately
- **Symptom:** Users login successfully but immediately get redirected to `/login`.
- **Solution:** Our production authentication relies on secure cookies. Cookies are flagged with `secure: true` (only served over HTTPS). If you are testing production bundles locally on HTTP, secure cookies will be rejected. Always run local staging previews in development mode or configure SSL certificates locally.
