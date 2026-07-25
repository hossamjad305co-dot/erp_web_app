'use client';

import React, { useState } from 'react';

export default function AllocationsPage() {
  const [receiptId, setReceiptId] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const res = await fetch('/api/ar/allocations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiptId: Number(receiptId),
          allocations: [{ invoiceId: Number(invoiceId), amount: Number(amount) }]
        })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage('تم تخصيص المقبوض بنجاح / Receipt allocated successfully');
        setReceiptId('');
        setInvoiceId('');
        setAmount('');
      } else {
        setMessage(`خطأ: ${data.message || data.error || 'فشل التخصيص'}`);
      }
    } catch (err: any) {
      setMessage(`خطأ في الإتصال: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6 dir-rtl" dir="rtl">
      <div className="border-b pb-4">
        <h1 className="text-2xl font-bold text-gray-900">تخصيص مقبوضات العملاء / Receipt Allocation Matrix</h1>
        <p className="text-sm text-gray-600 mt-1">تخصيص وسداد مبالغ المقبوضات مقابل الفواتير غير المكتملة</p>
      </div>

      {message && (
        <div className={`p-4 rounded-md text-sm ${message.includes('بنجاح') ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
          {message}
        </div>
      )}

      <form onSubmit={handleAllocate} className="bg-white p-6 rounded-lg shadow border space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">رقم المقبوض / Receipt ID</label>
            <input
              type="number"
              required
              value={receiptId}
              onChange={(e) => setReceiptId(e.target.value)}
              className="w-full border rounded-md p-2 text-sm"
              placeholder="مثال: 1"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">رقم الفاتورة / Invoice ID</label>
            <input
              type="number"
              required
              value={invoiceId}
              onChange={(e) => setInvoiceId(e.target.value)}
              className="w-full border rounded-md p-2 text-sm"
              placeholder="مثال: 10"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">المبلغ المخصص / Allocation Amount</label>
            <input
              type="number"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full border rounded-md p-2 text-sm"
              placeholder="0.00"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={loading}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-md text-sm font-medium disabled:opacity-50"
          >
            {loading ? 'جاري التخصيص...' : 'تأكيد التخصيص / Confirm Allocation'}
          </button>
        </div>
      </form>
    </div>
  );
}
