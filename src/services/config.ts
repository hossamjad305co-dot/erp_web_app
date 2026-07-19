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

  // 4. Validate ALBARAKA_MAINTENANCE_MODE
  const maintenanceMode = process.env.ALBARAKA_MAINTENANCE_MODE;
  if (isProd) {
    if (maintenanceMode === undefined || maintenanceMode === '') {
      throw new Error(
        'CRITICAL CONFIGURATION ERROR: ALBARAKA_MAINTENANCE_MODE is missing in production. Ensure it is explicitly set to off or full.'
      );
    }
    if (maintenanceMode !== 'off' && maintenanceMode !== 'full') {
      throw new Error(
        `CRITICAL CONFIGURATION ERROR: Invalid ALBARAKA_MAINTENANCE_MODE value "${maintenanceMode}" in production. It must be exactly "off" or "full".`
      );
    }
  } else {
    if (maintenanceMode !== undefined && maintenanceMode !== '' && maintenanceMode !== 'off' && maintenanceMode !== 'full') {
      throw new Error(
        `CRITICAL CONFIGURATION ERROR: Invalid ALBARAKA_MAINTENANCE_MODE value "${maintenanceMode}". It must be exactly "off" or "full".`
      );
    }
  }
}

