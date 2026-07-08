const { Client } = require('pg');
require('dotenv').config();

let connectionString = process.env.DATABASE_URL;
const hasSslParam = connectionString.includes('sslmode') || connectionString.includes('sslcert') || connectionString.includes('sslkey') || connectionString.includes('sslrootcert');
if (hasSslParam) {
  connectionString = connectionString.replace(/([?&])(sslmode|sslcert|sslkey|sslrootcert)=[^&]*/g, '').replace(/\?&/g, '?').replace(/\?$/g, '');
}

async function main() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });
  await client.connect();

  console.log('=== Opening Stock Audit Preview ===');

  const productsRes = await client.query(`
    SELECT id, code, name_ar, name_en, current_stock::numeric as current_stock, purchase_price::numeric as cost 
    FROM products 
    WHERE deleted_at IS NULL 
    ORDER BY id
  `);

  const auditReport = [];
  let totalStockValuation = 0;
  let missingMovementsCount = 0;

  for (const product of productsRes.rows) {
    const movementsRes = await client.query(`
      SELECT COUNT(*) as count 
      FROM inventory_movements 
      WHERE product_id = $1 AND movement_type = 'Opening Stock' AND deleted_at IS NULL
    `, [product.id]);

    const count = parseInt(movementsRes.rows[0].count, 10);
    const hasOpeningMovement = count > 0;
    
    if (!hasOpeningMovement) {
      missingMovementsCount++;
    }

    const currentStock = parseFloat(product.current_stock || 0);
    const cost = parseFloat(product.cost || 0);
    totalStockValuation += currentStock * cost;

    auditReport.push({
      product_id: product.id,
      code: product.code,
      name: product.name_ar,
      current_stock: currentStock,
      cost: cost,
      default_warehouse: 'WH-MAIN', // Proposed default warehouse code
      has_opening_movement: hasOpeningMovement ? 'YES' : 'NO'
    });
  }

  console.table(auditReport);
  console.log(`Total Products Inspected: ${productsRes.rows.length}`);
  console.log(`Products Missing Opening Movements: ${missingMovementsCount}`);
  console.log(`Total Stock Valuation (ILS): ${totalStockValuation.toFixed(2)}`);

  await client.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
