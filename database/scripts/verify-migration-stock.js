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

  console.log('=== Post-Migration Stock Consistency Audit ===');

  let passed = true;

  // 1. Check total product_warehouse_stock per product matches products.current_stock
  const stockComparison = await client.query(`
    SELECT p.id as product_id, p.code, p.name_ar, 
           p.current_stock::numeric as prod_stock, 
           COALESCE(SUM(pws.quantity_on_hand), 0)::numeric as pws_stock
    FROM products p
    LEFT JOIN product_warehouse_stock pws ON p.id = pws.product_id
    WHERE p.deleted_at IS NULL
    GROUP BY p.id, p.code, p.name_ar, p.current_stock
    ORDER BY p.id
  `);

  console.log('\n--- 1. Warehouse Stock vs Product Stock Level ---');
  for (const row of stockComparison.rows) {
    const isMatch = Math.abs(parseFloat(row.prod_stock) - parseFloat(row.pws_stock)) < 0.000001;
    console.log(`Product ${row.code} (${row.name_ar}): Product Stock = ${row.prod_stock}, Warehouse Sum = ${row.pws_stock} -> ${isMatch ? 'OK' : 'MISMATCH!'}`);
    if (!isMatch) passed = false;
  }

  // 2. Check for duplicate opening stock movements
  const dupOpening = await client.query(`
    SELECT product_id, COUNT(*) as cnt 
    FROM inventory_movements 
    WHERE movement_type = 'Opening Stock' AND deleted_at IS NULL
    GROUP BY product_id 
    HAVING COUNT(*) > 1
  `);

  console.log('\n--- 2. Duplicate Opening Movements ---');
  if (dupOpening.rows.length === 0) {
    console.log('OK: No duplicate opening stock movements found.');
  } else {
    console.log('FAIL: Duplicate opening movements found:', dupOpening.rows);
    passed = false;
  }

  // 3. Check for inventory movements missing warehouse_id
  const missingWarehouse = await client.query(`
    SELECT COUNT(*) as count 
    FROM inventory_movements 
    WHERE warehouse_id IS NULL AND deleted_at IS NULL
  `);

  console.log('\n--- 3. Movements Missing Warehouse ID ---');
  const missingCount = parseInt(missingWarehouse.rows[0].count, 10);
  console.log(`Movements with NULL warehouse_id: ${missingCount} -> ${missingCount === 0 ? 'OK' : 'FAIL!'}`);
  if (missingCount > 0) passed = false;

  // 4. Verify that movement sum per product and warehouse matches quantity_on_hand in product_warehouse_stock
  const mvtComparison = await client.query(`
    WITH mvt_sums AS (
      SELECT product_id, warehouse_id,
             SUM(
               CASE 
                 WHEN movement_type IN ('Purchase', 'Sale Return', 'Adjustment In', 'Opening Stock') THEN quantity
                 WHEN movement_type IN ('Sale', 'Purchase Return', 'Adjustment Out', 'Inventory Loss', 'Waste') THEN -quantity
                 ELSE 0.0
               END
             ) as mvt_qty
      FROM inventory_movements
      WHERE deleted_at IS NULL
      GROUP BY product_id, warehouse_id
    )
    SELECT pws.product_id, pws.warehouse_id, p.code, w.warehouse_code,
           pws.quantity_on_hand::numeric as pws_qty,
           COALESCE(m.mvt_qty, 0)::numeric as mvt_qty
    FROM product_warehouse_stock pws
    JOIN products p ON pws.product_id = p.id
    JOIN warehouses w ON pws.warehouse_id = w.id
    LEFT JOIN mvt_sums m ON pws.product_id = m.product_id AND pws.warehouse_id = m.warehouse_id
  `);

  console.log('\n--- 4. Warehouse Stock vs Movements Sum ---');
  for (const row of mvtComparison.rows) {
    const isMatch = Math.abs(parseFloat(row.pws_qty) - parseFloat(row.mvt_qty)) < 0.000001;
    console.log(`WH: ${row.warehouse_code}, Product: ${row.code} -> Stock = ${row.pws_qty}, Movements Sum = ${row.mvt_qty} -> ${isMatch ? 'OK' : 'MISMATCH!'}`);
    if (!isMatch) passed = false;
  }

  console.log(`\n=== OVERALL RESULT: ${passed ? 'PASSED' : 'FAILED'} ===`);

  await client.end();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
