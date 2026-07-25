// src/app/(dashboard)/ar/collections/page.tsx
'use client';

import React, { useState, useEffect } from 'react';

export default function CollectionsPage() {
  const [queue, setQueue] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchQueue();
  }, []);

  async function fetchQueue() {
    setLoading(true);
    try {
      const res = await fetch('/api/ar/collections');
      if (res.ok) {
        const data = await res.json();
        setQueue(data.queue || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="p-6 dir-rtl text-right">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">مساحة عمل التحصيلات (Collections Workspace)</h1>
          <p className="text-sm text-gray-500">متابعة الديون المتأخرة، المحصلين، ووعود الدفع للعملاء</p>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-gray-500">جاري تحميل قائمة التحصيلات...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {queue.length === 0 ? (
            <div className="col-span-full p-8 text-center bg-white border rounded-xl text-gray-400">
              لا توجد ديون مستحقة حالياً لمتابعتها في قائمة التحصيل
            </div>
          ) : (
            queue.map((item) => (
              <div key={item.customerId} className="bg-white border rounded-xl p-5 shadow-sm space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-lg text-gray-900">{item.customerName}</h3>
                    <p className="text-xs text-gray-500">كود: {item.customerCode}</p>
                  </div>
                  <span className={`px-2.5 py-1 text-xs rounded-full font-bold ${
                    item.agingBucket === '>90 Days' ? 'bg-rose-100 text-rose-800' :
                    item.agingBucket === '61-90 Days' ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'
                  }`}>
                    {item.agingBucket}
                  </span>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg flex justify-between items-center">
                  <span className="text-xs text-gray-500">المبلغ المتأخر:</span>
                  <span className="font-bold text-rose-600 text-base">{item.overdueAmount.toLocaleString()} ₪</span>
                </div>

                <div className="text-xs space-y-1 text-gray-600">
                  <div className="flex justify-between">
                    <span>إجمالي الدين:</span>
                    <span className="font-medium">{item.totalDebt.toLocaleString()} ₪</span>
                  </div>
                  <div className="flex justify-between">
                    <span>المحصل المسؤول:</span>
                    <span className="font-medium text-emerald-700">{item.assignedCollectorId}</span>
                  </div>
                  {item.promiseToPayAmount && (
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span>وعد بدفع: {item.promiseToPayAmount} ₪</span>
                      <span>تاريخ: {new Date(item.promiseToPayDate).toLocaleDateString('ar-EG')}</span>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
