import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser, withContext } from '@/services/api-guard';
import { getDb } from '@/services/db';

export async function GET(req: NextRequest) { return withContext(req, (context) => GET_handler(req, context)); }
async function GET_handler(req: NextRequest, context: any) {
  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: 'Unauthorized / غير مصرح بالدخول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const productId = searchParams.get('productId');
    const refNo = searchParams.get('refNo');

    const db = await getDb();

    if (refNo) {
      const movements = await db.query<any>(
        `SELECT im.*, p.name_ar, p.name_en, p.code as product_code
         FROM inventory_movements im
         JOIN products p ON im.product_id = p.id
         WHERE im.ref_no = ? AND im.company_id = ?
         ORDER BY im.id DESC`,
        [refNo, user.companyId]
      );
      return NextResponse.json({ movements });
    }

    if (!productId) {
      return NextResponse.json({ message: 'Product ID is required. / معرف الصنف مطلوب' }, { status: 400 });
    }

    // 1. Fetch Product basic info
    const warehouseId = searchParams.get('warehouseId');
    let productQuery = `
      SELECT id, code, barcode, name_ar, name_en, current_stock, purchase_price, retail_price, base_unit 
      FROM products 
      WHERE id = ? AND company_id = ?
    `;
    let productParams = [Number(productId), user.companyId];

    if (warehouseId) {
      productQuery = `
        SELECT p.id, p.code, p.barcode, p.name_ar, p.name_en, 
               COALESCE(pws.quantity_on_hand, 0) as current_stock, 
               COALESCE(pws.average_cost, p.purchase_price) as purchase_price, 
               p.retail_price, p.base_unit 
        FROM products p 
        LEFT JOIN product_warehouse_stock pws ON pws.product_id = p.id AND pws.warehouse_id = ?
        WHERE p.id = ? AND p.company_id = ?
      `;
      productParams = [Number(warehouseId), Number(productId), user.companyId];
    }
    
    const productRows = await db.query<any>(productQuery, productParams);

    if (productRows.length === 0) {
      return NextResponse.json({ message: 'Product not found / المنتج غير موجود' }, { status: 404 });
    }

    const product = productRows[0];

    // Fetch last purchase price, last sale price, and average cost (filtered by warehouse if provided)
    let lastPurchaseQuery = `
      SELECT cost_price FROM inventory_movements 
      WHERE product_id = ? AND company_id = ? AND movement_type = 'Purchase' 
    `;
    let lastPurchaseParams = [Number(productId), user.companyId];
    if (warehouseId) {
      lastPurchaseQuery += ` AND warehouse_id = ?`;
      lastPurchaseParams.push(Number(warehouseId));
    }
    lastPurchaseQuery += ` ORDER BY movement_date DESC, id DESC LIMIT 1`;
    const lastPurchaseRows = await db.query<any>(lastPurchaseQuery, lastPurchaseParams);
    const lastPurchasePrice = lastPurchaseRows.length > 0 ? lastPurchaseRows[0].cost_price : product.purchase_price;

    let lastSaleQuery = `
      SELECT sales_price FROM inventory_movements 
      WHERE product_id = ? AND company_id = ? AND movement_type = 'Sale' 
    `;
    let lastSaleParams = [Number(productId), user.companyId];
    if (warehouseId) {
      lastSaleQuery += ` AND warehouse_id = ?`;
      lastSaleParams.push(Number(warehouseId));
    }
    lastSaleQuery += ` ORDER BY movement_date DESC, id DESC LIMIT 1`;
    const lastSaleRows = await db.query<any>(lastSaleQuery, lastSaleParams);
    const lastSalePrice = lastSaleRows.length > 0 ? lastSaleRows[0].sales_price : product.retail_price;

    let avgCostQuery = `
      SELECT AVG(cost_price) as avg_cost FROM inventory_movements 
      WHERE product_id = ? AND company_id = ? AND (movement_type = 'Purchase' OR movement_type = 'Opening Stock')
    `;
    let avgCostParams = [Number(productId), user.companyId];
    if (warehouseId) {
      avgCostQuery += ` AND warehouse_id = ?`;
      avgCostParams.push(Number(warehouseId));
    }
    const avgCostRows = await db.query<any>(avgCostQuery, avgCostParams);
    const averageCost = (avgCostRows.length > 0 && avgCostRows[0].avg_cost !== null) ? avgCostRows[0].avg_cost : product.purchase_price;

    product.last_purchase_price = lastPurchasePrice;
    product.last_sale_price = lastSalePrice;
    product.average_cost = averageCost;
    product.inventory_value = product.current_stock * averageCost;

    // 2. Fetch inventory movements
    // Left-join with invoices, partners, and warehouses
    let movementsQuery = `
      SELECT 
        im.id,
        im.movement_type,
        im.ref_no,
        im.movement_date,
        im.quantity,
        im.cost_price,
        im.sales_price,
        im.notes,
        im.created_by,
        w.warehouse_code,
        w.warehouse_name_ar,
        w.warehouse_name_en,
        CASE 
          WHEN im.movement_type = 'Sale' THEN c.name
          WHEN im.movement_type = 'Purchase' THEN s.name
          ELSE NULL
        END as partner_name
       FROM inventory_movements im
       LEFT JOIN sales_invoices si ON si.invoice_no = im.ref_no AND si.company_id = im.company_id
       LEFT JOIN customers c ON si.customer_id = c.id
       LEFT JOIN purchase_invoices pi ON pi.invoice_no = im.ref_no AND pi.company_id = im.company_id
       LEFT JOIN suppliers s ON pi.supplier_id = s.id
       LEFT JOIN warehouses w ON im.warehouse_id = w.id
       WHERE im.product_id = ? AND im.company_id = ?
    `;
    const movementsParams = [Number(productId), user.companyId];

    if (warehouseId) {
      movementsQuery += ` AND im.warehouse_id = ?`;
      movementsParams.push(Number(warehouseId));
    }

    movementsQuery += ` ORDER BY im.movement_date DESC, im.id DESC`;

    const movements = await db.query<any>(movementsQuery, movementsParams);

    // 3. Customer analysis (who bought this product)
    const customerAnalysis = await db.query<any>(
      `SELECT 
        c.name as customer_name,
        SUM(im.quantity) as total_qty,
        SUM(im.quantity * im.sales_price) as total_value,
        SUM(im.quantity * (im.sales_price - im.cost_price)) as total_profit,
        MAX(im.movement_date) as last_sold_date
       FROM inventory_movements im
       JOIN sales_invoices si ON si.invoice_no = im.ref_no AND si.company_id = im.company_id
       JOIN customers c ON si.customer_id = c.id
       WHERE im.product_id = ? AND im.company_id = ? AND im.movement_type = 'Sale'
       GROUP BY c.id
       ORDER BY total_qty DESC`,
      [Number(productId), user.companyId]
    );

    // 4. Supplier analysis (who supplied this product)
    const supplierAnalysis = await db.query<any>(
      `SELECT 
        s.name as supplier_name,
        SUM(im.quantity) as total_qty,
        SUM(im.quantity * im.cost_price) as total_value,
        MAX(im.movement_date) as last_purchased_date,
        AVG(im.cost_price) as avg_purchased_price
       FROM inventory_movements im
       JOIN purchase_invoices pi ON pi.invoice_no = im.ref_no AND pi.company_id = im.company_id
       JOIN suppliers s ON pi.supplier_id = s.id
       WHERE im.product_id = ? AND im.company_id = ? AND im.movement_type = 'Purchase'
       GROUP BY s.id
       ORDER BY total_qty DESC`,
      [Number(productId), user.companyId]
    );

    // Fetch warehouse-specific stock breakdown
    const warehouseStock = await db.query<any>(
      `SELECT w.id as warehouse_id, w.warehouse_code, w.warehouse_name_ar, w.warehouse_name_en,
              COALESCE(pws.quantity_on_hand, 0) as quantity_on_hand
       FROM warehouses w
       LEFT JOIN product_warehouse_stock pws ON pws.warehouse_id = w.id AND pws.product_id = ?
       WHERE w.company_id = ? AND w.is_active = 1
       ORDER BY w.warehouse_code ASC`,
      [Number(productId), user.companyId]
    );

    return NextResponse.json({
      product,
      movements,
      customerAnalysis,
      supplierAnalysis,
      warehouseStock
    });

  } catch (err) {
    console.error('API Error in products/movements/route.ts:', err);
    return NextResponse.json(
      { message: 'An unexpected server error occurred. / حدث خطأ داخلي غير متوقع في الخادم.' },
      { status: 500 }
    );
  }
}
