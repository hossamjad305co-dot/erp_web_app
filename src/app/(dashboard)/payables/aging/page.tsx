'use client';

import React, { useState, useEffect } from 'react';

export default function ApAgingPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/payables/aging')
      .then(res => res.json())
      .then(resData => {
        if (resData.success) setData(resData.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div style={{ padding: '24px', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '16px' }}>
        Accounts Payable Aging (أعمار ديون الموردين)
      </h1>
      {loading ? (
        <p>Loading AP aging...</p>
      ) : (
        <div>
          <p><strong>As of Date:</strong> {data?.asOfDate}</p>
          <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '16px' }}>
            <thead>
              <tr style={{ background: '#f3f4f6', textAlign: 'left' }}>
                <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Vendor</th>
                <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Current</th>
                <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>1-30 Days</th>
                <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>31-60 Days</th>
                <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>61-90 Days</th>
                <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>&gt;90 Days</th>
                <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {data?.rows?.map((r: any) => (
                <tr key={r.vendorId}>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{r.vendorName}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{r.current}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{r.b1_30}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{r.b31_60}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{r.b61_90}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{r.b90_plus}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb', fontWeight: 'bold' }}>{r.totalOutstanding}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
