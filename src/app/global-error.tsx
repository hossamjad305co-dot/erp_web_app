'use client';

import React from 'react';

export const dynamic = 'force-dynamic';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <div style={{ padding: '20px', textAlign: 'center' }}>
          <h2>حدث خطأ غير متوقع</h2>
          <button onClick={() => reset()}>إعادة المحاولة</button>
        </div>
      </body>
    </html>
  );
}
