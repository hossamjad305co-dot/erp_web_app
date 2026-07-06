import { dbService } from '../db';

export interface BIInsight {
  type: 'info' | 'warning' | 'success' | 'danger';
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
}

export class BIInsightsEngine {
  static async generateInsights(companyId: number): Promise<BIInsight[]> {
    await dbService.initialize();
    const insights: BIInsight[] = [];

    try {
      // 1. Receivables Anomaly Check
      const receivables = await dbService.query<any>(
        `SELECT name, current_balance, credit_limit FROM customers 
         WHERE company_id = ? AND current_balance > credit_limit AND credit_limit > 0 AND deleted_at IS NULL;`,
        [companyId]
      );
      for (const r of receivables) {
        insights.push({
          type: 'warning',
          titleAr: 'تجاوز حد الائتمان للعميل',
          titleEn: 'Customer Credit Limit Exceeded',
          messageAr: `العميل ${r.name} تجاوز الحد الائتماني المسموح به (${r.credit_limit} ₪). الرصيد الحالي: ${r.current_balance} ₪.`,
          messageEn: `Customer ${r.name} exceeded their credit limit of ${r.credit_limit} ILS. Current Balance: ${r.current_balance} ILS.`
        });
      }

      // 2. Slow Moving Inventory / Low Stock Alert
      const lowStock = await dbService.query<any>(
        `SELECT name_ar, name_en, current_stock, min_stock_level FROM products 
         WHERE company_id = ? AND current_stock < min_stock_level AND deleted_at IS NULL LIMIT 5;`,
        [companyId]
      );
      for (const item of lowStock) {
        insights.push({
          type: 'danger',
          titleAr: 'تنبيه انخفاض المخزون',
          titleEn: 'Low Stock Warning',
          messageAr: `الصنف (${item.name_ar}) تحت الحد الأدنى المطلوب للمخزن. المتبقي: ${item.current_stock}.`,
          messageEn: `Product (${item.name_en}) is below minimum stock level. Current Stock: ${item.current_stock}.`
        });
      }

      // 3. Outstanding Payables Alert
      const largePayables = await dbService.query<any>(
        `SELECT name, current_balance FROM suppliers 
         WHERE company_id = ? AND current_balance > 50000 AND deleted_at IS NULL LIMIT 3;`,
        [companyId]
      );
      for (const s of largePayables) {
        insights.push({
          type: 'info',
          titleAr: 'مستحقات موردين معلقة',
          titleEn: 'Large Supplier Payable Outstanding',
          messageAr: `رصيد المورد ${s.name} مستحق الدفع بمبلغ كبير قدره ${s.current_balance} ₪.`,
          messageEn: `Supplier ${s.name} has a large outstanding balance of ${s.current_balance} ILS.`
        });
      }

      // 4. Sales performance analysis
      const salesGrowth = await dbService.query<any>(
        `SELECT 
           SUM(CASE WHEN invoice_date >= date('now', 'start of month') THEN grand_total * exchange_rate ELSE 0 END) as this_month,
           SUM(CASE WHEN invoice_date >= date('now', 'start of month', '-1 month') AND invoice_date < date('now', 'start of month') THEN grand_total * exchange_rate ELSE 0 END) as last_month
         FROM sales_invoices
         WHERE company_id = ? AND deleted_at IS NULL;`,
        [companyId]
      );

      if (salesGrowth.length > 0) {
        const thisMonth = salesGrowth[0].this_month || 0;
        const lastMonth = salesGrowth[0].last_month || 0;
        
        if (lastMonth > 0) {
          const diffPct = ((thisMonth - lastMonth) / lastMonth) * 100;
          if (diffPct > 5) {
            insights.push({
              type: 'success',
              titleAr: 'نمو قوي في المبيعات الشهرية',
              titleEn: 'Monthly Sales Growth',
              messageAr: `ارتفعت مبيعات هذا الشهر بنسبة ${diffPct.toFixed(1)}% مقارنة بالشهر السابق.`,
              messageEn: `Sales increased by ${diffPct.toFixed(1)}% compared to last month.`
            });
          } else if (diffPct < -5) {
            insights.push({
              type: 'warning',
              titleAr: 'تراجع مبيعات الشهر الحالي',
              titleEn: 'Monthly Sales Decline',
              messageAr: `تراجعت مبيعات هذا الشهر بنسبة ${Math.abs(diffPct).toFixed(1)}% مقارنة بالشهر السابق.`,
              messageEn: `Sales decreased by ${Math.abs(diffPct).toFixed(1)}% compared to last month.`
            });
          }
        }
      }

      // 5. Margin Alert (Low margin sales invoices check)
      const lowMarginInvoices = await dbService.query<any>(
        `SELECT invoice_no, grand_total, 
                (SELECT SUM(profit) FROM sales_invoice_items WHERE invoice_no = sales_invoices.invoice_no) as profit
         FROM sales_invoices 
         WHERE company_id = ? AND deleted_at IS NULL 
         ORDER BY invoice_date DESC LIMIT 5;`,
        [companyId]
      );
      for (const inv of lowMarginInvoices) {
        const profit = inv.profit || 0;
        const total = inv.grand_total || 1;
        const margin = (profit / total) * 100;
        if (margin < 5 && margin > 0) {
          insights.push({
            type: 'warning',
            titleAr: 'هامش ربح منخفض للفاتورة',
            titleEn: 'Low Invoice Profit Margin',
            messageAr: `الفاتورة رقم ${inv.invoice_no} تم بيعها بهامش ربح منخفض (${margin.toFixed(1)}%).`,
            messageEn: `Invoice ${inv.invoice_no} was sold with a low profit margin of ${margin.toFixed(1)}%.`
          });
        }
      }

    } catch (err) {
      console.error('Error generating AI business insights:', err);
    }

    // Default fallback insights if database is fresh and empty
    if (insights.length === 0) {
      insights.push({
        type: 'info',
        titleAr: 'مؤشرات الأداء المالي مستقرة',
        titleEn: 'Financial KPIs Stable',
        messageAr: 'لم يتم رصد أي انحرافات محاسبية أو ثغرات في أداء المخازن والمبيعات اليوم.',
        messageEn: 'No financial anomalies or inventory shortages were detected today.'
      });
    }

    return insights;
  }
}
