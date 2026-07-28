'use client';

import React, { useState, useEffect } from 'react';

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/expenses')
      .then(res => res.json())
      .then(data => {
        if (data.success) setExpenses(data.data || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div style={{ padding: '24px', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '24px', fontWeight: 'bold', marginBottom: '16px' }}>
        Expense Management (إدارة المصروفات)
      </h1>
      {loading ? (
        <p>Loading expenses...</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '16px' }}>
          <thead>
            <tr style={{ background: '#f3f4f6', textAlign: 'left' }}>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>ID</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Description</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Amount</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Payment Method</th>
              <th style={{ padding: '12px', border: '1px solid #e5e7eb' }}>Approval Status</th>
            </tr>
          </thead>
          <tbody>
            {expenses.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: '12px', textAlign: 'center' }}>No expenses recorded.</td>
              </tr>
            ) : (
              expenses.map((e: any) => (
                <tr key={e.id}>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>#{e.id}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{e.description || 'Expense'}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{e.amount}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{e.payment_method}</td>
                  <td style={{ padding: '12px', border: '1px solid #e5e7eb' }}>{e.approval_status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
