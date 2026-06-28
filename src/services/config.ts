export function validateConfig() {
  const isProd = process.env.NODE_ENV === 'production';
  const dbType = process.env.DB_TYPE;

  // 1. Validate DB_TYPE presence and value
  if (!dbType) {
    if (isProd) {
      throw new Error(
        'CRITICAL CONFIGURATION ERROR: DB_TYPE environment variable is missing. ' +
        'In production, DB_TYPE must be set to "postgres". SQLite is not allowed in production.'
      );
    }
    // In development, default to sqlite
    process.env.DB_TYPE = 'sqlite';
  } else if (dbType !== 'postgres' && dbType !== 'sqlite') {
    throw new Error(
      `CRITICAL CONFIGURATION ERROR: Invalid DB_TYPE "${dbType}". Supported values are "postgres" or "sqlite".`
    );
  }

  // 2. Prevent SQLite in production
  if (isProd && process.env.DB_TYPE === 'sqlite') {
    throw new Error(
      'CRITICAL CONFIGURATION ERROR: SQLite cannot be used in production. ' +
      'Production MUST use PostgreSQL (set DB_TYPE=postgres).'
    );
  }

  // 3. Validate DATABASE_URL when DB_TYPE is postgres
  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.DB_TYPE === 'postgres') {
    if (!databaseUrl) {
      throw new Error(
        'CRITICAL CONFIGURATION ERROR: DATABASE_URL environment variable is missing but DB_TYPE is set to "postgres".'
      );
    }
    if (!databaseUrl.startsWith('postgresql://') && !databaseUrl.startsWith('postgres://')) {
      throw new Error(
        `CRITICAL CONFIGURATION ERROR: DATABASE_URL "${databaseUrl}" is invalid. It must start with "postgresql://" or "postgres://".`
      );
    }
  }

  // 4. Validate JWT_SECRET
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    throw new Error(
      'CRITICAL CONFIGURATION ERROR: JWT_SECRET environment variable is missing.'
    );
  }

  const defaultFallback = 'erp-web-app-secured-secret-key- PalestinianShekelILS-2026';
  if (isProd && jwtSecret === defaultFallback) {
    throw new Error(
      'CRITICAL CONFIGURATION ERROR: JWT_SECRET cannot use the default fallback secret in production.'
    );
  }

  // 5. Validate NODE_ENV
  const nodeEnv = process.env.NODE_ENV;
  if (!nodeEnv) {
    throw new Error(
      'CRITICAL CONFIGURATION ERROR: NODE_ENV environment variable is missing.'
    );
  }
}
