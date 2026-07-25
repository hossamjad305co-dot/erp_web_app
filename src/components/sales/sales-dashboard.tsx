// src/components/sales/sales-dashboard.tsx
'use client';

import React, { useState } from 'react';

export function SalesDashboard() {
  const [activeTab, setActiveTab] = useState<'quotes' | 'orders' | 'deposits'>('quotes');

  return (
    <div className="p-6 bg-slate-900 text-white min-h-screen font-sans">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">إدارة المبيعات — Sales Management</h1>
          <p className="text-slate-400 text-sm">Quotes, Sales Orders, and Customer Deposits</p>
        </div>
        <div className="flex space-x-2 space-x-reverse">
          <button
            onClick={() => setActiveTab('quotes')}
            className={`px-4 py-2 rounded text-sm font-semibold ${activeTab === 'quotes' ? 'bg-emerald-600' : 'bg-slate-800 text-slate-300'}`}
          >
            عروض الأسعار (Quotes)
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`px-4 py-2 rounded text-sm font-semibold ${activeTab === 'orders' ? 'bg-emerald-600' : 'bg-slate-800 text-slate-300'}`}
          >
            أوامر البيع (Sales Orders)
          </button>
          <button
            onClick={() => setActiveTab('deposits')}
            className={`px-4 py-2 rounded text-sm font-semibold ${activeTab === 'deposits' ? 'bg-emerald-600' : 'bg-slate-800 text-slate-300'}`}
          >
            الدفعات المقدمة (Deposits)
          </button>
        </div>
      </div>

      {activeTab === 'quotes' && (
        <div className="bg-slate-800 rounded p-4 border border-slate-700">
          <h2 className="text-lg font-bold mb-4">قائمة عروض الأسعار</h2>
          <div className="text-slate-400 text-sm">عروض الأسعار الجارية والمحولة.</div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="bg-slate-800 rounded p-4 border border-slate-700">
          <h2 className="text-lg font-bold mb-4">أوامر البيع المعتمدة</h2>
          <div className="text-slate-400 text-sm">أوامر البيع والفوترة الجزيئية/الكاملة.</div>
        </div>
      )}

      {activeTab === 'deposits' && (
        <div className="bg-slate-800 rounded p-4 border border-slate-700">
          <h2 className="text-lg font-bold mb-4">سجل الدفعات المقدمة</h2>
          <div className="text-slate-400 text-sm">دفاتر الدفعات وتطبيقات الفواتير.</div>
        </div>
      )}
    </div>
  );
}
