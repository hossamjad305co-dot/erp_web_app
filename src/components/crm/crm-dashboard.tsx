// src/components/crm/crm-dashboard.tsx
'use client';

import React, { useState } from 'react';

export function CRMDashboard() {
  const [activeTab, setActiveTab] = useState<'leads' | 'opportunities' | 'contacts'>('leads');

  return (
    <div className="p-6 bg-slate-900 text-white min-h-screen font-sans">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">إدارة علاقات العملاء — CRM</h1>
          <p className="text-slate-400 text-sm">Customer Relationship Management Dashboard</p>
        </div>
        <div className="flex space-x-2 space-x-reverse">
          <button
            onClick={() => setActiveTab('leads')}
            className={`px-4 py-2 rounded text-sm font-semibold ${activeTab === 'leads' ? 'bg-blue-600' : 'bg-slate-800 text-slate-300'}`}
          >
            العملاء المحتملون (Leads)
          </button>
          <button
            onClick={() => setActiveTab('opportunities')}
            className={`px-4 py-2 rounded text-sm font-semibold ${activeTab === 'opportunities' ? 'bg-blue-600' : 'bg-slate-800 text-slate-300'}`}
          >
            فرص المبيعات (Opportunities)
          </button>
          <button
            onClick={() => setActiveTab('contacts')}
            className={`px-4 py-2 rounded text-sm font-semibold ${activeTab === 'contacts' ? 'bg-blue-600' : 'bg-slate-800 text-slate-300'}`}
          >
            جهات الاتصال (Contacts)
          </button>
        </div>
      </div>

      {activeTab === 'leads' && (
        <div className="bg-slate-800 rounded p-4 border border-slate-700">
          <h2 className="text-lg font-bold mb-4">قائمة العملاء المحتملين</h2>
          <div className="text-slate-400 text-sm">لا توجد بيانات متاحة حالياً. استخدم النماذج لإضافة عملاء محتملين جدد.</div>
        </div>
      )}

      {activeTab === 'opportunities' && (
        <div className="bg-slate-800 rounded p-4 border border-slate-700">
          <h2 className="text-lg font-bold mb-4">لوحة المراحل — Opportunities Kanban</h2>
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-slate-900 p-3 rounded border border-slate-700">
              <h3 className="font-semibold text-blue-400 text-sm mb-2">جديد (New)</h3>
            </div>
            <div className="bg-slate-900 p-3 rounded border border-slate-700">
              <h3 className="font-semibold text-amber-400 text-sm mb-2">تواصل (Contacted)</h3>
            </div>
            <div className="bg-slate-900 p-3 rounded border border-slate-700">
              <h3 className="font-semibold text-purple-400 text-sm mb-2">مؤهل (Qualified)</h3>
            </div>
            <div className="bg-slate-900 p-3 rounded border border-slate-700">
              <h3 className="font-semibold text-emerald-400 text-sm mb-2">مغلق - فوز (Won)</h3>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'contacts' && (
        <div className="bg-slate-800 rounded p-4 border border-slate-700">
          <h2 className="text-lg font-bold mb-4">جهات الاتصال المسجلة</h2>
          <div className="text-slate-400 text-sm">دليل جهات اتصال العملاء والمسؤولين.</div>
        </div>
      )}
    </div>
  );
}
