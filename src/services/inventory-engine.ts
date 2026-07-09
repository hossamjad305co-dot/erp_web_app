import { dbService } from './db';
import { DbService } from './db/db-interface';

export interface StockMovementInput {
  companyId: number;
  productId: number;
  warehouseId?: number; // Warehouse ID
  movementType: 'Purchase' | 'Sale' | 'Sale Return' | 'Purchase Return' | 'Adjustment In' | 'Adjustment Out' | 'Opening Stock' | 'Waste';
  refNo: string;
  quantity: number; // In transaction unit
  unitUsed: string; // Unit description
  costPrice?: number;
  salesPrice?: number;
  notes?: string;
  operator: string;
}

export class InventoryEngine {
  static testFailPoint: string | null = null;

  // Convert quantity in transaction unit to base unit quantity
  static getBaseQuantity(qty: number, conversionFactor: number): number {
    return qty * (conversionFactor || 1.0);
  }

  // Record a stock movement and update product stock levels per warehouse
  static async recordMovement(input: StockMovementInput, txClient?: DbService): Promise<number> {
    const db: DbService = txClient || dbService;
    await db.initialize();

    // 1. Fetch product conversion factor and base details
    const products = await db.query<any>(
      `SELECT base_unit, conversion_factor, current_stock, purchase_price, min_stock_level FROM products WHERE id = ? AND company_id = ?`,
      [input.productId, input.companyId]
    );

    if (products.length === 0) {
      throw new Error(`Product ID ${input.productId} not found.`);
    }

    const product = products[0];
    
    // Determine conversion factor
    let conversionFactor = 1.0;
    if (input.unitUsed !== product.base_unit) {
      conversionFactor = Number(product.conversion_factor || 1.0);
    }

    // Convert to base unit quantity
    const baseQuantity = this.getBaseQuantity(input.quantity, conversionFactor);

    // Calculate actual adjustment (positive for additions, negative for reductions)
    let qtyIn = 0;
    let qtyOut = 0;
    let stockAdjustment = 0;

    const additionTypes = ['Purchase', 'Sale Return', 'Adjustment In', 'Opening Stock'];
    if (additionTypes.includes(input.movementType)) {
      qtyIn = baseQuantity;
      stockAdjustment = baseQuantity;
    } else {
      qtyOut = baseQuantity;
      stockAdjustment = -baseQuantity;
    }

    // Start transaction if not already in one
    if (!txClient) {
      await db.beginTransaction();
    }

    try {
      // 2. Resolve warehouse ID
      let resolvedWarehouseId = input.warehouseId;
      if (!resolvedWarehouseId) {
        const defaultWh = await db.query<any>(
          `SELECT id FROM warehouses WHERE company_id = ? AND is_default = 1 AND is_active = 1`,
          [input.companyId]
        );
        if (defaultWh.length > 0) {
          resolvedWarehouseId = defaultWh[0].id;
        } else {
          const anyWh = await db.query<any>(
            `SELECT id FROM warehouses WHERE company_id = ? AND is_active = 1 LIMIT 1`,
            [input.companyId]
          );
          if (anyWh.length === 0) {
            throw new Error(`No active warehouses found for company ID ${input.companyId}. Please define a warehouse first.`);
          }
          resolvedWarehouseId = anyWh[0].id;
        }
      }

      // 3. Fetch negative stock settings
      const negStockSetting = await db.query<any>(
        `SELECT value FROM settings WHERE name = 'Allow Negative Stock' AND company_id = ?`,
        [input.companyId]
      );
      const allowNegativeStock = negStockSetting.length > 0 && negStockSetting[0].value === 'Yes';

      // 4. Fetch or initialize product_warehouse_stock row
      const pwsRows = await db.query<any>(
        `SELECT id, quantity_on_hand, average_cost FROM product_warehouse_stock 
         WHERE company_id = ? AND product_id = ? AND warehouse_id = ?`,
        [input.companyId, input.productId, resolvedWarehouseId]
      );

      let pwsId: number;
      let currentQtyOnHand = 0.0;
      let currentAverageCost = Number(product.purchase_price || 0.0);

      if (pwsRows.length > 0) {
        pwsId = pwsRows[0].id;
        currentQtyOnHand = parseFloat(pwsRows[0].quantity_on_hand || 0.0);
        currentAverageCost = parseFloat(pwsRows[0].average_cost || 0.0);
      } else {
        // Create new record
        const insertRes = await db.execute(
          `INSERT INTO product_warehouse_stock (company_id, product_id, warehouse_id, quantity_on_hand, average_cost, inventory_value)
           VALUES (?, ?, ?, 0.0, ?, 0.0)`,
          [input.companyId, input.productId, resolvedWarehouseId, currentAverageCost]
        );
        pwsId = insertRes.lastID as number;
      }

      // Check for stock availability under negative stock rules
      const newQtyOnHand = currentQtyOnHand + stockAdjustment;
      if (stockAdjustment < 0 && !allowNegativeStock && newQtyOnHand < 0) {
        throw new Error(`Insufficient stock in selected warehouse. Available: ${currentQtyOnHand}, Requested: ${baseQuantity}`);
      }

      // Calculate moving average cost on additions
      let newAverageCost = currentAverageCost;
      const unitCost = Number(input.costPrice ?? product.purchase_price ?? 0);

      if (stockAdjustment > 0) {
        if (currentQtyOnHand <= 0) {
          newAverageCost = unitCost;
        } else {
          newAverageCost = ((currentQtyOnHand * currentAverageCost) + (baseQuantity * unitCost)) / (currentQtyOnHand + baseQuantity);
        }
      }

      const newInventoryValue = newQtyOnHand * newAverageCost;

      // 5. Insert into inventory_movements
      const moveResult = await db.execute(
        `INSERT INTO inventory_movements (company_id, product_id, warehouse_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by) 
         VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?);`,
        [
          input.companyId,
          input.productId,
          resolvedWarehouseId,
          input.movementType,
          input.refNo,
          baseQuantity,
          input.costPrice || 0,
          input.salesPrice || 0,
          input.notes || '',
          input.operator
        ]
      );

      if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && InventoryEngine.testFailPoint === 'ATOM-005') {
        throw new Error('Test Failure: ATOM-005 after inventory movement creation.');
      }

      // 6. Update product_warehouse_stock
      await db.execute(
        `UPDATE product_warehouse_stock 
         SET quantity_on_hand = ?, average_cost = ?, inventory_value = ?, last_movement_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [newQtyOnHand, newAverageCost, newInventoryValue, pwsId]
      );

      if (process.env.RUNNING_E2E_TESTS === 'true' && process.env.NODE_ENV !== 'production' && InventoryEngine.testFailPoint === 'ATOM-006') {
        throw new Error('Test Failure: ATOM-006 after warehouse stock update.');
      }

      // 7. Update product's global current stock atomically
      const globalStockUpdate = stockAdjustment < 0 && !allowNegativeStock
        ? await db.execute(
            `UPDATE products
             SET current_stock = current_stock + ?
             WHERE id = ? AND company_id = ? AND current_stock + ? >= 0`,
            [stockAdjustment, input.productId, input.companyId, stockAdjustment]
          )
        : await db.execute(
            `UPDATE products
             SET current_stock = current_stock + ?
             WHERE id = ? AND company_id = ?`,
            [stockAdjustment, input.productId, input.companyId]
          );

      if (globalStockUpdate.rowsAffected === 0 && stockAdjustment < 0 && !allowNegativeStock) {
        throw new Error(`Insufficient global stock for product ID ${input.productId}.`);
      }

      if (!txClient) {
        await db.commit();
      }
      return moveResult.lastID as number;
    } catch (err) {
      if (!txClient) {
        await db.rollback();
      }
      throw err;
    }
  }

  // Get live stock level for a product globally
  static async getProductStock(companyId: number, productId: number): Promise<number> {
    await dbService.initialize();
    const rows = await dbService.query<any>(
      `SELECT current_stock FROM products WHERE id = ? AND company_id = ?`,
      [productId, companyId]
    );
    if (rows.length === 0) return 0;
    return Number(rows[0].current_stock || 0);
  }

  // Get live stock level for a product in a specific warehouse
  static async getWarehouseStock(companyId: number, productId: number, warehouseId: number): Promise<number> {
    await dbService.initialize();
    const rows = await dbService.query<any>(
      `SELECT quantity_on_hand FROM product_warehouse_stock 
       WHERE company_id = ? AND product_id = ? AND warehouse_id = ?`,
      [companyId, productId, warehouseId]
    );
    if (rows.length === 0) return 0;
    return Number(rows[0].quantity_on_hand || 0);
  }

  // Check if product is running below minimum threshold globally
  static async checkLowStockAlert(companyId: number, productId: number): Promise<boolean> {
    await dbService.initialize();
    const rows = await dbService.query<any>(
      `SELECT current_stock, min_stock_level FROM products WHERE id = ? AND company_id = ?`,
      [productId, companyId]
    );
    if (rows.length === 0) return false;
    return Number(rows[0].current_stock || 0) <= Number(rows[0].min_stock_level || 0);
  }
}
