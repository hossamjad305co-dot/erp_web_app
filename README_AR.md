# نظام البركة المحاسبي وإدارة المستودعات (ERP Web Application)

نظام محاسبي متكامل مبني باستخدام **Next.js**, **React**, **TypeScript**, **Tailwind CSS** مع قاعدة بيانات مدمجة **SQLite** ونظام معزول لإدارة الاتصال والمحاسبة المزدوجة (RTL بالكامل بالخط العربي Cairo).

---

## 🔑 بيانات الدخول الافتراضية
* **اسم المستخدم (Username):** `admin`
* **كلمة المرور (Password):** `admin123`

---

## ⚙️ متطلبات التشغيل والتشغيل المحلي
لتشغيل النظام على جهازك المحلي، يرجى اتباع الخطوات التالية:

1. **تثبيت الحزم البرمجية:**
   ```bash
   $env:PATH = "C:\Program Files\nodejs;" + $env:PATH
   & "C:\Program Files\nodejs\npm.cmd" install
   ```

2. **تشغيل خادم التطوير المحلي:**
   ```bash
   & "C:\Program Files\nodejs\npm.cmd" run dev
   ```

3. **فتح النظام في المتصفح:**
   تصفح الرابط التالي: [http://localhost:3000](http://localhost:3000)

---

## 📊 هيكلية قاعدة البيانات (21 جدولاً)
يتم إنشاء قاعدة البيانات وتوليد الجداول وتغذيتها بالبيانات الأولية تلقائياً عند أول تشغيل للنظام. الهيكلية تشمل:
1. `companies` - الشركات والفروع (متعدد الشركات).
2. `users` - المستخدمين وكلمات المرور المشفرة.
3. `roles` - الصلاحيات والمناصب.
4. `permissions` - مصفوفة الصلاحيات التفصيلية للعمليات.
5. `currencies` - العملات (الأساسية: شيكل ILS ₪، والثانوية: دولار USD $).
6. `accounts` - دليل شجرة الحسابات العامة وأرصدتها.
7. `products` - الأصناف والباركود ونسب التحويل للوحدات.
8. `customers` - بيانات العملاء وسقوف الائتمان المدين.
9. `suppliers` - الموردين وشروط الدفع والذمم الدائنة.
10. `sales_invoices` - فواتير البيع ورأس الفاتورة.
11. `sales_invoice_items` - البنود التفصيلية للمبيعات وحساب الأرباح.
12. `purchase_invoices` - فواتير الشراء.
13. `purchase_invoice_items` - البنود التفصيلية للمشتريات.
14. `inventory_movements` - حركة المستودعات التفصيلية (وارد وصادر).
15. `cashbox_transactions` - سندات القبض والصرف وحركة النقدية.
16. `expenses` - سندات المصاريف التشغيلية (الرواتب، الإيجار، الكهرباء).
17. `journal_entries` - القيود اليومية العامة.
18. `journal_entry_lines` - الأسطر وال splits المدينة والدائنة للقيد المحاسبي.
19. `settings` - إعدادات المؤسسة ونسبة الضريبة وضريبة القيمة المضافة.
20. `attachments` - ملفات المرفقات المرفوعة (صور الإيصالات، PDF).
21. `user_dashboard_settings` - إعدادات تخصيص وترتيب بطاقات لوحة التحكم لكل مستخدم.

---

## 📁 هيكلية المجلدات والملفات الرئيسية
* [db-interface.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/db-interface.ts) - واجهة تجريد قاعدة البيانات.
* [sqlite-service.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/sqlite-service.ts) - تطبيق SQLite للتطوير المحلي.
* [postgres-service.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/db/postgres-service.ts) - تطبيق PostgreSQL للرفع السحابي.
* [accounting-engine.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/accounting-engine.ts) - محرك القيد المحاسبي المزدوج وتحديث الأرصدة.
* [inventory-engine.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/inventory-engine.ts) - محرك حركة المخزون والتحويل بين الوحدات (صندوق/حبة).
* [report-engine.ts](file:///C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/report-engine.ts) - محرك التقارير المالية والتحليلية باللغتين والتصدير.
