import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle, Info, Sparkles, TrendingUp } from 'lucide-react';

interface Insight {
  type: 'info' | 'warning' | 'success' | 'danger';
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
}

interface AIInsightsPanelProps {
  locale: string;
}

export default function AIInsightsPanel({ locale }: AIInsightsPanelProps) {
  const [insights, setInsights] = useState<Insight[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchInsights();
  }, []);

  const fetchInsights = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/reports/insights');
      if (res.ok) {
        const data = await res.json();
        setInsights(data.insights || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'success':
        return <CheckCircle size={18} className="text-emerald-400 shrink-0" />;
      case 'warning':
        return <AlertTriangle size={18} className="text-yellow-400 shrink-0" />;
      case 'danger':
        return <AlertTriangle size={18} className="text-red-400 shrink-0" />;
      default:
        return <Info size={18} className="text-teal-400 shrink-0" />;
    }
  };

  return (
    <div className="bg-surface border border-base p-6 rounded-xl space-y-4 text-start font-sans">
      <div className="flex items-center justify-between border-b border-base pb-3">
        <div className="flex items-center gap-2">
          <Sparkles size={20} className="text-primary animate-pulse" />
          <h3 className="text-sm font-bold text-bright uppercase tracking-wider">
            {locale === 'ar' ? 'ذكاء الأعمال والتحليلات الآلية (AI Insights)' : 'Automated BI & Financial Insights'}
          </h3>
        </div>
        <button
          onClick={fetchInsights}
          className="text-xs text-primary hover:underline bg-transparent border-none cursor-pointer"
        >
          {locale === 'ar' ? 'تحديث التحليل' : 'Refresh Analysis'}
        </button>
      </div>

      {loading ? (
        <div className="py-8 text-center text-xs text-muted italic">
          {locale === 'ar' ? 'جاري تشغيل خوارزميات تحليل البيانات والتدقيق المالي...' : 'Running data analytics and financial check algorithms...'}
        </div>
      ) : insights.length === 0 ? (
        <div className="text-center text-xs text-muted py-6">
          {locale === 'ar' ? 'لا توجد تنبيهات نشطة حالياً.' : 'No active alerts detected.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {insights.map((insight, idx) => (
            <div 
              key={idx} 
              className={`flex gap-3 p-4 rounded-xl border ${
                insight.type === 'danger' ? 'bg-red-500/5 border-red-500/20' :
                insight.type === 'warning' ? 'bg-yellow-500/5 border-yellow-500/20' :
                insight.type === 'success' ? 'bg-emerald-500/5 border-emerald-500/20' :
                'bg-teal-500/5 border-teal-500/20'
              }`}
            >
              {getIcon(insight.type)}
              <div>
                <h4 className="text-xs font-bold text-bright">
                  {locale === 'ar' ? insight.titleAr : insight.titleEn}
                </h4>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  {locale === 'ar' ? insight.messageAr : insight.messageEn}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
