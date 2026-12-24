import { useState, useEffect, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { analyticsService, type AnalyticsMetrics, type AnalyticsSummary } from '../services/analytics';
import { feedbackService, type FeedbackStats, type RecentFeedbackItem } from '../services/feedback';
import { MetricsCard } from '../components/dashboard/MetricsCard';
import { AnalyticsChart } from '../components/dashboard/AnalyticsChart';
import { FeedbackOverview } from '../components/dashboard/FeedbackOverview';
import { SiteHeader } from '../components/SiteHeader';
import { Segmented } from '../components/ui/Segmented';
import { Download, LogOut, RefreshCw, ArrowLeft } from 'lucide-react';

const FEEDBACK_LIMIT = 100;

type Tab = 'overview' | 'feedback';

export function DashboardPage() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = searchParams.get('tab') === 'feedback' ? 'feedback' : 'overview';
  const [metrics, setMetrics] = useState<AnalyticsMetrics | null>(null);
  const [summary, setSummary] = useState<AnalyticsSummary[]>([]);
  const [feedbackStats, setFeedbackStats] = useState<FeedbackStats | null>(null);
  const [recentFeedback, setRecentFeedback] = useState<RecentFeedbackItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [days, setDays] = useState(30);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    loadAnalytics();
  }, [days]);

  const loadAnalytics = async (refreshView: boolean = false) => {
    setIsLoading(true);
    setError('');

    try {
      // Optionally refresh the materialized view first (for latest data)
      if (refreshView) {
        await analyticsService.refreshSummaryView();
      }

      const [metricsData, summaryData, feedbackData, recentFeedbackData] = await Promise.all([
        analyticsService.getMetrics(days),
        analyticsService.getSummary(),
        feedbackService.getStats(days),
        feedbackService.getRecent(FEEDBACK_LIMIT, false, days)
      ]);
      setMetrics(metricsData);
      setSummary(summaryData);
      setFeedbackStats(feedbackData);
      setRecentFeedback(recentFeedbackData);
    } catch (err) {
      console.error('Failed to load analytics:', err);
      setError('Failed to load analytics data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportCSV = async () => {
    setIsExporting(true);
    try {
      const blob = await analyticsService.exportCSV();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `analytics-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
      setError('Failed to export analytics data');
    } finally {
      setIsExporting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login');
  };

  const tabs: { value: Tab; label: ReactNode }[] = [
    { value: 'overview', label: 'Overview' },
    {
      value: 'feedback',
      label: (
        <>
          Feedback
          {!!feedbackStats?.total && <span className="text-text-muted font-normal tabular-nums">{feedbackStats.total}</span>}
        </>
      ),
    },
  ];

  return (
    <div className="min-h-screen">
      <SiteHeader section="Admin">
        <span className="hidden sm:inline text-caption text-text-muted truncate">{admin?.email}</span>
        <button onClick={() => navigate('/')} className="link-quiet">
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          App
        </button>
        <button onClick={handleLogout} className="link-quiet whitespace-nowrap">
          <LogOut className="w-4 h-4" strokeWidth={1.75} />
          Log out
        </button>
      </SiteHeader>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 pb-24">
        <h1 className="font-serif text-title mb-6">Dashboard</h1>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <Segmented
            tabs
            label="Dashboard sections"
            options={tabs}
            value={tab}
            onChange={(id) => setSearchParams(id === 'overview' ? {} : { tab: id })}
            className="sm:w-72"
          />
          <div className="flex items-center gap-2">
            <select
              aria-label="Time period"
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className="btn-secondary flex-1 sm:flex-none"
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
              <option value={365}>Last year</option>
            </select>
            <button
              onClick={() => loadAnalytics(true)}
              disabled={isLoading}
              aria-label="Refresh"
              title="Refresh"
              className="btn-icon"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            </button>
            {tab === 'overview' && (
              <button onClick={handleExportCSV} disabled={isExporting} className="btn-tinted">
                <Download className="w-4 h-4" strokeWidth={1.75} />
                {isExporting ? 'Exporting…' : 'Export CSV'}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-6 rounded-control bg-error/20 p-4 text-callout text-text-primary">
            {error}
          </div>
        )}

        {isLoading && !metrics ? (
          <div className="flex items-center justify-center py-24">
            <span className="spinner text-accent text-2xl" role="status" aria-label="Loading" />
          </div>
        ) : metrics ? (
          // While another period loads, the old numbers stay in place but step back
          <div className={`transition-opacity duration-200 ${isLoading ? 'opacity-50' : ''}`} aria-busy={isLoading}>
            {tab === 'feedback' ? (
              <FeedbackOverview stats={feedbackStats} feedback={recentFeedback} days={days} limit={FEEDBACK_LIMIT} />
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  <MetricsCard title="Unique visitors" value={metrics.unique_visitors} description={`Last ${days} days`} />
                  <MetricsCard title="Mosaics created" value={metrics.mosaics_created} description={`Last ${days} days`} />
                  <MetricsCard
                    title="Total downloads"
                    value={metrics.downloads.total}
                    description={`${metrics.mosaics_created > 0
                      ? ((metrics.downloads.total / metrics.mosaics_created) * 100).toFixed(1)
                      : '0'}% of mosaics downloaded`}
                  />
                  <MetricsCard
                    title="Satisfaction"
                    value={feedbackStats && feedbackStats.total > 0 ? `${feedbackStats.satisfaction_rate}%` : '—'}
                    description={`${feedbackStats?.total ?? 0} ratings, ${feedbackStats?.with_comment ?? 0} suggestions`}
                  />
                </div>

                {summary.length > 0 && <AnalyticsChart data={summary} />}

                <section className="panel p-5 sm:p-6">
                  <h2 className="text-headline font-semibold mb-2">Downloads by file</h2>
                  <dl className="divide-y divide-border text-callout">
                    {([
                      ['Mosaic PNG', metrics.downloads.mosaic_png],
                      ['Instructions PNG', metrics.downloads.instructions_png],
                      ['Shopping CSV', metrics.downloads.shopping_csv],
                    ] as const).map(([label, value]) => (
                      <div key={label} className="py-3 last:pb-0 flex justify-between gap-4">
                        <dt className="text-text-secondary">{label}</dt>
                        <dd className="font-medium tabular-nums">{value.toLocaleString()}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              </div>
            )}
          </div>
        ) : null}
      </main>
    </div>
  );
}
