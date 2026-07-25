import { z } from 'zod';

// HTML escape sanitization
export function sanitizeString(val: string): string {
  if (typeof val !== 'string') return val;
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

const SKIPPED_KEYS = new Set([
  'password', 'password_hash', 'passwordHash', 'confirmPassword',
  'token', 'jwt', 'email', 'url', 'databaseUrl', 'exchangeRate',
  'taxRate', 'rate', 'price', 'amount', 'exchange_rate', 'basicSalary',
  'weeklySalary', 'allowances', 'deductions', 'currentBalance',
  'depreciationMethod', 'finishedProductId', 'productionQuantity'
]);

export function sanitizeInput<T>(input: T): T {
  if (typeof input === 'string') {
    return sanitizeString(input) as unknown as T;
  }
  if (Array.isArray(input)) {
    return input.map(item => sanitizeInput(item)) as unknown as T;
  }
  if (input !== null && typeof input === 'object') {
    const sanitizedObj: any = {};
    for (const key in input) {
      if (Object.prototype.hasOwnProperty.call(input, key)) {
        if (SKIPPED_KEYS.has(key)) {
          sanitizedObj[key] = input[key];
        } else {
          sanitizedObj[key] = sanitizeInput(input[key]);
        }
      }
    }
    return sanitizedObj as T;
  }
  return input;
}

// Schemas
export const LoginSchema = z.object({
  username: z.string().min(1, 'Username is required').max(100),
  password: z.string().min(1, 'Password is required'),
  tenantId: z.string().optional(),
  tenant_id: z.string().optional(),
});

export const DeletedRecordsSchema = z.object({
  action: z.enum(['restore', 'purge']),
  id: z.union([z.number(), z.string()]),
  forceOverride: z.boolean().optional(),
});

export const MaintenanceSchema = z.object({
  action: z.enum(['get-stats', 'vacuum', 'reindex', 'create-backup', 'restore-backup']),
  backupFile: z.string().optional(),
});

// Dynamic validation helper
export function validateSchema<T>(schema: z.Schema<T>, data: unknown): T {
  return schema.parse(data);
}
