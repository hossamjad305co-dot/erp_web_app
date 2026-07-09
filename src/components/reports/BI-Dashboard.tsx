import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, TrendingDown, DollarSign, Activity, ShoppingBag, 
  Users, CreditCard, Layers, AlertCircle, RefreshCw, BarChart2, Search, Pin
} from 'lucide-react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  LineChart, Line, AreaChart, Area, PieChart, Pie, Cell, Legend
} from 'recharts';

interface BIDashboardProps {
  locale: string;
  onOpenReport: (reportId: string) => void;
  favorites: any[];
  toggleFavorite: (reportId: string) => void;
}

export default function BIDashboard({
  locale,
  onOpenReport,
  favorites,
  toggleFavorite
}: BIDashboardProps) {
  const [kpis, setKpis] = useState<Record<string, number>>({});
  const [chartData, setChartData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const recentReports = [
    { id: 'sales', labelAr: 'تقرير المبيعات التفصيلي', labelEn: 'Detailed Sales Report' },
    { id: 'general_ledger', labelAr: 'دفتر الأستاذ العام', labelEn: 'General Ledger' },
    { id: 'inventory', labelAr: 'تقييم المخزون العام', labelEn: 'Inventory Valuation' }
  ];

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      // Fetch KPIs
      const kpiRes = await fetch('/api/reports?type=dashboard_kpis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      if (kpiRes.ok) {
        const kpiData = await kpiRes.ok ? await kpiRes.json() : {};
        setKpis(kpiData.report?.summary || {});
      }

      // Fetch Chart data
      const chartRes = await fetch('/api/reports?type=chart_data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startDate: '', endDate: '' })
      });
      if (chartRes.ok) {
        const chartJson = await chartRes.json();
        setChartData(chartJson.report?.rows || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const kpiCards = [
    { key: 'todaySales', labelAr: 'مبيعات اليوم', labelEn: "Today's Sales", icon: <TrendingUp className="text-emerald-400" /> },
    { key: 'todayPurchases', labelAr: 'مشتريات اليوم', labelEn: "Today's Purchases", icon: <ShoppingBag className="text-primary" /> },
    { key: 'cashBalance', labelAr: 'رصيد الصندوق', labelEn: 'Cash Balance', icon: <DollarSign className="text-teal-400" /> },
    { key: 'bankBalance', labelAr: 'رصيد البنك', labelEn: 'Bank Balance', icon: <DollarSign className="text-primary" /> },
    { key: 'receivableBalance', labelAr: 'الذمم المدينة', labelEn: 'Receivable Balance', icon: <CreditCard className="text-teal-400" /> },
    { key: 'payableBalance', labelAr: 'الذمم الدائنة', labelEn: 'Payable Balance', icon: <CreditCard className="text-red-400" /> },
    { key: 'inventoryValue', labelAr: 'قيمة المخزون', labelEn: 'Inventory Value', icon: <Layers className="text-primary" /> }
  ];

  return (
    <div className="space-y-6 text-start font-sans">
      {/* Top search & favorites bar */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="relative w-full md:max-w-md">
          <Search size={16} className="absolute left-3 top-3 text-muted" />
          <input
            type="text"
            placeholder={locale === 'ar' ? 'البحث السريع عن التقارير والتحليلات...' : 'Global BI search...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-surface border border-base text-bright text-xs px-10 py-2.5 rounded-xl focus:outline-none focus:border-primary"
          />
        </div>

        <button
          onClick={fetchDashboardData}
          className="flex items-center gap-1.5 text-xs text-muted hover:text-bright px-3 py-2 border border-base bg-surface rounded-xl cursor-pointer"
        >
          <RefreshCw size={14} />
          <span>{locale === 'ar' ? 'تحديث اللوحة' : 'Refresh Metrics'}</span>
        </button>
      </div>

      {/* KPI Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map(n => (
            <div key={n} className="bg-surface border border-base h-24 rounded-xl"></div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {kpiCards.map(c => (
            <div key={c.key} className="bg-surface border border-base p-4 rounded-xl shadow-sm flex items-center justify-between">
              <div>
                <span className="text-[10px] text-muted uppercase tracking-wider block font-bold">
                  {locale === 'ar' ? c.labelAr : c.labelEn}
                </span>
                <span className="text-lg font-bold text-bright font-mono mt-1 block">
                  {Number(kpis[c.key] || 0).toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₪
                </span>
              </div>
              <div className="p-2.5 bg-hover rounded-lg shrink-0">
                {c.icon}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Sales & Purchases trends chart */}
        <div className="bg-surface border border-base p-5 rounded-xl flex flex-col h-[320px]">
          <h4 className="text-xs font-bold text-bright uppercase tracking-wider mb-4">
            {locale === 'ar' ? 'منحنى المبيعات والمشتريات' : 'Sales vs Purchases Trend'}
          </h4>
          <div className="flex-1 w-full text-xs font-mono">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#21262d" />
                <XAxis dataKey="name" stroke="#8b949e" />
                <YAxis stroke="#8b949e" />
                <Tooltip contentStyle={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-base)', color: 'var(--text-bright)' }} />
                <Area type="monotone" dataKey="sales" stroke="var(--color-primary)" fillOpacity={1} fill="url(#colorSales)" name={locale === 'ar' ? 'المبيعات' : 'Sales'} />
                <Area type="monotone" dataKey="purchases" stroke="var(--color-secondary)" fillOpacity={0} name={locale === 'ar' ? 'المشتريات' : 'Purchases'} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Quick actions & favorites */}
        <div className="bg-surface border border-base p-5 rounded-xl flex flex-col h-[320px]">
          <h4 className="text-xs font-bold text-bright uppercase tracking-wider mb-4">
            {locale === 'ar' ? 'التقارير المفضلة والحديثة' : 'Favorite & Recent Reports'}
          </h4>
          
          <div className="flex-1 overflow-y-auto space-y-3">
            {favorites.length === 0 ? (
              <div className="text-center py-6 text-xs text-muted italic">
                {locale === 'ar' ? 'لا توجد تقارير مفضلة حالياً. انقر على أيقونة الدبوس لحفظ التقارير هنا.' : 'No favorited reports yet. Pin reports in the category menu to add them here.'}
              </div>
            ) : (
              <div className="space-y-2">
                <span className="text-[10px] text-muted uppercase tracking-wider block font-bold">{locale === 'ar' ? 'المفضلة' : 'Favorites'}</span>
                {favorites.map(fav => (
                  <div key={fav.id} className="flex justify-between items-center bg-[var(--bg-base)]/30 p-2.5 rounded-lg border border-base hover:bg-hover transition-colors">
                    <button
                      onClick={() => onOpenReport(fav.target_id)}
                      className="text-xs text-bright font-semibold hover:underline bg-transparent border-none cursor-pointer"
                    >
                      {fav.target_id.toUpperCase()}
                    </button>
                    <button
                      onClick={() => toggleFavorite(fav.target_id)}
                      className="text-primary hover:text-bright bg-transparent border-none cursor-pointer"
                    >
                      <Pin size={14} className="fill-current" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-base">
              <span className="text-[10px] text-muted uppercase tracking-wider block font-bold">{locale === 'ar' ? 'التقارير المفتوحة مؤخراً' : 'Recently Opened'}</span>
              {recentReports.map(rep => (
                <button
                  key={rep.id}
                  onClick={() => onOpenReport(rep.id)}
                  className="w-full text-start text-xs text-muted hover:text-bright p-2 rounded-lg hover:bg-hover transition-colors cursor-pointer block"
                >
                  {locale === 'ar' ? rep.labelAr : rep.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
