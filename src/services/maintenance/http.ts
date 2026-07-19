// C:/Users/pc/.gemini/antigravity/scratch/erp_web_app/src/services/maintenance/http.ts
import { NextResponse } from 'next/server';
import { MaintenanceModeError } from './core';

export function createMaintenanceResponse(req?: Request): Response {
  const accept = req?.headers.get('accept') || '';
  const isHtml = accept.includes('text/html');

  if (isHtml) {
    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>برنامج البركة المحاسبي - قيد الصيانة المؤقتة</title>
  <style>
    :root {
      --primary: #0284c7;
      --primary-hover: #0369a1;
      --bg: #0f172a;
      --card-bg: rgba(30, 41, 59, 0.7);
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --border: rgba(255, 255, 255, 0.08);
    }
    
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    
    body {
      background-color: var(--bg);
      color: var(--text);
      font-family: Cairo, "Cairo", "Segoe UI", Tahoma, sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      overflow-x: hidden;
    }
    
    .container {
      width: 100%;
      max-width: 550px;
      background: var(--card-bg);
      backdrop-filter: blur(16px);
      border: 1px solid var(--border);
      border-radius: 24px;
      padding: 2.5rem 2rem;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
      position: relative;
    }
    
    .logo-container {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 80px;
      height: 80px;
      background: linear-gradient(135deg, var(--primary), #38bdf8);
      border-radius: 20px;
      margin-bottom: 2rem;
      box-shadow: 0 0 30px rgba(2, 132, 199, 0.3);
      animation: pulse 2s infinite ease-in-out;
    }
    
    .logo-icon {
      font-size: 2.5rem;
      font-weight: bold;
      color: #ffffff;
    }
    
    h1 {
      font-size: 1.75rem;
      font-weight: 700;
      margin-bottom: 1rem;
      color: #ffffff;
      line-height: 1.4;
    }
    
    .description {
      font-size: 1rem;
      color: var(--text-muted);
      line-height: 1.7;
      margin-bottom: 2rem;
    }
    
    .divider {
      height: 1px;
      background: var(--border);
      margin: 2rem 0;
    }
    
    .meta-info {
      font-size: 0.875rem;
      color: var(--text-muted);
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-bottom: 2rem;
    }
    
    .meta-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5rem 1rem;
      background: rgba(0, 0, 0, 0.2);
      border-radius: 8px;
    }
    
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      padding: 0.875rem 1.5rem;
      background-color: var(--primary);
      color: #ffffff;
      border: none;
      border-radius: 12px;
      font-size: 1rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease-in-out;
      font-family: inherit;
    }
    
    .btn:hover {
      background-color: var(--primary-hover);
      transform: translateY(-1px);
    }
    
    .btn:active {
      transform: translateY(0);
    }
    
    .lang-switcher {
      margin-top: 1.5rem;
      font-size: 0.875rem;
    }
    
    .lang-link {
      color: var(--primary);
      text-decoration: none;
      cursor: pointer;
    }
    
    .lang-link:hover {
      text-decoration: underline;
    }
    
    .en-content {
      display: none;
    }
    
    html[dir="ltr"] {
      font-family: Outfit, Inter, system-ui, -apple-system, sans-serif;
    }
    
    @keyframes pulse {
      0%, 100% { transform: scale(1); }
      50% { transform: scale(1.05); }
    }
  </style>
  <script>
    function toggleLanguage(lang) {
      const htmlEl = document.documentElement;
      const arElems = document.querySelectorAll('.ar-content');
      const enElems = document.querySelectorAll('.en-content');
      
      if (lang === 'en') {
        htmlEl.setAttribute('dir', 'ltr');
        htmlEl.setAttribute('lang', 'en');
        arElems.forEach(el => el.style.display = 'none');
        enElems.forEach(el => el.style.display = 'block');
      } else {
        htmlEl.setAttribute('dir', 'rtl');
        htmlEl.setAttribute('lang', 'ar');
        arElems.forEach(el => el.style.display = 'block');
        enElems.forEach(el => el.style.display = 'none');
      }
    }
    
    function retry() {
      window.location.reload();
    }
  </script>
</head>
<body>
  <div class="container">
    <div class="logo-container">
      <span class="logo-icon">ب</span>
    </div>
    
    <div class="ar-content">
      <h1>برنامج البركة المحاسبي قيد الصيانة المؤقتة</h1>
      <p class="description">نجري حاليًا تحديثًا آمنًا للنظام. لا يمكن تنفيذ العمليات أو حفظ التغييرات خلال هذه الفترة. يرجى المحاولة مرة أخرى بعد وقت قصير.</p>
    </div>
    
    <div class="en-content">
      <h1>Al-Baraka Accounting System is Under Maintenance</h1>
      <p class="description">We are currently performing a secure system update. Operations cannot be executed and changes cannot be saved during this period. Please try again shortly.</p>
    </div>
    
    <button class="btn" onclick="retry()">
      <span class="ar-content">إعادة المحاولة</span>
      <span class="en-content">Retry</span>
    </button>
    
    <div class="divider"></div>
    
    <div class="meta-info">
      <div class="meta-item">
        <span class="ar-content" style="font-weight: 500;">الشركة الأم</span>
        <span class="en-content" style="font-weight: 500; display: none;">Parent Company</span>
        <span>شركة الرزاق الاستثمارية</span>
      </div>
      <div class="meta-item">
        <span class="ar-content" style="font-weight: 500;">المنتج</span>
        <span class="en-content" style="font-weight: 500; display: none;">Product</span>
        <span class="ar-content">برنامج البركة المحاسبي</span>
        <span class="en-content" style="display: none;">Al-Baraka Accounting</span>
      </div>
    </div>
    
    <div class="lang-switcher">
      <span class="ar-content">
        Switch to <a class="lang-link" onclick="toggleLanguage('en')">English</a>
      </span>
      <span class="en-content" style="display: none;">
        التحويل إلى <a class="lang-link" onclick="toggleLanguage('ar')">العربية</a>
      </span>
    </div>
  </div>
</body>
</html>`;
    return new Response(html, {
      status: 503,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Retry-After': '120',
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate'
      }
    });
  }

  // API / JSON Response
  const mErr = new MaintenanceModeError();
  const body = JSON.stringify({
    message: mErr.messageAr,
    messageEn: mErr.messageEn,
    error: 'Service Unavailable',
    code: mErr.code,
    status: 503
  });

  return new Response(body, {
    status: 503,
    headers: {
      'Content-Type': 'application/json',
      'Retry-After': mErr.retryAfter,
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate'
    }
  });
}
