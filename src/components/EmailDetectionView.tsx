import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatDateTime } from '../api';
import type { ModelKey, ModelSummary, PredictionResult, SecurityScanResult } from '../types';

interface EmailDetectionViewProps {
  modelSummary: ModelSummary | null;
  theme: 'dark' | 'light';
  onSavedHistory: () => void;
}

const SAMPLE_EMAILS: { label: string; sender: string; subject: string; body: string }[] = [
  {
    label: 'Lottery Prize Spam',
    sender: 'winner-notice@claims-promo.xyz',
    subject: 'URGENT: You have won $10,000!',
    body: 'Congratulations! You have won $10,000. Click here to claim your free prize before midnight. Visit http://bit.ly/claim-now or call 08005550199 now.',
  },
  {
    label: 'Phishing Alert Spam',
    sender: 'account-security@gmail.com',
    subject: 'Verify your account immediately',
    body: 'FREE entry in our weekly cash draw! Your account will be locked unless you enter your password and text WIN to 87121 to claim £500 bonus credit.',
  },
  {
    label: 'Project Sync (Ham)',
    sender: 'alex.patel@company.org',
    subject: 'Tomorrow afternoon review',
    body: 'Hey, are we still meeting at 3pm tomorrow to go over the final slide deck? Let me know if you want me to bring printed copies.',
  },
  {
    label: 'Dinner Plans (Ham)',
    sender: 'maya.lin@example.com',
    subject: 'Re: Friday evening',
    body: 'Sounds good! I will pick up groceries on my way home after work and see you around 7. Text me if you need anything from the store.',
  },
];

const MODEL_OPTIONS: { key: ModelKey; short: string }[] = [
  { key: 'logistic_regression', short: 'Logistic Regression' },
  { key: 'multinomial_nb', short: 'Naive Bayes' },
  { key: 'linear_svm', short: 'Linear SVM' },
];

