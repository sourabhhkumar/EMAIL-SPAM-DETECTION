import { useEffect, useState } from 'react';
import { AlertTriangle, Info, Loader2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api, formatDateTime } from '../api';
import type { SecurityInsightsSummary, SecurityScanResult } from '../types';

interface SecurityInsightsViewProps {
  theme: 'dark' | 'light';
  refreshSignal: number;
}

export function SecurityInsightsView({ theme, refreshSignal }: SecurityInsightsViewProps) {
  const [summary, setSummary] = useState<SecurityInsightsSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<SecurityScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isDark = theme === 'dark';

  useEffect(() => {
    setLoadingSummary(true);
    api
      .getSecurityInsights()
      .then((res) => setSummary(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load insights.'))
      .finally(() => setLoadingSummary(false));
  }, [refreshSignal]);

  async function handleScan(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!sender.trim() && !subject.trim() && !body.trim()) {
      setError('Enter a sender address, subject, or message content to inspect.');
      return;
    }
    setScanning(true);
    try {
      const res = await api.scanSecurity({ sender, subject, body });
      setScanResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inspection failed.');
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Security Insights
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Supplementary rule-based phishing &amp; fraud indicator analysis — strictly separated from
          machine learning predictions. URLs are inspected passively and never opened.
        </p>
      </div>

      {/* Honest safety disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-5 py-3.5 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          <strong>Important:</strong> Rule-based indicators supplement the ML classifier by catching
          known phishing phrases and suspicious link patterns. A <strong>HAM</strong> ML result or
          zero rule flags does <em>not</em> guarantee a message is safe.
        </span>
      </div>

      {/* Real SQLite Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Scanned History Sample</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
            {loadingSummary ? '—' : (summary?.totalScanned ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="text-xs text-slate-500 dark:text-slate-400">Flagged by Rule Engine</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
            {loadingSummary ? '—' : (summary?.flaggedByRules ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="text-xs text-slate-500 dark:text-slate-400">High-Risk ML Records</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-red-600 dark:text-red-400 tabular-nums">
            {loadingSummary ? '—' : (summary?.highRiskCount ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <div className="text-xs text-slate-500 dark:text-slate-400">HAM with Rule Warnings</div>
          <div className="mt-2 font-mono text-2xl font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
            {loadingSummary ? '—' : (summary?.hamWithWarnings ?? 0).toLocaleString()}
          </div>
        </div>
      </div>

      {/* Category & Suspicious Words Charts from SQLite */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Rule-Based Indicator Frequency
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Heuristic categories triggered across saved SQLite scans
          </p>
          {!summary || summary.topCategories.length === 0 ? (
            <div className="mt-4 flex h-52 items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 text-center text-xs text-slate-500 dark:border-[#1B2A4A] dark:text-slate-400">
              No heuristic warnings logged in SQLite history yet.
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.topCategories}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1B2A4A' : '#E2E8F0'} horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }} />
                  <YAxis type="category" dataKey="category" width={170} tick={{ fill: isDark ? '#CBD5E1' : '#334155', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0C1428' : '#FFFFFF',
                      border: `1px solid ${isDark ? '#1B2A4A' : '#CBD5E1'}`,
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Matches" fill="#6366F1" radius={[0, 4, 4, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Most Common Suspicious Tokens (SPAM)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Top spam-weighted TF-IDF terms across saved SPAM detections (SQLite)
          </p>
          {!summary || !summary.topSpamWords || summary.topSpamWords.length === 0 ? (
            <div className="mt-4 flex h-52 items-center justify-center rounded-lg border border-dashed border-slate-200 px-4 text-center text-xs text-slate-500 dark:border-[#1B2A4A] dark:text-slate-400">
              No spam-weighted token trends yet. Analyze emails to populate real token counts.
            </div>
          ) : (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.topSpamWords}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1B2A4A' : '#E2E8F0'} horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }} />
                  <YAxis type="category" dataKey="word" width={130} tick={{ fill: isDark ? '#CBD5E1' : '#334155', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0C1428' : '#FFFFFF',
                      border: `1px solid ${isDark ? '#1B2A4A' : '#CBD5E1'}`,
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Occurrences" fill="#EF4444" radius={[0, 4, 4, 0]} maxBarSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Standalone Passive Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleScan}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428] xl:col-span-6"
        >
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Interactive Rule-Based Content Inspector
          </h3>
          <div>
            <label htmlFor="sec-sender" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Sender Address (optional)
            </label>
            <input
              id="sec-sender"
              type="text"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="e.g. security-support@gmail.com"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="sec-subject" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Subject (optional)
            </label>
            <input
              id="sec-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Urgent payment overdue — verify your account"
              className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="sec-body" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Message Content
            </label>
            <textarea
              id="sec-body"
              rows={5}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Paste suspicious text or URLs for passive inspection..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={scanning}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
          >
            {scanning && <Loader2 className="h-4 w-4 animate-spin" />}
            Run Passive Inspection
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428] xl:col-span-6">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Inspection Report
          </h3>
          {!scanResult ? (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Checks for urgent payment demands, lottery/prize lures, credential requests, account
              verification traps, financial fraud phrases, sender anomalies, and risky URL patterns.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-[#1B2A4A]">
                <span className="inline-flex items-center gap-2 text-sm font-semibold">
                  {scanResult.indicatorCount > 0 || scanResult.senderWarning ? (
                    <>
                      <ShieldAlert className="h-4 w-4 text-amber-500" />
                      <span className="text-amber-600 dark:text-amber-400">
                        {scanResult.indicatorCount} rule categor{scanResult.indicatorCount === 1 ? 'y' : 'ies'} matched
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        No rule-based indicators triggered
                      </span>
                    </>
                  )}
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Rule weight score: {scanResult.ruleRiskScore}
                </span>
              </div>

              {scanResult.senderWarning && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                  <strong>Sender Check:</strong> {scanResult.senderWarning}
                </div>
              )}

              {scanResult.indicators.map((ind) => (
                <div
                  key={ind.category}
                  className="rounded-lg border border-slate-200 p-3.5 dark:border-[#1B2A4A]"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {ind.category}
                    </span>
                    <span
                      className={`font-medium ${
                        ind.severity === 'High'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {ind.severity} severity
                    </span>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {ind.matchedPhrases.join(' · ')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{ind.guidance}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Security Activity & Recommendations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428] lg:col-span-7">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Recent Security Activity
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Latest SPAM classifications or records with heuristic warnings (SQLite)
          </p>
          {!summary || !summary.recentFlagged || summary.recentFlagged.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              No flagged activity recorded yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100 dark:divide-[#1B2A4A]">
              {summary.recentFlagged.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {item.preview}
                    </div>
                    <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {item.sender ? `${item.sender} · ` : ''}
                      {item.categories.length > 0 ? item.categories.join(', ') : `${item.riskLevel} risk`}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                    <span className={item.prediction === 'SPAM' ? 'font-semibold text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'}>
                      {item.prediction} {(item.confidence * 100).toFixed(0)}%
                    </span>
                    <span className="text-[11px] text-slate-400">{formatDateTime(item.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428] lg:col-span-5">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Security Recommendations
          </h3>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <li>• Treat keyword and rule flags as risk signals — never as conclusive proof of malice.</li>
            <li>• Independently verify urgent payment, gift card, or password requests via official portals.</li>
            <li>• Inspect shortened, IP-hosted, or unencrypted HTTP URLs passively without clicking them.</li>
            <li>• Cross-check sender domains carefully when free webmail accounts claim official support roles.</li>
            <li>• Retrain on enterprise email corpora if deploying beyond short SMS-style messages.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
