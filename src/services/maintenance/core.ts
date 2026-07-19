// C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/maintenance/core.ts

export type MaintenanceState = 'off' | 'full';

export class MaintenanceModeError extends Error {
  public readonly code = 'MAINTENANCE_MODE';
  public readonly status = 503;
  public readonly retryAfter = '120';
  public readonly messageAr = 'برنامج البركة المحاسبي قيد الصيانة المؤقتة. نجري حاليًا تحديثًا آمنًا للنظام. لا يمكن تنفيذ العمليات أو حفظ التغييرات خلال هذه الفترة. يرجى المحاولة مرة أخرى بعد وقت قصير.';
  public readonly messageEn = 'Al-Baraka Accounting System is temporarily under maintenance. We are currently performing a secure system update. Operations cannot be executed and changes cannot be saved during this period. Please try again shortly.';

  constructor() {
    super('MAINTENANCE_MODE_ACTIVE');
    this.name = 'MaintenanceModeError';
    Object.setPrototypeOf(this, MaintenanceModeError.prototype);
  }
}

export function getMaintenanceState(): MaintenanceState {
  const envVal = process.env.ALBARAKA_MAINTENANCE_MODE;
  
  if (envVal === undefined || envVal === '') {
    if (process.env.NODE_ENV === 'production') {
      return 'full';
    }
    return 'off';
  }

  const trimmed = envVal.trim().toLowerCase();
  if (trimmed === 'off') {
    return 'off';
  }
  if (trimmed === 'full') {
    return 'full';
  }

  // Fail closed for any invalid configuration
  return 'full';
}

export function isFullMaintenance(): boolean {
  return getMaintenanceState() === 'full';
}

export function assertApplicationWritesAllowed(): void {
  if (isFullMaintenance()) {
    throw new MaintenanceModeError();
  }
}
