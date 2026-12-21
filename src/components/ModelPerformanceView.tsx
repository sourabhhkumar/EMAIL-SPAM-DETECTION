import { useRef, useState } from 'react';
import { AlertTriangle, Check, Loader2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatDateTime } from '../api';
import type { ModelKey, ModelSummary } from '../types';

interface ModelPerformanceViewProps {
  modelSummary: ModelSummary | null;
  theme: 'dark' | 'light';
  onModelUpdated: (updated: ModelSummary) => void;
}

export function ModelPerformanceView({
  modelSummary,
  theme,
  onModelUpdated,
}: ModelPerformanceViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [inspectModel, setInspectModel] = useState<ModelKey>(
    modelSummary?.activeModel ?? 'logistic_regression'
  );
  const [switching, setSwitching] = useState<ModelKey | null>(null);
  const [retraining, setRetraining] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!modelSummary) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 rounded-xl border border-slate-200 bg-white dark:border-[#1E2B45] dark:bg-[#0E1629]" />
        <div className="h-80 rounded-xl border border-slate-200 bg-white dark:border-[#1E2B45] dark:bg-[#0E1629]" />
      </div>
    );
  }

  const isDark = theme === 'dark';
  const gridColor = isDark ? '#1E2B45' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const ds = modelSummary.datasetStats;
  const modelsList = Object.values(modelSummary.metrics);
  const inspected = modelSummary.metrics[inspectModel] ?? modelSummary.metrics[modelSummary.activeModel];
  const [[tn, fp], [fn, tp]] = inspected.confusionMatrix;
  const actualHam = tn + fp;
  const actualSpam = fn + tp;

  const chartData = modelsList.map((m) => ({
    name:
      m.key === 'multinomial_nb'
        ? 'Multinomial NB'
        : m.key === 'logistic_regression'
          ? 'Logistic Regression'
          : 'Linear SVM',
    Accuracy: Number((m.accuracy * 100).toFixed(2)),
    Precision: Number((m.precision * 100).toFixed(2)),
    Recall: Number((m.recall * 100).toFixed(2)),
    'F1 Score': Number((m.f1 * 100).toFixed(2)),
  }));

  async function handleSetActive(key: ModelKey) {
    setSwitching(key);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await api.setActiveModel(key);
      onModelUpdated(updated);
      setInspectModel(key);
      setStatusMessage(`${updated.metrics[key].name} is now the active classifier.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch active model.');
    } finally {
      setSwitching(null);
    }
  }

  async function handleRetrainFile(file: File) {
    setError(null);
    setStatusMessage(null);
    if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
      setError('Upload a valid labeled CSV file.');
      return;
    }
    setRetraining(true);
    try {
      const csvContent = await file.text();
      const updated = await api.retrainModels(csvContent, file.name);
      onModelUpdated(updated);
      setInspectModel(updated.activeModel);
      setStatusMessage(
        `Retrained all 3 classifiers on ${updated.datasetStats.totalCleanRows.toLocaleString()} unique rows from ${file.name}. Best F1 model: ${updated.metrics[updated.bestModel].name}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dataset retraining failed.');
    } finally {
      setRetraining(false);
    }
  }

  const maxSpamScore = Math.max(...ds.topSpamTerms.map((t) => t.score), 0.01);
  const maxHamScore = Math.max(...ds.topHamTerms.map((t) => t.score), 0.01);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Model Performance &amp; Dataset
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Honest held-out test metrics from a deterministic stratified 80/20 split with TF-IDF
          fitted strictly on training data.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          {statusMessage}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Dataset Summary Strip */}
      <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[#1E2B45] dark:bg-[#0E1629] lg:grid-cols-6">
        <div className="col-span-2 lg:col-span-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">Training Corpus</div>
          <div className="mt-1 truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
            {ds.sourceName}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Trained {formatDateTime(modelSummary.trainedAt)}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Clean Unique Rows</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
            {ds.totalCleanRows.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {ds.duplicatesRemoved} dupes removed
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Spam / Ham Split</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
            {ds.spamRatio.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {ds.spamCount} spam · {ds.hamCount} ham
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Train / Test Split</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
            {ds.trainSize} / {ds.testSize}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Stratified 80 / 20
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">TF-IDF Vocabulary</div>
          <div className="mt-1 font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
            {ds.vocabSize.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            Avg {ds.avgTokensPerMessage} terms/msg
          </div>
        </div>
      </div>

      {/* Model Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {modelsList.map((m) => {
          const isActive = modelSummary.activeModel === m.key;
          const isBest = modelSummary.bestModel === m.key;
          const isSelected = inspectModel === m.key;
          return (
            <div
              key={m.key}
              onClick={() => setInspectModel(m.key)}
              className={`cursor-pointer rounded-xl border p-5 transition-colors ${
                isSelected
                  ? 'border-blue-500 bg-white dark:border-blue-500 dark:bg-[#0E1629]'
                  : 'border-slate-200 bg-white hover:border-slate-300 dark:border-[#1E2B45] dark:bg-[#0E1629] dark:hover:border-slate-600'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    {m.name}
                  </h3>
                  <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {isBest ? 'Best F1 Score · ' : ''}
                    {m.trainingTimeMs} ms training
                  </div>
                </div>
                {isActive && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                    <Check className="h-3.5 w-3.5" />
                    Active
                  </span>
                )}
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {m.description}
              </p>

              <div className="mt-4 grid grid-cols-2 gap-y-2 border-t border-slate-100 pt-4 text-xs dark:border-[#1E2B45]">
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Accuracy </span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {(m.accuracy * 100).toFixed(2)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">F1 Score </span>
                  <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                    {(m.f1 * 100).toFixed(2)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Precision </span>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                    {(m.precision * 100).toFixed(2)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400">Recall </span>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                    {(m.recall * 100).toFixed(2)}%
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={isActive || switching === m.key}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleSetActive(m.key);
                }}
                className={`mt-4 inline-flex h-9 w-full items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-slate-100 text-slate-500 dark:bg-[#131E35] dark:text-slate-400'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                {switching === m.key ? 'Switching...' : isActive ? 'Currently Active' : 'Set as Active Model'}
              </button>
            </div>
          );
        })}
      </div>

      {/* Comparison Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1E2B45] dark:bg-[#0E1629]">
        <div className="mb-4">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Accuracy, Precision, Recall &amp; F1 Comparison
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Spam-class performance evaluated on the identical {ds.testSize.toLocaleString()}-message test split
          </p>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis dataKey="name" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis domain={[75, 100]} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0E1629' : '#FFFFFF',
                  border: `1px solid ${isDark ? '#1E2B45' : '#CBD5E1'}`,
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
                formatter={(v) => `${v}%`}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="Accuracy" fill="#3B82F6" radius={[4, 4, 0, 0]} maxBarSize={36} />
              <Bar dataKey="Precision" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={36} />
              <Bar dataKey="Recall" fill="#F59E0B" radius={[4, 4, 0, 0]} maxBarSize={36} />
              <Bar dataKey="F1 Score" fill="#6366F1" radius={[4, 4, 0, 0]} maxBarSize={36} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Confusion Matrix & Classification Report */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1E2B45] dark:bg-[#0E1629] lg:col-span-5">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Confusion Matrix — {inspected.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any model card above to inspect its error matrix
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div />
            <div className="py-1 font-medium text-slate-500 dark:text-slate-400">Predicted Ham</div>
            <div className="py-1 font-medium text-slate-500 dark:text-slate-400">Predicted Spam</div>

            <div className="flex items-center justify-end pr-2 font-medium text-slate-500 dark:text-slate-400">
              Actual Ham
            </div>
            <div className="rounded-lg bg-emerald-500/15 py-5 text-emerald-800 dark:text-emerald-200">
              <div className="font-mono text-2xl font-bold tabular-nums">{tn}</div>
              <div className="mt-1 text-[11px] opacity-80 tabular-nums">
                TN · {((tn / Math.max(1, actualHam)) * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg bg-red-500/10 py-5 text-red-700 dark:text-red-300">
              <div className="font-mono text-2xl font-bold tabular-nums">{fp}</div>
              <div className="mt-1 text-[11px] opacity-80 tabular-nums">
                FP · {((fp / Math.max(1, actualHam)) * 100).toFixed(1)}%
              </div>
            </div>

            <div className="flex items-center justify-end pr-2 font-medium text-slate-500 dark:text-slate-400">
              Actual Spam
            </div>
            <div className="rounded-lg bg-amber-500/12 py-5 text-amber-800 dark:text-amber-200">
              <div className="font-mono text-2xl font-bold tabular-nums">{fn}</div>
              <div className="mt-1 text-[11px] opacity-80 tabular-nums">
                FN · {((fn / Math.max(1, actualSpam)) * 100).toFixed(1)}%
              </div>
            </div>
            <div className="rounded-lg bg-blue-500/18 py-5 text-blue-800 dark:text-blue-200">
              <div className="font-mono text-2xl font-bold tabular-nums">{tp}</div>
              <div className="mt-1 text-[11px] opacity-80 tabular-nums">
                TP · {((tp / Math.max(1, actualSpam)) * 100).toFixed(1)}%
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1E2B45] dark:bg-[#0E1629] lg:col-span-7">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Classification Report — {inspected.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Detailed per-class metrics computed directly on the held-out test set
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 dark:border-[#1E2B45] dark:text-slate-400">
                  <th className="py-2.5 pr-4">Class</th>
                  <th className="px-3 py-2.5 text-right">Precision</th>
                  <th className="px-3 py-2.5 text-right">Recall</th>
                  <th className="px-3 py-2.5 text-right">F1 Score</th>
                  <th className="py-2.5 pl-3 text-right">Support</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-xs dark:divide-[#1E2B45]/70 tabular-nums">
                {[
                  { label: 'Ham (Legitimate)', data: inspected.report.ham },
                  { label: 'Spam', data: inspected.report.spam },
                  { label: 'Macro Avg', data: inspected.report.macroAvg },
                  { label: 'Weighted Avg', data: inspected.report.weightedAvg },
                ].map(({ label, data }) => (
                  <tr key={label}>
                    <td className="py-3 pr-4 font-sans text-xs font-medium text-slate-900 dark:text-slate-100">
                      {label}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                      {(data.precision * 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-3 text-right text-slate-700 dark:text-slate-300">
                      {(data.recall * 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900 dark:text-white">
                      {(data.f1 * 100).toFixed(2)}%
                    </td>
                    <td className="py-3 pl-3 text-right text-slate-500 dark:text-slate-400">
                      {data.support.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Top Learned Vocabulary Terms */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1E2B45] dark:bg-[#0E1629]">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Strongest Spam Terms (Naive Bayes log-odds)
          </h3>
          <div className="mt-4 space-y-2.5">
            {ds.topSpamTerms.slice(0, 8).map((item) => (
              <div key={item.term} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-mono text-slate-800 dark:text-slate-200">{item.term}</span>
                  <span className="font-mono text-red-600 dark:text-red-400 tabular-nums">
                    +{item.score.toFixed(2)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#080D1A]">
                  <div
                    className="h-full bg-red-500"
                    style={{ width: `${Math.max(6, (item.score / maxSpamScore) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1E2B45] dark:bg-[#0E1629]">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Strongest Legitimate (Ham) Terms
          </h3>
          <div className="mt-4 space-y-2.5">
            {ds.topHamTerms.slice(0, 8).map((item) => (
              <div key={item.term} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-mono text-slate-800 dark:text-slate-200">{item.term}</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {item.score.toFixed(2)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[#080D1A]">
                  <div
                    className="h-full bg-emerald-500"
                    style={{ width: `${Math.max(6, (item.score / maxHamScore) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Custom Dataset Upload & Retraining */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1E2B45] dark:bg-[#0E1629]">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Retrain on Custom CSV Dataset
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Upload any public spam dataset (such as the UCI SMS Spam Collection or Enron-Spam)
              formatted as CSV with a label column (<code className="font-mono">label</code> or{' '}
              <code className="font-mono">category</code> containing <code className="font-mono">spam</code> /{' '}
              <code className="font-mono">ham</code>) and a text column (
              <code className="font-mono">text</code>, <code className="font-mono">message</code>, or{' '}
              <code className="font-mono">email</code>).
            </p>
          </div>
          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleRetrainFile(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={retraining}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-[#1E2B45] dark:bg-[#080D1A] dark:text-slate-200 dark:hover:bg-[#131E35] whitespace-nowrap"
            >
              {retraining ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {retraining ? 'Training models...' : 'Upload Dataset CSV'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
