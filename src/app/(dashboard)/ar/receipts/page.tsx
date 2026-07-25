// src/app/(dashboard)/ar/receipts/page.tsx
'use client';

import React, { useState, useEffect } from 'react';

export default function ReceiptsPage() {
  const [receipts, setReceipts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({
    customerId: '1',
    paymentMethod: 'cash',
    amount: '',
    description: ''
  });

  useEffect(() => {
    fetchReceipts();
  }, []);

  async function fetchReceipts() {
    setLoading(true);
    try {
      const res = await fetch('/api/ar/receipts');
      if (res.ok) {
        const data = await res.json();
        setReceipts(data.receipts || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch('/api/ar/receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: Number(formData.customerId),
          paymentMethod: formData.paymentMethod,
          amount: Number(formData.amount),
          description: formData.description
        })
      });
      if (res.ok) {
        setShowModal(false);
        setFormData({ customerId: '1', paymentMethod: 'cash', amount: '', description: '' });
        fetchReceipts();
      }
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <div className="p-6 dir-rtl text-right">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">سندات المقبوضات (Customer Receipts)</h1>
          <p className="text-sm text-gray-500">إدارة ودفعات العملاء والمقبوضات النقدية والبنكية</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="bg-emerald-600 hover:bg-emerald-700 text-white font-medium px-4 py-2 rounded-lg transition"
        >
          + إضافة سند قبض جديد
        </button>
      </div>

      {loading ? (
        <div className="p-8 text-center text-gray-500">جاري تحميل سندات المقبوضات...</div>
      ) : (
        <div className="bg-white border rounded-xl overflow-hidden shadow-sm">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-gray-50 text-gray-600 text-sm border-b">
                <th className="p-3">رقم السند</th>
                <th className="p-3">اسم العميل</th>
                <th className="p-3">التاريخ</th>
                <th className="p-3">طريقة الدفع</th>
                <th className="p-3">المبلغ الإجمالي</th>
                <th className="p-3">الموزع</th>
                <th className="p-3">غير الموزع</th>
                <th className="p-3">الحالة</th>
              </tr>
            </thead>
            <tbody>
              {receipts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-gray-400">لا توجد سندات مقبوضات مسجلة</td>
                </tr>
              ) : (
                receipts.map((r) => (
                  <tr key={r.receipt_id} className="border-b hover:bg-gray-50 text-sm text-gray-800">
                    <td className="p-3 font-semibold text-emerald-700">{r.receipt_no}</td>
                    <td className="p-3">{r.customer_name || `عميل #${r.customer_id}`}</td>
                    <td className="p-3">{new Date(r.receipt_date).toLocaleDateString('ar-EG')}</td>
                    <td className="p-3">{r.payment_method}</td>
                    <td className="p-3 font-semibold">{Number(r.amount).toLocaleString()} ₪</td>
                    <td className="p-3 text-emerald-600">{Number(r.applied_amount).toLocaleString()} ₪</td>
                    <td className="p-3 text-amber-600">{Number(r.unapplied_amount).toLocaleString()} ₪</td>
                    <td className="p-3">
                      <span className={`px-2 py-1 text-xs rounded-full font-medium ${
                        r.status === 'posted' ? 'bg-emerald-100 text-emerald-800' :
                        r.status === 'reversed' ? 'bg-rose-100 text-rose-800' : 'bg-gray-100 text-gray-800'
                      }`}>
                        {r.status === 'posted' ? 'مرحل' : r.status === 'reversed' ? 'معكوس' : r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl text-right">
            <h2 className="text-xl font-bold mb-4">تسجيل سند قبض جديد</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">رقم/كود العميل</label>
                <input
                  type="number"
                  value={formData.customerId}
                  onChange={(e) => setFormData({ ...formData, customerId: e.target.value })}
                  className="w-full border rounded-lg p-2 text-right"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">طريقة الدفع</label>
                <select
                  value={formData.paymentMethod}
                  onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value as any })}
                  className="w-full border rounded-lg p-2 text-right bg-white"
                >
                  <option value="cash">نقداً (Cashbox)</option>
                  <option value="bank">تحويل بنكي (Bank Account)</option>
                  <option value="check">شيك مصرفي (Check)</option>
                  <option value="card">بطاقة ائتمان (Card)</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">المبلغ (شيكل)</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                  className="w-full border rounded-lg p-2 text-right"
                  placeholder="0.00"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">الوصف / ملاحظات</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full border rounded-lg p-2 text-right"
                  rows={3}
                />
              </div>
              <div className="flex gap-2 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border rounded-lg hover:bg-gray-100"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                >
                  تأكيد وحفظ السند
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
