import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  Clock,
  Download,
  Mail,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Target,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateTime, triggerCsvDownload } from '../api';
import type { DashboardPayload, DateRangePreset, PageId } from '../types';

interface DashboardViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  error: string | null;
  theme: 'dark' | 'light';
  dateFilter: { range: DateRangePreset; from: string; to: string };
  onChangeDateFilter: (next: { range: DateRangePreset; from: string; to: string }) => void;
  onRefresh: () => void;
  onNavigate: (page: PageId) => void;
}

const RANGE_OPTIONS: { id: DateRangePreset; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: '90d', label: 'Last 90 Days' },
  { id: 'all', label: 'All Time' },
  { id: 'custom', label: 'Custom Range' },
];

function exportChartRows(filename: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  triggerCsvDownload(filename, csv);
}

export function DashboardView({
  data,
  loading,
  error,
  theme,
  dateFilter,
  onChangeDateFilter,
  onRefresh,
  onNavigate,
}: DashboardViewProps) {
  const [recentSearch, setRecentSearch] = useState('');
  const [recentFilter, setRecentFilter] = useState<'ALL' | 'SPAM' | 'HAM'>('ALL');
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setClockText(
        new Date().toLocaleString(undefined, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    }, 30000);
    return () => window.clearInterval(id);
  }, []);

  const isDark = theme === 'dark';
  const gridColor = isDark ? '#1B2A4A' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const labelColor = isDark ? '#CBD5E1' : '#334155';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0C1428' : '#FFFFFF',
    border: `1px solid ${isDark ? '#1B2A4A' : '#CBD5E1'}`,
    borderRadius: '10px',
    color: isDark ? '#F1F5F9' : '#0F172A',
    fontSize: '12px',
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-32 rounded-2xl border border-slate-200 bg-white dark:border-[#1B2A4A] dark:bg-[#0C1428]" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-28 rounded-xl border border-slate-200 bg-white dark:border-[#1B2A4A] dark:bg-[#0C1428]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200">
        <p className="font-semibold">Unable to load dashboard analytics</p>
        <p className="mt-1">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { stats, model } = data;
  const activeMetrics = model.metrics[model.activeModel];
  const hasHistory = stats.totalAnalyzed > 0;

  const comparisonData = hasHistory
    ? [
        { category: 'Spam Emails', count: stats.totalSpam, fill: '#EF4444' },
        { category: 'Safe Emails (Ham)', count: stats.totalHam, fill: '#10B981' },
        { category: 'Total Scanned', count: stats.totalAnalyzed, fill: '#6366F1' },
      ]
    : [];

  const modelPerfData = Object.values(model.metrics).map((m) => ({
    name:
      m.key === 'multinomial_nb'
        ? 'Naive Bayes'
        : m.key === 'logistic_regression'
          ? 'Logistic Reg.'
          : 'Linear SVM',
    Accuracy: Number((m.accuracy * 100).toFixed(2)),
    Precision: Number((m.precision * 100).toFixed(2)),
    Recall: Number((m.recall * 100).toFixed(2)),
    F1: Number((m.f1 * 100).toFixed(2)),
  }));

  const distColors = ['#10B981', '#3B82F6', '#6366F1', '#F59E0B', '#EF4444'];

  const filteredRecent = stats.recentHistory.filter((item) => {
    if (recentFilter !== 'ALL' && item.prediction !== recentFilter) return false;
    if (recentSearch.trim()) {
      const q = recentSearch.trim().toLowerCase();
      return (
        item.subject.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.sender.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const renderEmptyChart = (title: string, description: string, ctaLabel: string, target: PageId) => (
    <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 px-5 text-center dark:border-[#1B2A4A]">
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        {description}
      </p>
      <button
        type="button"
        onClick={() => onNavigate(target)}
        className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-[#1B2A4A] dark:bg-[#091022] dark:text-slate-200 dark:hover:border-blue-500 dark:hover:text-blue-300"
      >
        {ctaLabel}
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  const ChartDownloadBtn = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title="Download chart data as CSV"
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-[#1B2A4A] dark:bg-[#091022] dark:text-slate-300 dark:hover:bg-[#111B33] whitespace-nowrap shrink-0"
    >
      <Download className="h-3 w-3" />
      CSV
    </button>
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-blue-50/60 to-indigo-50/60 p-6 dark:border-[#1B2A4A] dark:from-[#0E1A36] dark:via-[#0C1428] dark:to-[#1A1640] sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              AI Email Security Dashboard
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Monitor, Detect and Protect Your Inbox.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                Model loaded
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeMetrics.name}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{(activeMetrics.accuracy * 100).toFixed(2)}% test acc</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{clockText}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('detect')}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-5 text-xs font-semibold text-white transition-opacity hover:opacity-95 whitespace-nowrap"
            >
              Scan an Email
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white/90 px-4 text-xs font-medium text-slate-700 transition-colors hover:bg-white dark:border-[#24365E] dark:bg-[#091022]/80 dark:text-slate-200 dark:hover:bg-[#111B33] whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Dashboard
            </button>
          </div>
        </div>
      </section>

      {/* Date Filter Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1B2A4A] dark:bg-[#0C1428] xl:flex-row xl:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 pr-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Calendar className="h-3.5 w-3.5" />
            Database period:
          </span>
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-[#1B2A4A] dark:bg-[#091022]">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeDateFilter({ ...dateFilter, range: opt.id })}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  dateFilter.range === opt.id
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {dateFilter.range === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={dateFilter.from}
              onChange={(e) => onChangeDateFilter({ ...dateFilter, from: e.target.value })}
              className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100"
              aria-label="Start date"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={dateFilter.to}
              onChange={(e) => onChangeDateFilter({ ...dateFilter, to: e.target.value })}
              className="h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-900 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100"
              aria-label="End date"
            />
          </div>
        )}
      </div>

      {/* Six KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-blue-300 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:hover:border-blue-500/50">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Emails Scanned
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Mail className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {stats.totalAnalyzed.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            SQLite records · {stats.sourceBreakdown.singleSpam + stats.sourceBreakdown.singleHam} single ·{' '}
            {stats.sourceBreakdown.bulkSpam + stats.sourceBreakdown.bulkHam} bulk
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-red-300 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:hover:border-red-500/50">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Spam Emails Detected
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-600 dark:text-red-400">
              <ShieldAlert className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-red-600 dark:text-red-400 tabular-nums">
            {stats.totalSpam.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            SQLite records flagged SPAM
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-emerald-300 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:hover:border-emerald-500/50">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Safe Emails (Ham)
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {stats.totalHam.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            SQLite records classified HAM
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-indigo-300 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:hover:border-indigo-500/50">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Spam Detection Rate
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Activity className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {stats.spamPercentage.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Avg confidence {hasHistory ? `${stats.avgConfidence.toFixed(1)}%` : '—'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-purple-300 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:hover:border-purple-500/50">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Model Accuracy
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <Target className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
            {(activeMetrics.accuracy * 100).toFixed(2)}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Held-out test split ({model.datasetStats.testSize.toLocaleString()} SMS msgs)
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-cyan-300 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:hover:border-cyan-500/50">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Emails Scanned Today
            </span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:text-cyan-400">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {(stats.todayCount ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.todayTrendPct !== null
              ? `${stats.todayTrendPct >= 0 ? '+' : ''}${stats.todayTrendPct}% vs yesterday`
              : stats.latestDetection
                ? `Latest: ${stats.latestDetection.prediction} (${formatDateTime(stats.latestDetection.createdAt)})`
                : 'No scans recorded today yet'}
          </div>
        </div>
      </div>

      {/* Four Advanced Interactive Bar Graphs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* A. Daily Email Activity — Grouped Bar Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Daily Email Activity
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Grouped bar chart · Total, Spam, and Safe emails per day (SQLite)
              </p>
            </div>
            <ChartDownloadBtn
              disabled={stats.dailyActivity.length === 0}
              onClick={() =>
                exportChartRows(
                  'smartmail_daily_activity.csv',
                  ['date', 'total', 'spam', 'safe_ham'],
                  stats.dailyActivity.map((r) => [r.day, r.total, r.spam, r.ham])
                )
              }
            />
          </div>
          {stats.dailyActivity.length === 0 ? (
            renderEmptyChart(
              'No daily records in this period',
              'Scan an email or upload a CSV batch to populate daily grouped bars.',
              'Analyze First Email',
              'detect'
            )
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.dailyActivity} margin={{ top: 18, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="total" name="Scanned" fill="#6366F1" radius={[6, 6, 0, 0]} maxBarSize={26}>
                    <LabelList dataKey="total" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                  <Bar dataKey="spam" name="Spam" fill="#EF4444" radius={[6, 6, 0, 0]} maxBarSize={26}>
                    <LabelList dataKey="spam" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                  <Bar dataKey="ham" name="Safe (Ham)" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={26}>
                    <LabelList dataKey="ham" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* B. Spam vs Safe Comparison */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Spam vs Safe Comparison
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Comparison bar chart · Spam, Safe, and Total counts for selected period
              </p>
            </div>
            <ChartDownloadBtn
              disabled={!hasHistory}
              onClick={() =>
                exportChartRows(
                  'smartmail_spam_vs_safe.csv',
                  ['category', 'count'],
                  comparisonData.map((r) => [r.category, r.count])
                )
              }
            />
          </div>
          {!hasHistory ? (
            renderEmptyChart(
              'No comparison data yet',
              'Once emails are classified, Spam, Safe, and Total totals appear side by side.',
              'Scan an Email',
              'detect'
            )
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 18, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="category" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Emails" radius={[6, 6, 0, 0]} maxBarSize={68}>
                    {comparisonData.map((entry) => (
                      <Cell key={entry.category} fill={entry.fill} />
                    ))}
                    <LabelList dataKey="count" position="top" fill={labelColor} fontSize={12} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* C. Weekly Performance — Grouped Bar Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Weekly Performance
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Grouped bar chart · Weekly scanning, spam, and safe email totals
              </p>
            </div>
            <ChartDownloadBtn
              disabled={stats.weeklyActivity.length === 0}
              onClick={() =>
                exportChartRows(
                  'smartmail_weekly_performance.csv',
                  ['week', 'total', 'spam', 'safe_ham'],
                  stats.weeklyActivity.map((r) => [r.week, r.total, r.spam, r.ham])
                )
              }
            />
          </div>
          {stats.weeklyActivity.length === 0 ? (
            renderEmptyChart(
              'No weekly activity yet',
              'Weekly performance bars update dynamically from SQLite records.',
              'Open Bulk Detection',
              'bulk'
            )
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.weeklyActivity} margin={{ top: 18, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="week" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="total" name="Total" fill="#8B5CF6" radius={[6, 6, 0, 0]} maxBarSize={26}>
                    <LabelList dataKey="total" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                  <Bar dataKey="spam" name="Spam" fill="#EF4444" radius={[6, 6, 0, 0]} maxBarSize={26}>
                    <LabelList dataKey="spam" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                  <Bar dataKey="ham" name="Safe (Ham)" fill="#3B82F6" radius={[6, 6, 0, 0]} maxBarSize={26}>
                    <LabelList dataKey="ham" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* D. Monthly Analytics — Grouped Bar Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Monthly Analytics
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Grouped bar chart · Monthly email volume, spam, and safe counts
              </p>
            </div>
            <ChartDownloadBtn
              disabled={stats.monthlyActivity.length === 0}
              onClick={() =>
                exportChartRows(
                  'smartmail_monthly_analytics.csv',
                  ['month', 'total', 'spam', 'safe_ham'],
                  stats.monthlyActivity.map((r) => [r.month, r.total, r.spam, r.ham])
                )
              }
            />
          </div>
          {stats.monthlyActivity.length === 0 ? (
            renderEmptyChart(
              'No monthly records yet',
              'Monthly analytics appear automatically as scans accumulate across months.',
              'Analyze Email',
              'detect'
            )
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.monthlyActivity} margin={{ top: 18, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="total" name="Total" fill="#6366F1" radius={[6, 6, 0, 0]} maxBarSize={28}>
                    <LabelList dataKey="total" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                  <Bar dataKey="spam" name="Spam" fill="#EF4444" radius={[6, 6, 0, 0]} maxBarSize={28}>
                    <LabelList dataKey="spam" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                  <Bar dataKey="ham" name="Safe (Ham)" fill="#10B981" radius={[6, 6, 0, 0]} maxBarSize={28}>
                    <LabelList dataKey="ham" position="top" fill={labelColor} fontSize={10} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* E. Model Performance Comparison */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Model Performance Comparison
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Held-out test split metric · Not affected by date filter
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ChartDownloadBtn
                onClick={() =>
                  exportChartRows(
                    'smartmail_model_metrics.csv',
                    ['model', 'accuracy_pct', 'precision_pct', 'recall_pct', 'f1_pct'],
                    modelPerfData.map((m) => [m.name, m.Accuracy, m.Precision, m.Recall, m.F1])
                  )
                }
              />
              <button
                type="button"
                onClick={() => onNavigate('performance')}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400 whitespace-nowrap"
              >
                Inspect
              </button>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={modelPerfData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis domain={[75, 100]} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v) => `${v}%`} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Accuracy" fill="#3B82F6" radius={[5, 5, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Precision" fill="#10B981" radius={[5, 5, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Recall" fill="#F59E0B" radius={[5, 5, 0, 0]} maxBarSize={22} />
                <Bar dataKey="F1" fill="#8B5CF6" radius={[5, 5, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* F. Spam Probability Distribution */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Spam Probability Distribution
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                SQLite records · Distribution across 5 probability risk bands
              </p>
            </div>
            <ChartDownloadBtn
              disabled={!hasHistory}
              onClick={() =>
                exportChartRows(
                  'smartmail_probability_distribution.csv',
                  ['probability_band', 'zone', 'count'],
                  stats.spamDistribution.map((r) => [r.range, r.zone, r.count])
                )
              }
            />
          </div>
          {!hasHistory ? (
            renderEmptyChart(
              'No probability scores in this period',
              'Once emails are scored, their distribution from 0–20% to 80–100% appears here.',
              'Analyze First Email',
              'detect'
            )
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.spamDistribution} margin={{ top: 18, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="range" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" name="Messages" radius={[6, 6, 0, 0]} maxBarSize={48}>
                    {stats.spamDistribution.map((entry, idx) => (
                      <Cell key={entry.range} fill={distColors[idx] ?? '#3B82F6'} />
                    ))}
                    <LabelList dataKey="count" position="top" fill={labelColor} fontSize={11} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Recent Detection Activity Table */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-[#1B2A4A] dark:bg-[#0C1428]">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-[#1B2A4A] md:flex-row md:items-center">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Detection Activity
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Latest SQLite records within the selected date filter
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={recentSearch}
                onChange={(e) => setRecentSearch(e.target.value)}
                placeholder="Search recent..."
                className="h-9 w-44 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100"
              />
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-[#1B2A4A] dark:bg-[#091022]">
              {(['ALL', 'SPAM', 'HAM'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRecentFilter(tab)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    recentFilter === tab
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400 whitespace-nowrap"
            >
              View all
            </button>
          </div>
        </div>

        {filteredRecent.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            {stats.recentHistory.length === 0
              ? 'No detections logged in the selected date period yet.'
              : 'No recent records match your search or classification filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-[#1B2A4A] dark:text-slate-400">
                  <th className="px-6 py-3">Subject / Preview</th>
                  <th className="px-4 py-3">Classification</th>
                  <th className="px-4 py-3 text-right">Confidence</th>
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-6 py-3 text-right">Date &amp; Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1B2A4A]/70">
                {filteredRecent.map((item) => (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-[#111B33]/70"
                  >
                    <td className="max-w-md px-6 py-3">
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {item.subject || item.body}
                      </div>
                      {item.sender && (
                        <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          From: {item.sender}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          item.prediction === 'SPAM'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {item.prediction === 'SPAM' ? (
                          <ShieldAlert className="h-3.5 w-3.5" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        )}
                        {item.prediction}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {(item.confidence * 100).toFixed(1)}%
                    </td>
                    <td
                      className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${
                        item.riskLevel === 'High'
                          ? 'text-red-600 dark:text-red-400'
                          : item.riskLevel === 'Medium'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.riskLevel}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
