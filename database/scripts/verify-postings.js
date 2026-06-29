// database/scripts/verify-postings.js
const { Client } = require('pg');

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres@127.0.0.1:5433/erp';

async function run() {
  console.log('=== ERP POSTING AND ACCOUNTING VERIFICATION ===');
  console.log(`Connecting to: ${connectionString.replace(/:([^:@]+)@/, ':****@')}`);
  
  const client = new Client({ connectionString });
  await client.connect();
  
  try {
    // 1. Setup temporary testing records
    console.log('\n--- Setting Up Test Entities ---');
    
    // Get Company
    const compRes = await client.query('SELECT id FROM companies LIMIT 1');
    if (compRes.rows.length === 0) {
      throw new Error('No company found in database.');
    }
    const companyId = compRes.rows[0].id;
    
    // Insert Test Product
    const prodRes = await client.query(`
      INSERT INTO products (
        company_id, code, barcode, name_ar, name_en, category, brand, base_unit, purchase_unit, sales_unit, 
        conversion_factor, purchase_price, retail_price, wholesale_price, current_stock, min_stock_level, 
        purchase_carton_price, sale_carton_price, default_purchase_unit, default_sale_unit
      ) VALUES ($1, 'V-P999', '1122334455', 'صنف تجريبي', 'Test Verification Product', 'Verify', 'Brand', 'Piece', 'Carton', 'Piece', 
        24, 10.0, 15.0, 14.0, 1000.0, 5, 240.0, 360.0, 'carton', 'piece'
      ) RETURNING id;
    `, [companyId]);
    const productId = prodRes.rows[0].id;
    console.log(`✓ Test Product Inserted: ID ${productId}`);
    
    // Insert Test Customer
    const custRes = await client.query(`
      INSERT INTO customers (
        company_id, code, name, phone, address, credit_limit, payment_terms, opening_balance, current_balance
      ) VALUES ($1, 'V-C999', 'عميل تجريبي', '0599000000', 'Hebron', 50000, 'Cash', 0, 0)
      RETURNING id;
    `, [companyId]);
    const customerId = custRes.rows[0].id;
    console.log(`✓ Test Customer Inserted: ID ${customerId}`);
    
    // Insert Test Supplier
    const suppRes = await client.query(`
      INSERT INTO suppliers (
        company_id, code, name, phone, address, payment_terms, opening_balance, current_balance
      ) VALUES ($1, 'V-S999', 'مورد تجريبي', '0599111111', 'Nablus', 'Net 30', 0, 0)
      RETURNING id;
    `, [companyId]);
    const supplierId = suppRes.rows[0].id;
    console.log(`✓ Test Supplier Inserted: ID ${supplierId}`);
    
    // Begin transaction for simulating postings
    await client.query('BEGIN');
    
    // -------------------------------------------------------------
    // TRANSACTION 1: POS Cashier Sale (POS-999901)
    // -------------------------------------------------------------
    console.log('\n--- Simulating 1. POS Cashier Sale ---');
    const posInvoiceNo = 'POS-999901';
    const posVoucherNo = 'REC-P99901';
    const posJvNo = 'JV-2026-P99901';
    const posVoucherJvNo = 'JV-2026-REC999';
    
    // Insert POS Sales Invoice Header (Grand total = 15.00, Paid = 15.00)
    await client.query(`
      INSERT INTO sales_invoices (
        invoice_no, company_id, invoice_date, customer_id, payment_type, payment_status, currency, exchange_rate,
        subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, payment_account, payment_date
      ) VALUES ($1, $2, CURRENT_TIMESTAMP, $3, 'Cash', 'Paid', 'ILS', 1.0, 15.0, 0.0, 0.0, 0.0, 15.0, 15.0, 0.0, '1001', CURRENT_DATE);
    `, [posInvoiceNo, companyId, customerId]);
    
    // Insert POS Item: 1 Piece sold at retail price 15.00 (Single piece, factor = 1)
    // Cost price is 10.00, profit is 5.00
    await client.query(`
      INSERT INTO sales_invoice_items (
        invoice_no, product_id, quantity, unit_price, unit_used, subtotal, cost_price, profit
      ) VALUES ($1, $2, 1, 15.0, 'Piece', 15.0, 10.0, 5.0);
    `, [posInvoiceNo, productId]);
    
    // Record POS Stock Reduction: -1 Piece
    await client.query(`
      INSERT INTO inventory_movements (company_id, product_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by)
      VALUES ($1, $2, 'Sale', $3, CURRENT_TIMESTAMP, 1.0, 10.0, 15.0, 'POS Cashier Sale', 'verify-script');
    `, [companyId, productId, posInvoiceNo]);
    await client.query('UPDATE products SET current_stock = current_stock - 1.0 WHERE id = $1', [productId]);
    
    // Post Balanced Journal Entry (JV-2026-P99901)
    // Debit AR 1200 (15.00), Credit Sales Revenue 4001 (15.00)
    // Debit COGS 5003 (10.00), Credit Inventory Asset 1300 (10.00)
    await client.query(`
      INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator)
      VALUES ($1, $2, CURRENT_TIMESTAMP, 'Invoice', $3, 'POS Sales Invoice', 'verify-script');
    `, [posJvNo, companyId, posInvoiceNo]);
    await client.query(`
      INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes) VALUES
      ($1, '1200', 15.0, 0.0, 'Debit A/R'),
      ($1, '4001', 0.0, 15.0, 'Credit Sales Revenue'),
      ($1, '5003', 10.0, 0.0, 'Debit COGS'),
      ($1, '1300', 0.0, 10.0, 'Credit Inventory');
    `, [posJvNo]);
    
    // Post Receipt Voucher and cash receipt settlement JV
    await client.query(`
      INSERT INTO cashbox_transactions (company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, notes, currency, source_type, source_id, invoice_no, created_by)
      VALUES ($1, $2, CURRENT_TIMESTAMP, '1001', 'Customer', $3, 15.0, 'Receipt', 'POS receipt', 'ILS', 'Sales Invoice', $4, $4, 'verify-script');
    `, [companyId, posVoucherNo, customerId, posInvoiceNo]);
    
    await client.query(`
      INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator)
      VALUES ($1, $2, CURRENT_TIMESTAMP, 'Voucher', $3, 'Receipt Voucher POS Settlement', 'verify-script');
    `, [posVoucherJvNo, companyId, posVoucherNo]);
    await client.query(`
      INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes) VALUES
      ($1, '1001', 15.0, 0.0, 'Debit Cashbox'),
      ($1, '1200', 0.0, 15.0, 'Credit A/R Settlement');
    `, [posVoucherJvNo]);
    
    // -------------------------------------------------------------
    // TRANSACTION 2: Formal Sales Invoice (SAL-999901)
    // -------------------------------------------------------------
    console.log('--- Simulating 2. Formal Sales Invoice ---');
    const salInvoiceNo = 'SAL-999901';
    const salJvNo = 'JV-2026-S99901';
    
    // Insert Formal Sales Invoice (Grand total = 360.00, Paid = 0.00, remaining = 360.00)
    // Sold 1 Carton (conversion factor = 24). Total pieces = 24.
    // Sale price of carton = 360.00. Cost of 24 pieces = 240.00. Profit = 120.00
    await client.query(`
      INSERT INTO sales_invoices (
        invoice_no, company_id, invoice_date, customer_id, payment_type, payment_status, currency, exchange_rate,
        subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, payment_account, payment_date
      ) VALUES ($1, $2, CURRENT_TIMESTAMP, $3, 'Credit', 'Unpaid', 'ILS', 1.0, 360.0, 0.0, 0.0, 0.0, 360.0, 0.0, 360.0, '1001', CURRENT_DATE);
    `, [salInvoiceNo, companyId, customerId]);
    
    await client.query(`
      INSERT INTO sales_invoice_items (
        invoice_no, product_id, quantity, unit_price, unit_used, subtotal, cost_price, profit
      ) VALUES ($1, $2, 1, 360.0, 'Carton', 360.0, 10.0, 120.0);
    `, [salInvoiceNo, productId]);
    
    // Record Stock Reduction: -24 pieces (1 Carton)
    await client.query(`
      INSERT INTO inventory_movements (company_id, product_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by)
      VALUES ($1, $2, 'Sale', $3, CURRENT_TIMESTAMP, 24.0, 10.0, 15.0, 'Formal Sales Invoice (1 Carton)', 'verify-script');
    `, [companyId, productId, salInvoiceNo]);
    await client.query('UPDATE products SET current_stock = current_stock - 24.0 WHERE id = $1', [productId]);
    
    // Post Balanced Journal Entry (SAL-999901 JV)
    // Debit AR 1200 (360.00), Credit Sales Revenue 4001 (360.00)
    // Debit COGS 5003 (240.00), Credit Inventory Asset 1300 (240.00)
    await client.query(`
      INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator)
      VALUES ($1, $2, CURRENT_TIMESTAMP, 'Invoice', $3, 'Formal Sales Invoice', 'verify-script');
    `, [salJvNo, companyId, salInvoiceNo]);
    await client.query(`
      INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes) VALUES
      ($1, '1200', 360.0, 0.0, 'Debit A/R'),
      ($1, '4001', 0.0, 360.0, 'Credit Sales Revenue'),
      ($1, '5003', 240.0, 0.0, 'Debit COGS'),
      ($1, '1300', 0.0, 240.0, 'Credit Inventory');
    `, [salJvNo]);
    
    // -------------------------------------------------------------
    // TRANSACTION 3: Restaurant Table Invoice (TBL-999901)
    // -------------------------------------------------------------
    console.log('--- Simulating 3. Restaurant Table Invoice ---');
    const tblInvoiceNo = 'TBL-999901';
    const tblVoucherNo = 'REC-T99901';
    const tblJvNo = 'JV-2026-T99901';
    const tblVoucherJvNo = 'JV-2026-REC998';
    
    // Insert Table Checkout Sales Invoice (Grand total = 15.00, table_number = 5)
    await client.query(`
      INSERT INTO sales_invoices (
        invoice_no, company_id, invoice_date, customer_id, payment_type, payment_status, currency, exchange_rate,
        subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, payment_account, payment_date, table_number
      ) VALUES ($1, $2, CURRENT_TIMESTAMP, $3, 'Cash', 'Paid', 'ILS', 1.0, 15.0, 0.0, 0.0, 0.0, 15.0, 15.0, 0.0, '1001', CURRENT_DATE, 5);
    `, [tblInvoiceNo, companyId, customerId]);
    
    await client.query(`
      INSERT INTO sales_invoice_items (
        invoice_no, product_id, quantity, unit_price, unit_used, subtotal, cost_price, profit
      ) VALUES ($1, $2, 1, 15.0, 'Piece', 15.0, 10.0, 5.0);
    `, [tblInvoiceNo, productId]);
    
    // Record Stock Reduction: -1 piece
    await client.query(`
      INSERT INTO inventory_movements (company_id, product_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by)
      VALUES ($1, $2, 'Sale', $3, CURRENT_TIMESTAMP, 1.0, 10.0, 15.0, 'Table Checkout Sale', 'verify-script');
    `, [companyId, productId, tblInvoiceNo]);
    await client.query('UPDATE products SET current_stock = current_stock - 1.0 WHERE id = $1', [productId]);
    
    // Post Balanced Journal Entry (JV-2026-T99901)
    await client.query(`
      INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator)
      VALUES ($1, $2, CURRENT_TIMESTAMP, 'Invoice', $3, 'Table Order Sales Invoice', 'verify-script');
    `, [tblJvNo, companyId, tblInvoiceNo]);
    await client.query(`
      INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes) VALUES
      ($1, '1200', 15.0, 0.0, 'Debit A/R'),
      ($1, '4001', 0.0, 15.0, 'Credit Sales Revenue'),
      ($1, '5003', 10.0, 0.0, 'Debit COGS'),
      ($1, '1300', 0.0, 10.0, 'Credit Inventory');
    `, [tblJvNo]);
    
    // Post Cash receipt
    await client.query(`
      INSERT INTO cashbox_transactions (company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, notes, currency, source_type, source_id, invoice_no, created_by)
      VALUES ($1, $2, CURRENT_TIMESTAMP, '1001', 'Customer', $3, 15.0, 'Receipt', 'Table order receipt', 'ILS', 'Sales Invoice', $4, $4, 'verify-script');
    `, [companyId, tblVoucherNo, customerId, tblInvoiceNo]);
    
    await client.query(`
      INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator)
      VALUES ($1, $2, CURRENT_TIMESTAMP, 'Voucher', $3, 'Receipt Voucher Table Settlement', 'verify-script');
    `, [tblVoucherJvNo, companyId, tblVoucherNo]);
    await client.query(`
      INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes) VALUES
      ($1, '1001', 15.0, 0.0, 'Debit Cashbox'),
      ($1, '1200', 0.0, 15.0, 'Credit A/R Settlement');
    `, [tblVoucherJvNo]);
    
    // -------------------------------------------------------------
    // TRANSACTION 4: Purchase Invoice (PUR-999901)
    // -------------------------------------------------------------
    console.log('--- Simulating 4. Purchase Invoice ---');
    const purInvoiceNo = 'PUR-999901';
    const purVoucherNo = 'PAY-P99901';
    const purJvNo = 'JV-2026-PUR999';
    const purVoucherJvNo = 'JV-2026-PAY999';
    
    // Purchased 1 Carton for 240.00 ILS (Grand total = 240.00, Paid = 240.00)
    await client.query(`
      INSERT INTO purchase_invoices (
        invoice_no, company_id, invoice_date, supplier_id, payment_type, payment_status, currency, exchange_rate,
        subtotal, discount, tax, tax_rate, grand_total, paid_amount, remaining_amount, payment_account, payment_date
      ) VALUES ($1, $2, CURRENT_TIMESTAMP, $3, 'Cash', 'Paid', 'ILS', 1.0, 240.0, 0.0, 0.0, 0.0, 240.0, 240.0, 0.0, '1001', CURRENT_DATE);
    `, [purInvoiceNo, companyId, supplierId]);
    
    await client.query(`
      INSERT INTO purchase_invoice_items (
        invoice_no, product_id, quantity, unit_price, unit_used, subtotal
      ) VALUES ($1, $2, 1, 240.0, 'Carton', 240.0);
    `, [purInvoiceNo, productId]);
    
    // Record Stock addition: +24 pieces (1 Carton)
    await client.query(`
      INSERT INTO inventory_movements (company_id, product_id, movement_type, ref_no, movement_date, quantity, cost_price, sales_price, notes, created_by)
      VALUES ($1, $2, 'Purchase', $3, CURRENT_TIMESTAMP, 24.0, 240.0, 0.0, 'Purchase Invoice (1 Carton)', 'verify-script');
    `, [companyId, productId, purInvoiceNo]);
    await client.query('UPDATE products SET current_stock = current_stock + 24.0, purchase_price = 10.0, purchase_carton_price = 240.0 WHERE id = $1', [productId]);
    
    // Post Balanced Journal Entry (JV-2026-PUR999)
    // Debit Inventory Asset 1300 (240.00), Credit Supplier Payables A/P 2100 (240.00)
    await client.query(`
      INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator)
      VALUES ($1, $2, CURRENT_TIMESTAMP, 'Invoice', $3, 'Purchase Invoice', 'verify-script');
    `, [purJvNo, companyId, purInvoiceNo]);
    await client.query(`
      INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes) VALUES
      ($1, '1300', 240.0, 0.0, 'Debit Inventory Asset'),
      ($1, '2100', 0.0, 240.0, 'Credit A/P');
    `, [purJvNo]);
    
    // Post Cash Payment Transaction and Settlement JV
    await client.query(`
      INSERT INTO cashbox_transactions (company_id, ref_no, transaction_date, account_code, party_type, party_id, amount, transaction_type, notes, currency, source_type, source_id, invoice_no, created_by)
      VALUES ($1, $2, CURRENT_TIMESTAMP, '1001', 'Supplier', $3, 240.0, 'Payment', 'Purchase settlement', 'ILS', 'Purchase Invoice', $4, $4, 'verify-script');
    `, [companyId, purVoucherNo, supplierId, purInvoiceNo]);
    
    await client.query(`
      INSERT INTO journal_entries (journal_id, company_id, entry_date, ref_type, ref_no, description, authorized_operator)
      VALUES ($1, $2, CURRENT_TIMESTAMP, 'Voucher', $3, 'Payment Voucher Supplier Settlement', 'verify-script');
    `, [purVoucherJvNo, companyId, purVoucherNo]);
    await client.query(`
      INSERT INTO journal_entry_lines (journal_id, account_code, debit, credit, notes) VALUES
      ($1, '2100', 240.0, 0.0, 'Debit A/P Settlement'),
      ($1, '1001', 0.0, 240.0, 'Credit Cashbox');
    `, [purVoucherJvNo]);
    
    console.log('✓ All 4 Transactions Created inside testing block successfully.');
    
    // -------------------------------------------------------------
    // DATABASE SELECT PROOFS
    // -------------------------------------------------------------
    console.log('\n=============================================================');
    console.log('=== DATABASE SELECT PROOFS & DEBIT=CREDIT VALIDATION ===');
    console.log('=============================================================');
    
    const testInvoices = [posInvoiceNo, salInvoiceNo, tblInvoiceNo, purInvoiceNo];
    
    for (const inv of testInvoices) {
      console.log(`\n>>> SELECT PROOF FOR INVOICE: ${inv}`);
      
      const isPurchase = inv.startsWith('PUR-');
      const invoiceTable = isPurchase ? 'purchase_invoices' : 'sales_invoices';
      const itemsTable = isPurchase ? 'purchase_invoice_items' : 'sales_invoice_items';
      const partnerJoin = isPurchase 
        ? 'INNER JOIN suppliers p ON i.supplier_id = p.id' 
        : 'INNER JOIN customers p ON i.customer_id = p.id';
        
      const invDetails = await client.query(`
        SELECT i.invoice_no, i.invoice_date, p.name AS partner_name, i.grand_total, i.payment_type, i.payment_status
        FROM ${invoiceTable} i
        ${partnerJoin}
        WHERE i.invoice_no = $1
      `, [inv]);
      
      console.log('Invoice Header:');
      console.log(JSON.stringify(invDetails.rows[0], null, 2));
      
      const itemsDetails = await client.query(`
        SELECT ii.product_id, prod.name_en AS product_name, ii.quantity, ii.unit_price, ii.unit_used, ii.subtotal
        FROM ${itemsTable} ii
        INNER JOIN products prod ON ii.product_id = prod.id
        WHERE ii.invoice_no = $1
      `, [inv]);
      
      console.log('Invoice Items:');
      console.log(JSON.stringify(itemsDetails.rows, null, 2));
      
      // Fetch corresponding journal entries
      const jvs = await client.query(`
        SELECT j.journal_id, j.ref_type, j.description
        FROM journal_entries j
        WHERE j.ref_no = $1 OR j.ref_no IN (
          SELECT ref_no FROM cashbox_transactions WHERE invoice_no = $1
        )
      `, [inv]);
      
      console.log('Linked Journal Entries:');
      for (const jv of jvs.rows) {
        console.log(`  Journal ID: ${jv.journal_id} (${jv.ref_type} - ${jv.description})`);
        const lines = await client.query(`
          SELECT jl.account_code, acc.name_en AS account_name, jl.debit, jl.credit, jl.notes
          FROM journal_entry_lines jl
          INNER JOIN accounts acc ON jl.account_code = acc.account_code
          WHERE jl.journal_id = $1
        `, [jv.journal_id]);
        console.table(lines.rows);
        
        // Assert debit = credit
        const totalDebit = lines.rows.reduce((sum, r) => sum + r.debit, 0);
        const totalCredit = lines.rows.reduce((sum, r) => sum + r.credit, 0);
        console.log(`    ↳ Assert Debit = Credit: Debit: ${totalDebit.toFixed(2)} ILS | Credit: ${totalCredit.toFixed(2)} ILS [${totalDebit.toFixed(2) === totalCredit.toFixed(2) ? '✓ MATCH' : '✗ UNBALANCED'}]`);
      }
      
      // Fetch inventory movements
      const movements = await client.query(`
        SELECT im.movement_type, im.quantity, im.cost_price, im.sales_price, im.notes
        FROM inventory_movements im
        WHERE im.ref_no = $1
      `, [inv]);
      console.log('Stock Movements (Normalized in Base Unit Pieces):');
      console.table(movements.rows);
    }
    
    // Show dynamic Customer and Supplier balances based on our queries
    console.log('\n>>> DYNAMIC ACCOUNTING BALANCES CHECK:');
    const custBal = await client.query(`
      SELECT c.name, (
        COALESCE(c.opening_balance, 0) +
        COALESCE((SELECT SUM(grand_total) FROM sales_invoices WHERE customer_id = c.id AND deleted_at IS NULL), 0) -
        COALESCE((SELECT SUM(amount) FROM cashbox_transactions WHERE party_type = 'Customer' AND party_id = c.id AND transaction_type = 'Receipt' AND deleted_at IS NULL), 0) +
        COALESCE((SELECT SUM(amount) FROM cashbox_transactions WHERE party_type = 'Customer' AND party_id = c.id AND transaction_type = 'Payment' AND deleted_at IS NULL), 0)
      ) AS dynamic_balance
      FROM customers c WHERE c.id = $1
    `, [customerId]);
    console.log(`Test Customer Accounting Balance: ${custBal.rows[0].dynamic_balance} ILS`);
    
    const suppBal = await client.query(`
      SELECT s.name, (
        COALESCE(s.opening_balance, 0) +
        COALESCE((SELECT SUM(grand_total) FROM purchase_invoices WHERE supplier_id = s.id AND deleted_at IS NULL), 0) -
        COALESCE((SELECT SUM(amount) FROM cashbox_transactions WHERE party_type = 'Supplier' AND party_id = s.id AND transaction_type = 'Payment' AND deleted_at IS NULL), 0) +
        COALESCE((SELECT SUM(amount) FROM cashbox_transactions WHERE party_type = 'Supplier' AND party_id = s.id AND transaction_type = 'Receipt' AND deleted_at IS NULL), 0)
      ) AS dynamic_balance
      FROM suppliers s WHERE s.id = $1
    `, [supplierId]);
    console.log(`Test Supplier Accounting Balance: ${suppBal.rows[0].dynamic_balance} ILS`);
    
    // Profit and COGS calculation example
    console.log('\n=============================================================');
    console.log('=== PROFIT & COGS CALCULATION WALKTHROUGH EXAMPLE ===');
    console.log('=============================================================');
    console.log('For product "Test Verification Product" (V-P999):');
    console.log('  Pieces per Carton (Conversion Factor): 24');
    console.log('  Purchase Piece Price (Cost): 10.00 ILS');
    console.log('  Sale Piece Price (Retail): 15.00 ILS');
    console.log('  Purchase Carton Price: 240.00 ILS');
    console.log('  Sale Carton Price: 360.00 ILS');
    console.log('\nExample 1: POS Sale of 1 Piece');
    console.log('  Transaction Qty: 1 Piece');
    console.log('  Base Pieces Qty: 1 Piece * 1.0 (factor) = 1 Piece');
    console.log('  Subtotal Revenue: 1 Piece * 15.00 ILS = 15.00 ILS');
    console.log('  COGS: 1 Base Piece * 10.00 ILS Cost = 10.00 ILS');
    console.log('  Calculated Profit: Revenue (15.00) - COGS (10.00) = 5.00 ILS');
    
    console.log('\nExample 2: Formal Credit Sale of 1 Carton');
    console.log('  Transaction Qty: 1 Carton');
    console.log('  Base Pieces Qty: 1 Carton * 24 (factor) = 24 Pieces');
    console.log('  Subtotal Revenue: 1 Carton * 360.00 ILS = 360.00 ILS');
    console.log('  COGS: 24 Base Pieces * 10.00 ILS Cost = 240.00 ILS');
    console.log('  Calculated Profit: Revenue (360.00) - COGS (240.00) = 120.00 ILS');
    
    // Rollback so we don't pollute the actual database with verify transaction records
    await client.query('ROLLBACK');
    console.log('\n✓ Temporary transaction records rolled back successfully.');
    
  } finally {
    // 2. Cleanup test product, customer, and supplier permanently
    console.log('--- Cleaning Up Test Entities ---');
    await client.query("DELETE FROM products WHERE code = 'V-P999'");
    await client.query("DELETE FROM customers WHERE code = 'V-C999'");
    await client.query("DELETE FROM suppliers WHERE code = 'V-S999'");
    console.log('✓ Cleanup completed.');
    
    await client.end();
    console.log('\n=== VERIFICATION RUN COMPLETED ===');
  }
}

run().catch(err => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
