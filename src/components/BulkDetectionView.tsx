import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { api, triggerCsvDownload } from '../api';
import type { BulkResultPayload, ModelSummary } from '../types';

interface BulkDetectionViewProps {
  modelSummary: ModelSummary | null;
  onSavedHistory: () => void;
}

const SAMPLE_BULK_CSV = `subject,message
"Claim your reward","Congratulations! You have won $5,000 cash. Call 08005550199 now to claim your free prize."
"Meeting agenda","Hi team, please review the attached quarterly roadmap before Thursday's standup."
"Urgent account notice","Your mobile account qualifies for FREE bonus credit. Text WIN to 88212 immediately."
"Lunch catchup","Are you free for coffee near the station around 12:30 today?"
"Exclusive offer","Limited time ONLY: get 90% discount voucher at www.promo-deals-now.example click here!"
"Invoice confirmation","Thank you for your payment. Receipt #4821 has been recorded for your project folder."`;

export function BulkDetectionView({ modelSummary, onSavedHistory }: BulkDetectionViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [csvContent, setCsvContent] = useState<string>('');
  const [saveToHistory, setSaveToHistory] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<BulkResultPayload | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'SPAM' | 'HAM'>('ALL');
  const [search, setSearch] = useState('');
  const [dragActive, setDragActive] = useState(false);

  async function processFile(file: File) {
    setError(null);
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setError('Please upload a valid .csv file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('CSV file must be smaller than 10 MB.');
      return;
    }
    try {
      const text = await file.text();
      setFileName(file.name);
      setCsvContent(text);
      setPayload(null);
    } catch {
      setError('Failed to read the selected CSV file.');
    }
  }

  async function handleRunBatch() {
    if (!csvContent.trim()) {
      setError('Select a CSV file first before running bulk classification.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await api.predictBulk({
        csvContent,
        modelKey: modelSummary?.activeModel,
        saveToHistory,
      });
      setPayload(data);
      setFilter('ALL');
      setSearch('');
      if (data.savedToHistory) {
        onSavedHistory();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk detection failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleLoadSampleCsv() {
    setFileName('sample_emails.csv');
    setCsvContent(SAMPLE_BULK_CSV);
    setError(null);
    setPayload(null);
  }

  const filteredResults = payload
    ? payload.results.filter((row) => {
        if (filter !== 'ALL' && row.prediction !== filter) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            row.subject.toLowerCase().includes(q) ||
            row.text.toLowerCase().includes(q) ||
            row.suspiciousIndicators.some((ind) => ind.toLowerCase().includes(q))
          );
        }
        return true;
      })
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Bulk Email Detection
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Upload a CSV containing columns such as <code className="font-mono text-xs">text</code>,{' '}
            <code className="font-mono text-xs">message</code>, or{' '}
            <code className="font-mono text-xs">email</code> (plus optional{' '}
            <code className="font-mono text-xs">subject</code>) to classify up to 1,000 rows at once.
          </p>
        </div>
        <button
          type="button"
          onClick={() => triggerCsvDownload('smartmail_sample_emails.csv', SAMPLE_BULK_CSV)}
          className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#1E2B45] dark:bg-[#0E1629] dark:text-slate-200 dark:hover:bg-[#131E35] whitespace-nowrap sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" />
          Download Sample CSV
        </button>
      </div>

      {/* Upload Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1E2B45] dark:bg-[#0E1629]">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void processFile(file);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
            dragActive
              ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-500/10'
              : 'border-slate-200 bg-slate-50/70 dark:border-[#1E2B45] dark:bg-[#080D1A]/60'
          }`}
        >
          <Upload className="h-8 w-8 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />
          <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
            {fileName ? `Selected: ${fileName}` : 'Drop a CSV file here, or browse from your device'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Accepted formats: .csv up to 10 MB · UTF-8 recommended
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void processFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1E2B45] dark:bg-[#0E1629] dark:text-slate-200 dark:hover:bg-[#131E35]"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Choose CSV File
            </button>
            <button
              type="button"
              onClick={handleLoadSampleCsv}
              className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
            >
              Load built-in demo batch (6 rows)
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={saveToHistory}
              onChange={(e) => setSaveToHistory(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-[#080D1A]"
            />
            Persist analyzed batch into SQLite history
          </label>

          <button
            type="button"
            disabled={loading || !csvContent}
            onClick={handleRunBatch}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? 'Classifying batch...' : 'Analyze CSV Batch'}
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Results Area */}
      {payload && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1E2B45] dark:bg-[#0E1629]">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Total Processed
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                {payload.total.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1E2B45] dark:bg-[#0E1629]">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Spam Detected
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-red-600 dark:text-red-400 tabular-nums">
                {payload.spamCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1E2B45] dark:bg-[#0E1629]">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Legitimate (Ham)
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {payload.hamCount.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1E2B45] dark:bg-[#0E1629]">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Spam Ratio
              </div>
              <div className="mt-1.5 font-mono text-2xl font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                {payload.total > 0 ? ((payload.spamCount / payload.total) * 100).toFixed(1) : '0.0'}%
              </div>
            </div>
          </div>

          {payload.truncated && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              Batch exceeded 1,000 rows; only the first 1,000 valid messages were classified.
            </div>
          )}

          <section className="rounded-xl border border-slate-200 bg-white dark:border-[#1E2B45] dark:bg-[#0E1629]">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-[#1E2B45] lg:flex-row lg:items-center">
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-[#1E2B45] dark:bg-[#0B1221]">
                  {(['ALL', 'SPAM', 'HAM'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilter(tab)}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                        filter === tab
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      {tab === 'ALL' ? `All (${payload.total})` : tab === 'SPAM' ? `Spam (${payload.spamCount})` : `Ham (${payload.hamCount})`}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter rows..."
                    className="h-9 w-52 rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-[#1E2B45] dark:bg-[#080D1A] dark:text-slate-100"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  triggerCsvDownload(
                    `smartmail_analyzed_${new Date().toISOString().slice(0, 10)}.csv`,
                    payload.csvExport
                  )
                }
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Download Results CSV
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-[#1E2B45] dark:text-slate-400">
                    <th className="px-6 py-3">#</th>
                    <th className="px-4 py-3">Message</th>
                    <th className="px-4 py-3">Prediction</th>
                    <th className="px-4 py-3 text-right">Confidence</th>
                    <th className="px-4 py-3">Risk</th>
                    <th className="px-6 py-3">Top Spam Features</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E2B45]/70">
                  {filteredResults.map((row) => (
                    <tr
                      key={row.rowIndex}
                      className="hover:bg-slate-50 dark:hover:bg-[#131E35]/60"
                    >
                      <td className="px-6 py-3 font-mono text-xs text-slate-400 tabular-nums">
                        {row.rowIndex}
                      </td>
                      <td className="max-w-md px-4 py-3">
                        {row.subject && (
                          <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {row.subject}
                          </div>
                        )}
                        <div className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                          {row.text}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            row.prediction === 'SPAM'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {row.prediction === 'SPAM' ? (
                            <ShieldAlert className="h-3.5 w-3.5" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5" />
                          )}
                          {row.prediction}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {(row.confidence * 100).toFixed(1)}%
                      </td>
                      <td
                        className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${
                          row.riskLevel === 'High'
                            ? 'text-red-600 dark:text-red-400'
                            : row.riskLevel === 'Medium'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {row.riskLevel}
                      </td>
                      <td className="max-w-xs truncate px-6 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {row.suspiciousIndicators.length > 0
                          ? row.suspiciousIndicators.slice(0, 4).join(' · ')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                  {filteredResults.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                      >
                        No rows match the current search or classification filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
