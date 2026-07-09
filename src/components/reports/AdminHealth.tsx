import React, { useState, useEffect } from 'react';
import { Activity, ShieldAlert, Clock, RefreshCw, BarChart2 } from 'lucide-react';

interface HealthStats {
  slowest: { report_id: string; avg_duration: number; exec_count: number }[];
  mostUsed: { report_id: string; exec_count: number }[];
  cacheStats: { cache_hits: number; direct_runs: number };
  backgroundJobs: { status: string; job_count: number }[];
}

export default function AdminHealth({ locale }: { locale: string }) {
  const [stats, setStats] = useState<HealthStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/reports/health');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div className="text-center text-xs text-muted py-8">{locale === 'ar' ? 'جاري تحميل مؤشرات صحة النظام...' : 'Loading system health indicators...'}</div>;
  }

  const totalRuns = (stats?.cacheStats.cache_hits || 0) + (stats?.cacheStats.direct_runs || 0);
  const cacheHitRatio = totalRuns > 0 ? ((stats?.cacheStats.cache_hits || 0) / totalRuns) * 100 : 0;

  return (
    <div className="bg-surface border border-base p-6 rounded-xl space-y-6 text-start font-sans">
      <div className="flex items-center justify-between border-b border-base pb-3">
        <div className="flex items-center gap-2 text-primary">
          <Activity size={20} />
          <h3 className="text-sm font-bold text-bright uppercase tracking-wider">
            {locale === 'ar' ? 'لوحة مراقبة صحة وأداء التقارير (Diagnostics)' : 'Report Diagnostics & Health Dashboard'}
          </h3>
        </div>
        <button
          onClick={fetchStats}
          className="text-xs text-primary hover:underline bg-transparent border-none cursor-pointer"
        >
          {locale === 'ar' ? 'تحديث المقاييس' : 'Refresh Metrics'}
        </button>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-[var(--bg-base)]/60 p-4 rounded-xl border border-base">
          <span className="text-xs text-muted block">{locale === 'ar' ? 'إجمالي مرات التشغيل' : 'Total Executions'}</span>
          <span className="text-xl font-bold text-bright font-mono mt-1 block">{totalRuns}</span>
        </div>
        <div className="bg-[var(--bg-base)]/60 p-4 rounded-xl border border-base">
          <span className="text-xs text-muted block">{locale === 'ar' ? 'ضربات الكاش' : 'Cache Hits'}</span>
          <span className="text-xl font-bold text-emerald-400 font-mono mt-1 block">{stats?.cacheStats.cache_hits || 0}</span>
        </div>
        <div className="bg-[var(--bg-base)]/60 p-4 rounded-xl border border-base">
          <span className="text-xs text-muted block">{locale === 'ar' ? 'نسبة الكاش المسترجع' : 'Cache Hit Ratio'}</span>
          <span className="text-xl font-bold text-primary font-mono mt-1 block">{cacheHitRatio.toFixed(1)}%</span>
        </div>
        <div className="bg-[var(--bg-base)]/60 p-4 rounded-xl border border-base">
          <span className="text-xs text-muted block">{locale === 'ar' ? 'الوظائف الخلفية النشطة' : 'Background Jobs'}</span>
          <span className="text-xl font-bold text-yellow-400 font-mono mt-1 block">
            {stats?.backgroundJobs.find(j => j.status === 'Running')?.job_count || 0}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Slowest reports */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-red-400 uppercase tracking-wider flex items-center gap-1.5">
            <Clock size={14} />
            <span>{locale === 'ar' ? 'أبطأ 5 تقارير أداءً' : 'Slowest 5 Reports'}</span>
          </h4>
          <div className="border border-base rounded-xl overflow-hidden bg-[var(--bg-base)]/30">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-base)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 px-3 text-start">Report ID</th>
                  <th className="py-2 px-3 text-right">Avg Duration</th>
                  <th className="py-2 px-3 text-right">Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {stats?.slowest.map(r => (
                  <tr key={r.report_id}>
                    <td className="py-2 px-3 text-start font-mono text-bright">{r.report_id}</td>
                    <td className="py-2 px-3 text-right font-mono text-red-400 font-bold">{r.avg_duration.toFixed(0)} ms</td>
                    <td className="py-2 px-3 text-right font-mono">{r.exec_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Most used reports */}
        <div className="space-y-3">
          <h4 className="text-xs font-bold text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
            <BarChart2 size={14} />
            <span>{locale === 'ar' ? 'التقارير الأكثر استخداماً' : 'Most Popular Reports'}</span>
          </h4>
          <div className="border border-base rounded-xl overflow-hidden bg-[var(--bg-base)]/30">
            <table className="w-full text-xs">
              <thead className="bg-[var(--bg-base)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2 px-3 text-start">Report ID</th>
                  <th className="py-2 px-3 text-right">Run Count</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#21262d]">
                {stats?.mostUsed.map(r => (
                  <tr key={r.report_id}>
                    <td className="py-2 px-3 text-start font-mono text-bright">{r.report_id}</td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-400 font-bold">{r.exec_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
