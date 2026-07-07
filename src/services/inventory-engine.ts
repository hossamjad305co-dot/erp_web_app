import { dbService } from './db';
import { DbService } from './db/db-interface';

export interface StockMovementInput {
  companyId: number;
  productId: number;
  movementType: 'Purchase' | 'Sale' | 'Sale Return' | 'Purchase Return' | 'Adjustment In' | 'Adjustment Out' | 'Opening Stock';
  refNo: string;
  quantity: number; // In transaction unit
  unitUsed: string; // Unit description
  costPrice?: number;
  salesPrice?: number;
  notes?: string;
  operator: string;
}

export class InventoryEngine {
  // Convert quantity in transaction unit to base unit quantity
  static getBaseQuantity(qty: number, conversionFactor: number): number {
    return qty * (conversionFactor || 1.0);
  }

  // Record a stock movement and update product stock levels
  static async recordMovement(input: StockMovementInput, txClient?: DbService): Promise<number> {
    const db: DbService = txClient || dbService;
    await db.initialize();

    // 1. Fetch product conversion factor
    const products = await db.query<any>(
      `SELECT base_unit, conversion_factor, current_stock, min_stock_level FROM products WHERE id = ? AND company_id = ?`,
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

    // Start transaction
    if (!txClient) {
      await db.beginTransaction();
    }

    try {
      // 2. Insert into inventory_movements
      const moveResult = await db.execute(
        `INSERT INTO inventory_movements (company_id, product_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by) 
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?);`,
        [
          input.companyId,
          input.productId,
          input.movementType,
          input.refNo,
          qtyIn > 0 ? qtyIn : qtyOut, // log positive quantity in movement log
          input.costPrice || 0,
          input.salesPrice || 0,
          input.notes || '',
          input.operator
        ]
      );

      // 3. Update product's current stock atomically to avoid lost updates.
      const stockUpdate = stockAdjustment < 0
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

      if (stockUpdate.rowsAffected === 0) {
        throw new Error(`Insufficient stock for product ID ${input.productId}.`);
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

  // Get live stock level for a product
  static async getProductStock(companyId: number, productId: number): Promise<number> {
    await dbService.initialize();
    const rows = await dbService.query<any>(
      `SELECT current_stock FROM products WHERE id = ? AND company_id = ?`,
      [productId, companyId]
    );
    if (rows.length === 0) return 0;
    return Number(rows[0].current_stock || 0);
  }

  // Check if product is running below minimum threshold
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
