// src/services/permission-adapter.ts
// Converts between legacy 'Yes'/'No' permission strings and booleans.

export function legacyToBoolean(val: string | boolean | undefined): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    return val.toLowerCase() === 'yes';
  }
  return false;
}

export function booleanToLegacy(val: boolean): string {
  return val ? 'Yes' : 'No';
}
