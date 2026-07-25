'use client';

import React, { useState } from 'react';

export default function StatementsPage() {
  const [customerId, setCustomerId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statement, setStatement] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchStatement = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const url = `/api/ar/statements?customerId=${customerId}&startDate=${startDate}&endDate=${endDate}`;
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok) {
        setStatement(data.statement || data);
      } else {
        setError(data.message || data.error || 'فشل جلب كشف الحساب');
      }
    } catch (err: any) {
      setError(`خطأ في الإتصال: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 dir-rtl" dir="rtl">
      <div className="border-b pb-4">
        <h1 className="text-2xl font-bold text-gray-900">كشف حساب العميل / Customer Statement</h1>
        <p className="text-sm text-gray-600 mt-1">عرض حركة حساب العميل والرصيد الجاري خلال فترة مبيعات محددة</p>
      </div>

      {error && (
        <div className="p-4 rounded-md text-sm bg-red-50 text-red-800">
          {error}
        </div>
      )}

      <form onSubmit={fetchStatement} className="bg-white p-6 rounded-lg shadow border space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">كود/رقم العميل / Customer ID</label>
            <input
              type="number"
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full border rounded-md p-2 text-sm"
              placeholder="مثال: 1"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">من تاريخ / Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full border rounded-md p-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">إلى تاريخ / End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full border rounded-md p-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={loading}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-md text-sm font-medium disabled:opacity-50"
          >
            {loading ? 'جاري التحميل...' : 'عرض كشف الحساب / Load Statement'}
          </button>
        </div>
      </form>

      {statement && (
        <div className="bg-white p-6 rounded-lg shadow border space-y-4">
          <div className="flex justify-between items-center border-b pb-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-800">{statement.customer?.name} ({statement.customer?.code})</h2>
              <p className="text-xs text-gray-500">الفترة: {statement.startDate || 'البداية'} إلى {statement.endDate || 'الآن'}</p>
            </div>
            <div className="text-left">
              <span className="text-xs text-gray-500 block">الرصيد الإفتتاحي: {statement.openingBalance?.toFixed(2)} ILS</span>
              <span className="text-sm font-bold text-emerald-700 block">الرصيد النهائي: {statement.closingBalance?.toFixed(2)} ILS</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b">
                  <th className="p-2 border">التاريخ</th>
                  <th className="p-2 border">النوع</th>
                  <th className="p-2 border">المرجع</th>
                  <th className="p-2 border">البيان</th>
                  <th className="p-2 border">مدين</th>
                  <th className="p-2 border">دائن</th>
                  <th className="p-2 border">الرصيد الجاري</th>
                </tr>
              </thead>
              <tbody>
                {statement.lines?.map((line: any, idx: number) => (
                  <tr key={idx} className="border-b hover:bg-gray-50">
                    <td className="p-2 border">{line.date}</td>
                    <td className="p-2 border">{line.type}</td>
                    <td className="p-2 border">{line.referenceNo}</td>
                    <td className="p-2 border">{line.description}</td>
                    <td className="p-2 border">{line.debit ? line.debit.toFixed(2) : '-'}</td>
                    <td className="p-2 border">{line.credit ? line.credit.toFixed(2) : '-'}</td>
                    <td className="p-2 border font-medium">{line.runningBalance.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
