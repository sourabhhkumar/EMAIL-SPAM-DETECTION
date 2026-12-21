import { useCallback, useEffect, useState } from 'react';
import { Download, Search, ShieldAlert, ShieldCheck, Trash2, X } from 'lucide-react';
import { api, formatDateTime, triggerCsvDownload } from '../api';
import type { HistoryRecord } from '../types';

interface HistoryViewProps {
  refreshSignal: number;
  onChanged: () => void;
}

export function HistoryView({ refreshSignal, onChanged }: HistoryViewProps) {
  const [items, setItems] = useState<HistoryRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'SPAM' | 'HAM'>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'confidence_desc' | 'spam_prob_desc'>('newest');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [selected, setSelected] = useState<HistoryRecord | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getHistory({
        search,
        prediction: filter,
        from: fromDate || undefined,
        to: toDate || undefined,
        sortBy,
        limit: 200,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load detection history.');
    } finally {
      setLoading(false);
    }
  }, [search, filter, fromDate, toDate, sortBy]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHistory();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadHistory, refreshSignal]);

  async function handleDelete(id: number) {
    try {
      await api.deleteHistoryItem(id);
      if (selected?.id === id) setSelected(null);
      await loadHistory();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete record.');
    }
  }

  async function handleClearAll() {
    setClearing(true);
    try {
      await api.clearHistory();
      setConfirmClear(false);
      setSelected(null);
      await loadHistory();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to clear history.');
    } finally {
      setClearing(false);
    }
  }

  function handleExportCsv() {
    const esc = (v: string | number) => {
      const s = String(v ?? '');
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['id', 'created_at', 'source', 'sender', 'prediction', 'confidence_pct', 'spam_probability_pct', 'risk_level', 'model_used', 'subject', 'body'];
    const lines = items.map((r) =>
      [
        r.id,
        r.createdAt,
        r.source,
        r.sender,
        r.prediction,
        (r.confidence * 100).toFixed(2),
        (r.spamProbability * 100).toFixed(2),
        r.riskLevel,
        r.modelUsed,
        r.subject,
        r.body,
      ]
        .map(esc)
        .join(',')
    );
    triggerCsvDownload(
      `smartmail_history_${new Date().toISOString().slice(0, 10)}.csv`,
      [header.join(','), ...lines].join('\n')
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Detection History
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            Persistent SQLite archive ({total.toLocaleString()} matching record{total === 1 ? '' : 's'})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:text-slate-200 dark:hover:bg-[#111B33] whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          {!confirmClear ? (
            <button
              type="button"
              disabled={total === 0}
              onClick={() => setConfirmClear(true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 bg-white px-3.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/50 dark:bg-[#0C1428] dark:text-red-400 dark:hover:bg-red-950/30 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear History
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 dark:border-red-800 dark:bg-red-950/40">
              <span className="text-xs font-medium text-red-800 dark:text-red-200">
                Delete all records?
              </span>
              <button
                type="button"
                disabled={clearing}
                onClick={handleClearAll}
                className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {clearing ? 'Deleting...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters & Sort */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-[#1B2A4A] dark:bg-[#0C1428] lg:flex-row lg:items-center">
        <div className="relative flex-1 lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sender, subject, body, or model..."
            className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              aria-label="Filter from date"
              className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-700 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-200"
            />
            <span className="text-slate-400">–</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              aria-label="Filter to date"
              className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-xs text-slate-700 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-200"
            />
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="rounded-md px-2 py-1 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Clear
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort records"
            className="h-10 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-200"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="confidence_desc">Highest confidence</option>
            <option value="spam_prob_desc">Highest spam probability</option>
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-[#1B2A4A] dark:bg-[#091022]">
            {(['ALL', 'SPAM', 'HAM'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {tab === 'ALL' ? 'All Records' : tab === 'SPAM' ? 'Spam Only' : 'Ham Only'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Records Table */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-[#1E2B45] dark:bg-[#0E1629]">
        {loading && items.length === 0 ? (
          <div className="space-y-3 p-6 animate-pulse">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-10 rounded bg-slate-100 dark:bg-[#131E35]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No matching records found
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {search || filter !== 'ALL'
                ? 'Try clearing your search query or switching the classification filter.'
                : 'Analyze an email or save a bulk CSV batch to build your detection log.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-[#1E2B45] dark:text-slate-400">
                  <th className="px-6 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Message</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3 text-right">Confidence</th>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E2B45]/70">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelected(item)}
                    className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-[#131E35]/60"
                  >
                    <td className="px-6 py-3 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="max-w-sm px-4 py-3">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.subject || item.body}
                      </div>
                      {item.subject && (
                        <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {item.body}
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
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {item.modelUsed}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {item.source}
                    </td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(item.id);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                        aria-label={`Delete record ${item.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Slide-over detail inspection drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={() => setSelected(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl dark:border-[#1E2B45] dark:bg-[#0B1221]">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-[#1E2B45]">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Record #{selected.id}
                </h3>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatDateTime(selected.createdAt)} · {selected.source}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close detail panel"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6 text-sm">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-[#1E2B45]">
                <span
                  className={`inline-flex items-center gap-2 font-display text-lg font-bold ${
                    selected.prediction === 'SPAM'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {selected.prediction === 'SPAM' ? (
                    <ShieldAlert className="h-5 w-5" />
                  ) : (
                    <ShieldCheck className="h-5 w-5" />
                  )}
                  {selected.prediction}
                </span>
                <div className="text-right font-mono text-xs tabular-nums">
                  <div className="text-base font-semibold text-slate-900 dark:text-white">
                    {(selected.confidence * 100).toFixed(1)}%
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">{selected.riskLevel} risk</div>
                </div>
              </div>

              {selected.sender && (
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Sender Address
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-800 dark:text-slate-200 break-all">
                    {selected.sender}
                  </p>
                </div>
              )}

              {selected.subject && (
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Subject
                  </div>
                  <p className="mt-1 font-medium text-slate-900 dark:text-white">
                    {selected.subject}
                  </p>
                </div>
              )}

              {selected.securityCategories && selected.securityCategories.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Supplementary Heuristic Indicators
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-amber-700 dark:text-amber-300">
                    {selected.securityCategories.map((cat) => (
                      <li key={cat}>{cat}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Original Message
                </div>
                <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:bg-[#080D1A] dark:text-slate-300">
                  {selected.body}
                </p>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Normalized Text (TF-IDF Input)
                </div>
                <p className="mt-1 rounded-lg bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-600 dark:bg-[#080D1A] dark:text-slate-400">
                  {selected.cleanedText || '—'}
                </p>
              </div>

              {selected.topIndicators.length > 0 && (
                <div>
                  <div className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Top Contributing Features ({selected.modelUsed})
                  </div>
                  <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-[#1E2B45] dark:border-[#1E2B45]">
                    {selected.topIndicators.slice(0, 8).map((ind) => (
                      <div
                        key={ind.token}
                        className="flex items-center justify-between px-3 py-2 text-xs"
                      >
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {ind.token}
                        </span>
                        <span
                          className={`font-mono font-medium tabular-nums ${
                            ind.contribution >= 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {ind.contribution >= 0 ? '+' : ''}
                          {ind.contribution.toFixed(4)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 px-6 py-4 dark:border-[#1E2B45]">
              <button
                type="button"
                onClick={() => void handleDelete(selected.id)}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" />
                Delete This Record
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
