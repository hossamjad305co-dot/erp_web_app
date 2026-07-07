/**
 * Application configuration validation.
 * Called once at server startup via instrumentation.ts to catch misconfiguration early.
 */
export function validateConfig(): void {
  const isProd = process.env.NODE_ENV === 'production';
  const dbType = process.env.DB_TYPE;

  // 1. Validate DB_TYPE presence and value
  if (!dbType) {
    throw new Error(
      'CRITICAL CONFIGURATION ERROR: DB_TYPE environment variable is missing. ' +
      'Set DB_TYPE=postgres. SQLite is not available as a runtime database.'
    );
  } else if (dbType !== 'postgres') {
    throw new Error(
      `CRITICAL CONFIGURATION ERROR: Invalid DB_TYPE "${dbType}". Supported value is "postgres".`
    );
  }

  // 2. Validate DATABASE_URL
  const databaseUrl = process.env.DATABASE_URL;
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

  // 3. Validate JWT_SECRET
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
}
