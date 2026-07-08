import { DbService } from './db/db-interface';

export type DocumentNumberType =
  | 'POS'
  | 'SAL'
  | 'PUR'
  | 'TBL'
  | 'REC'
  | 'PAY'
  | 'RECADJ'
  | 'PAYADJ'
  | 'EXP'
  | 'TRANS'
  | 'SRET'
  | 'PRET';

type NumberConfig = {
  table: string;
  column: string;
  defaultPrefix: string;
  settingName?: string;
  transactionType?: string;
  globalScope?: boolean;
  prefixSuffix?: string;
  padLength?: number;
};

const CONFIG: Record<DocumentNumberType, NumberConfig> = {
  POS: { table: 'sales_invoices', column: 'invoice_no', defaultPrefix: 'POS-', globalScope: true },
  SAL: { table: 'sales_invoices', column: 'invoice_no', defaultPrefix: 'SAL-', globalScope: true },
  PUR: { table: 'purchase_invoices', column: 'invoice_no', defaultPrefix: 'PUR-', globalScope: true },
  TBL: { table: 'sales_invoices', column: 'invoice_no', defaultPrefix: 'TBL-', globalScope: true },
  REC: {
    table: 'cashbox_transactions',
    column: 'ref_no',
    defaultPrefix: 'REC-',
    settingName: 'Prefix Receipt Voucher',
    transactionType: 'Receipt',
  },
  PAY: {
    table: 'cashbox_transactions',
    column: 'ref_no',
    defaultPrefix: 'PAY-',
    settingName: 'Prefix Payment Voucher',
    transactionType: 'Payment',
  },
  RECADJ: {
    table: 'cashbox_transactions',
    column: 'ref_no',
    defaultPrefix: 'REC-',
    settingName: 'Prefix Receipt Voucher',
    transactionType: 'Receipt',
    prefixSuffix: 'ADJ',
    padLength: 4,
  },
  PAYADJ: {
    table: 'cashbox_transactions',
    column: 'ref_no',
    defaultPrefix: 'PAY-',
    settingName: 'Prefix Payment Voucher',
    transactionType: 'Payment',
    prefixSuffix: 'ADJ',
    padLength: 4,
  },
  EXP: {
    table: 'expenses',
    column: 'voucher_no',
    defaultPrefix: 'EXP-',
    settingName: 'Prefix Expense Voucher',
    globalScope: true,
  },
  TRANS: { table: 'journal_entries', column: 'ref_no', defaultPrefix: 'TRANS-', globalScope: true },
  SRET: { table: 'sales_returns', column: 'return_no', defaultPrefix: 'RET-', globalScope: true },
  PRET: { table: 'purchase_returns', column: 'return_no', defaultPrefix: 'PRET-', globalScope: true },
};

async function resolvePrefix(db: DbService, config: NumberConfig, companyId: number): Promise<string> {
  if (!config.settingName) return config.defaultPrefix;

  const rows = await db.query<{ value: string }>(
    'SELECT value FROM settings WHERE name = ? AND company_id = ?',
    [config.settingName, companyId]
  );

  const basePrefix = rows.length > 0 && rows[0].value ? rows[0].value : config.defaultPrefix;
  return `${basePrefix}${config.prefixSuffix || ''}`;
}

export async function getNextDocumentNumber(
  db: DbService,
  companyId: number,
  type: DocumentNumberType
): Promise<string> {
  const config = CONFIG[type];
  const prefix = await resolvePrefix(db, config, companyId);
  const lockScope = config.globalScope ? 'global' : String(companyId);

  await db.query('SELECT pg_advisory_xact_lock(hashtext(?));', [
    `document-number:${type}:${lockScope}:${prefix}`,
  ]);

  const where: string[] = [`${config.column} LIKE ?`];
  const params: any[] = [`${prefix}%`];

  if (!config.globalScope) {
    where.push('company_id = ?');
    params.push(companyId);
  }

  if (config.transactionType) {
    where.push('transaction_type = ?');
    params.push(config.transactionType);
  }

  const rows = await db.query<Record<string, string>>(
    `SELECT ${config.column} AS ref
     FROM ${config.table}
     WHERE ${where.join(' AND ')}
     ORDER BY ${config.column} DESC
     LIMIT 1`,
    params
  );

  let nextNum = 1;
  if (rows.length > 0) {
    const parsed = parseInt(String(rows[0].ref).substring(prefix.length), 10);
    if (!Number.isNaN(parsed)) {
      nextNum = parsed + 1;
    }
  }

  return `${prefix}${String(nextNum).padStart(config.padLength ?? 6, '0')}`;
}