export function EmailDetectionView({
  modelSummary,
  theme,
  onSavedHistory,
}: EmailDetectionViewProps) {
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [selectedModel, setSelectedModel] = useState<ModelKey | undefined>(
    modelSummary?.activeModel
  );
  const [saveToHistory, setSaveToHistory] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PredictionResult | null>(null);
  const [security, setSecurity] = useState<SecurityScanResult | null>(null);
  const [analyzedAt, setAnalyzedAt] = useState<string | null>(null);
  const [showPreprocessing, setShowPreprocessing] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [sampleIdx, setSampleIdx] = useState(0);

  const effectiveModel = selectedModel ?? modelSummary?.activeModel ?? 'logistic_regression';
  const isDark = theme === 'dark';

  async function handleAnalyze(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    setSavedNotice(null);

    if (!subject.trim() && !body.trim()) {
      setError('Enter an email subject or message body before analyzing.');
      return;
    }

    setLoading(true);
    try {
      const response = await api.predict({
        sender,
        subject,
        body,
        modelKey: effectiveModel,
        saveToHistory,
      });
      setResult(response.result);
      setSecurity(response.security);
      setAnalyzedAt(response.analyzedAt);
      if (response.historyId !== null) {
        setSavedNotice(`Saved to history record #${response.historyId}`);
        onSavedHistory();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze message.');
    } finally {
      setLoading(false);
    }
  }

  function handleClear() {
    setSender('');
    setSubject('');
    setBody('');
    setResult(null);
    setSecurity(null);
    setAnalyzedAt(null);
    setError(null);
    setSavedNotice(null);
  }

  function handleLoadSample(sample: (typeof SAMPLE_EMAILS)[number]) {
    setSender(sample.sender);
    setSubject(sample.subject);
    setBody(sample.body);
    setError(null);
    setSavedNotice(null);
  }

  const attributionChartData = result
    ? result.topIndicators.slice(0, 8).map((item) => ({
        token: item.token,
        contribution: item.contribution,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Email Spam Detection
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Analyze sender address, subject, and message content with the trained TF-IDF classifier
          alongside supplementary rule-based security indicators.
        </p>
      </div>

      {/* Model switcher & sample buttons */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1 dark:border-[#1B2A4A] dark:bg-[#091022]"
          role="group"
          aria-label="Select classification model"
        >
          {MODEL_OPTIONS.map((opt) => {
            const active = effectiveModel === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSelectedModel(opt.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-blue-600 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.short}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Load sample:</span>
          {SAMPLE_EMAILS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => handleLoadSample(sample)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-300 whitespace-nowrap"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleAnalyze}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428] xl:col-span-6"
        >
          <div>
            <label
              htmlFor="email-sender"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Sender Address (optional)
            </label>
            <input
              id="email-sender"
              type="text"
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              maxLength={255}
              placeholder="e.g. billing-alert@example.com"
              className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <label
              htmlFor="email-subject"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Email Subject (optional)
            </label>
            <input
              id="email-subject"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={500}
              placeholder="e.g. Action required: Claim your reward"
              className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="email-body"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Email Content
              </label>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {body.length.toLocaleString()} / 20,000
              </span>
            </div>
            <textarea
              id="email-body"
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={20000}
              placeholder="Paste the full email body or SMS message text here..."
              className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-[#1B2A4A] dark:bg-[#060B18] dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={saveToHistory}
              onChange={(e) => setSaveToHistory(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-slate-600 dark:bg-[#060B18]"
            />
            Save scan record to SQLite history
          </label>

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {savedNotice && (
            <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {savedNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-5 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:opacity-60 sm:flex-none"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? 'Analyzing...' : 'Analyze Email'}
            </button>
            <button
              type="button"
              onClick={() => {
                const sample = SAMPLE_EMAILS[sampleIdx % SAMPLE_EMAILS.length];
                handleLoadSample(sample);
                setSampleIdx((i) => i + 1);
              }}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-blue-200 bg-blue-50/70 px-4 text-sm font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-800/60 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20"
            >
              Sample Email
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1B2A4A] dark:text-slate-300 dark:hover:bg-[#111B33]"
            >
              <Trash2 className="h-4 w-4" />
              Clear
            </button>
          </div>
        </form>

        {/* Results Column */}
        <div className="space-y-6 xl:col-span-6">
          {!result ? (
            <div className="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-[#1B2A4A] dark:bg-[#0C1428]">
              <ShieldCheck className="h-10 w-10 text-slate-300 dark:text-slate-600" strokeWidth={1.5} />
              <h3 className="mt-4 font-display text-base font-semibold text-slate-800 dark:text-slate-200">
                Ready to inspect
              </h3>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Paste an email or select a sample button above to run both ML classification and
                supplementary rule-based security indicator checks.
              </p>
            </div>
          ) : (
            <>
              {/* ML Prediction Card */}
              <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-[#1B2A4A]">
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                        result.prediction === 'SPAM'
                          ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                          : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {result.prediction === 'SPAM' ? (
                        <ShieldAlert className="h-6 w-6" />
                      ) : (
                        <ShieldCheck className="h-6 w-6" />
                      )}
                    </span>
                    <div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        ML Prediction · {result.modelName}
                      </div>
                      <div
                        className={`font-display text-2xl font-bold tracking-tight ${
                          result.prediction === 'SPAM'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {result.prediction === 'SPAM' ? 'SPAM Detected' : 'HAM — Legitimate'}
                      </div>
                      {analyzedAt && (
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400 tabular-nums">
                          Analyzed {formatDateTime(analyzedAt)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Confidence</div>
                    <div className="font-mono text-2xl font-semibold text-slate-900 dark:text-white tabular-nums">
                      {(result.confidence * 100).toFixed(1)}%
                    </div>
                    <div
                      className={`text-xs font-medium ${
                        result.riskLevel === 'High'
                          ? 'text-red-600 dark:text-red-400'
                          : result.riskLevel === 'Medium'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {result.riskLevel} risk
                    </div>
                  </div>
                </div>

                {result.prediction === 'HAM' && (
                  <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:bg-[#060B18] dark:text-slate-300">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                    <span>
                      A HAM classification is probabilistic and does not guarantee this message is
                      safe. Review sender authenticity and rule-based indicators below.
                    </span>
                  </div>
                )}

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      Spam Probability
                    </span>
                    <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums">
                      {(result.spamProbability * 100).toFixed(1)}% spam ·{' '}
                      {(result.hamProbability * 100).toFixed(1)}% ham
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#060B18]">
                    <div
                      className={`h-full transition-all duration-300 ${
                        result.spamProbability >= 0.72
                          ? 'bg-red-500'
                          : result.spamProbability >= 0.35
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.max(2, result.spamProbability * 100)}%` }}
                    />
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {result.explanation}
                </p>

                {attributionChartData.length > 0 && (
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={attributionChartData}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
                      >
                        <XAxis
                          type="number"
                          tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="token"
                          width={108}
                          tick={{ fill: isDark ? '#CBD5E1' : '#334155', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <ReferenceLine x={0} stroke={isDark ? '#334155' : '#CBD5E1'} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: isDark ? '#0C1428' : '#FFFFFF',
                            border: `1px solid ${isDark ? '#1B2A4A' : '#CBD5E1'}`,
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                          formatter={(value) => Number(value).toFixed(4)}
                        />
                        <Bar dataKey="contribution" radius={[3, 3, 3, 3]} maxBarSize={18}>
                          {attributionChartData.map((entry) => (
                            <Cell
                              key={entry.token}
                              fill={entry.contribution >= 0 ? '#EF4444' : '#10B981'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Preprocessing preview */}
                <div className="border-t border-slate-200 pt-4 dark:border-[#1B2A4A]">
                  <button
                    type="button"
                    onClick={() => setShowPreprocessing((prev) => !prev)}
                    className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700 hover:text-blue-600 dark:text-slate-300 dark:hover:text-blue-400"
                  >
                    <span>NLP Preprocessing Preview</span>
                    {showPreprocessing ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {showPreprocessing && (
                    <div className="mt-3 space-y-2 text-xs">
                      <p className="rounded-lg bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-700 dark:bg-[#060B18] dark:text-slate-300">
                        {result.preprocessing.normalized || '(empty after cleaning)'}
                      </p>
                      <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                        Raw tokens: <strong className="font-mono text-slate-800 dark:text-slate-200">{result.preprocessing.tokens.length}</strong> · After stopwords:{' '}
                        <strong className="font-mono text-slate-800 dark:text-slate-200">{result.preprocessing.filteredTokens.length}</strong>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Separate Supplementary Rule-Based Security Indicators Card */}
              {security && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        Supplementary Rule-Based Security Indicators
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Independent heuristic checks (URLs are never opened or fetched)
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {security.indicatorCount} flag{security.indicatorCount === 1 ? '' : 's'}
                    </span>
                  </div>

                  {security.senderWarning && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                      <strong>Sender notice:</strong> {security.senderWarning}
                    </div>
                  )}

                  {security.indicators.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No urgent payment, prize lure, password request, account verification,
                      financial fraud, or suspicious URL patterns matched.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {security.indicators.map((ind) => (
                        <div
                          key={ind.category}
                          className="rounded-lg border border-slate-200 p-3 dark:border-[#1B2A4A]"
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
                              {ind.severity}
                            </span>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                            {ind.matchedPhrases.join(' · ')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {ind.guidance}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
