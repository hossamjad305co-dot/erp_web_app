import dotenv from 'dotenv';
dotenv.config();
import { PostgresDbService } from './services/db/postgres-service';

async function main() {
  const db = new PostgresDbService();
  await db.initialize();
  try {
    const rows = await db.query(
      `SELECT id, code, barcode, name_ar, name_en FROM products WHERE company_id = ? AND (LOWER(code) LIKE LOWER(?) OR LOWER(barcode) LIKE LOWER(?) OR LOWER(name_ar) LIKE LOWER(?) OR LOWER(name_en) LIKE LOWER(?)) LIMIT ? OFFSET ?`,
      [1, '%nonexistent%', '%nonexistent%', '%nonexistent%', '%nonexistent%', 1, 0]
    );
    console.log('Search rows for nonexistent:', rows);
  } catch (err) {
    console.error('FAILED with error:', err);
  } finally {
    process.exit(0);
  }
}
main();
