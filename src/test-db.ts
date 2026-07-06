import dotenv from 'dotenv';
dotenv.config();
import { PostgresDbService } from './services/db/postgres-service';

async function main() {
  const db = new PostgresDbService();
  await db.initialize();
  try {
    console.log('Querying database...');
    const rows = await db.query(
      `SELECT id, code, barcode, name_ar, name_en FROM products WHERE company_id = ? LIMIT ? OFFSET ?`,
      [1, 10, 0]
    );
    console.log('SUCCESS, fetched count:', rows.length);
  } catch (err) {
    console.error('FAILED with error:', err);
  } finally {
    process.exit(0);
  }
}
main();
