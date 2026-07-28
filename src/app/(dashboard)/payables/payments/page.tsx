'use client';

import React, { useState, useEffect } from 'react';

export default function VendorPaymentsPage() {
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/payables/payments')
      .then(res => res.json())
      .then(data => {
        if (data.success) setPayments(data.data || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div style={{ padding: '24px', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '16px' }}>
        Vendor Payments (مدفوعات الموردين)
      </h1>
      {loading ? (
        <p>Loading payments...</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '16px' }}>
          <thead>
            <tr style={{ background: '#f3f4f6', textAlign: 'left' }}>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Voucher No</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Beneficiary</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Amount</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Mode</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Status</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Date</th>
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '12px', textAlign: 'center' }}>No payments found.</td>
              </tr>
            ) : (
              payments.map((p: any) => (
                <tr key={p.id}>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{p.voucher_no}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{p.beneficiary_name}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{p.amount}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{p.payment_mode}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{p.status}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{p.voucher_date?.slice(0, 10)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
