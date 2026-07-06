# Cloud Deployment Guide (VPS, Hostinger, Supabase, Railway)

This ERP web application is production-ready. The database abstraction layer (`DbService`) allows swapping between SQLite (for local development) and PostgreSQL/Supabase (for cloud staging/production) without modifying any application business logic.

---

## 🌐 Environment Variables Configuration

Create a `.env.production` (or `.env.local` for staging) in the project root:

```ini
# Database Type: 'sqlite' or 'postgres'
DB_TYPE=postgres

# Database URL Connection String
# For PostgreSQL/Supabase: postgresql://username:password@hostname:port/database_name
# For SQLite: C:\path\to\erp.db (or leave empty to default to project-root erp.db)
DATABASE_URL=postgresql://postgres:my-secure-password@db.supabase.co:5432/postgres

# JWT Secret Session Key (Change in production!)
JWT_SECRET=my-production-jwt-secured-secret-key-321-ils-palestine

# Node Environment
NODE_ENV=production
```

---

## 🚀 Hosting Deployment Strategies

### 1. Vercel or Supabase (Recommended Serverless Setup)
* **Hosting Frontend:** Deploy the Next.js project on Vercel or Supabase.
* **Database:** Spin up a free PostgreSQL database on Supabase.
* **Environment variables:** Insert `DB_TYPE=postgres`, `DATABASE_URL`, and `JWT_SECRET` in the hosting dashboard settings.
* Vercel will automatically compile the Next.js API Routes and React client bundle.

### 2. VPS Staging (Hostinger VPS, DigitalOcean, or Linode)
For deployment on a Virtual Private Server (Linux Ubuntu):
1. **Install Node.js & PM2:**
   ```bash
   sudo apt update
   sudo apt install nodejs npm
   sudo npm install -g pm2
   ```
2. **Clone and Scaffold:**
   Copy the project folder to the server, configure `.env` file with environment variables.
3. **Build the Production Bundle:**
   ```bash
   npm install
   npm run build
   ```
4. **Launch Application Process via PM2:**
   ```bash
   pm2 start npm --name "erp-web-app" -- run start -- -p 3000
   pm2 save
   pm2 startup
   ```
5. **Nginx Reverse Proxy Config:**
   Configure `/etc/nginx/sites-available/default` to forward incoming traffic from port 80/443 to `http://localhost:3000`.

### 3. Railway / Render / Heroku (Container/PaaS hosting)
* Import the repository to Railway/Render.
* Add your environment variables (`DB_TYPE=postgres`, `DATABASE_URL`, `JWT_SECRET`).
* Railway will automatically detect Next.js project settings, install dependencies, run `npm run build`, and expose it to a public URL.
