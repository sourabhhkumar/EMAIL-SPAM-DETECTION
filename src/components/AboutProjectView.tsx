import { Cpu, Database, Lock, ShieldCheck } from 'lucide-react';
import type { ModelSummary } from '../types';

interface AboutProjectViewProps {
  modelSummary: ModelSummary | null;
}

export function AboutProjectView({ modelSummary }: AboutProjectViewProps) {
  const ds = modelSummary?.datasetStats;
  const best = modelSummary ? modelSummary.metrics[modelSummary.bestModel] : null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white via-blue-50/60 to-indigo-50/60 p-6 dark:border-[#1B2A4A] dark:from-[#0E1A36] dark:via-[#0C1428] dark:to-[#18153A] sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              SmartMail AI
            </h2>
            <p className="mt-1 text-sm font-medium text-blue-700 dark:text-blue-300">
              Intelligent Email Security. Smarter Decisions.
            </p>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              SmartMail AI is an end-to-end machine learning spam detection platform that combines
              Natural Language Processing, TF-IDF feature extraction, and three benchmarked
              supervised classifiers with supplementary rule-based phishing indicators.
            </p>
            <p className="mt-2 max-w-3xl text-xs leading-relaxed text-amber-800 dark:text-amber-300">
              Dataset note: The default bundled corpus is the public UCI SMS Spam Collection
              (SMS-style messages, not a dedicated enterprise email corpus). You can upload an
              email-specific labeled CSV such as Enron-Spam anytime in Model Performance.
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <Cpu className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            Leak-Free ML Pipeline
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Data is deduplicated and split 80/20 with stratification before fitting the TF-IDF
            vectorizer. Multinomial Naive Bayes, Logistic Regression, and Linear SVM (with Platt
            probability calibration) are evaluated honestly on the untouched test split.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <Database className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            SQLite Local Persistence
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Every saved single scan and bulk CSV classification is stored locally in{' '}
            <code className="font-mono text-[11px]">database/history.db</code> using parameterized
            queries, powering real-time daily, weekly, monthly, and probability-distribution charts.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
          <Lock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white">
            Explainable Decisions
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Rather than relying on static keyword lists, predictions display the exact weighted
            TF-IDF × model-weight contributions (or Naive Bayes log-odds deltas) that pushed each
            message toward spam or ham.
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Current Training &amp; Architecture Summary
        </h3>
        <div className="mt-4 divide-y divide-slate-100 text-sm dark:divide-[#1B2A4A]">
          <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row">
            <span className="text-slate-500 dark:text-slate-400">Training Corpus</span>
            <span className="font-medium text-slate-900 dark:text-white">
              {ds ? ds.sourceName : 'UCI SMS Spam Collection'}
            </span>
          </div>
          <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row">
            <span className="text-slate-500 dark:text-slate-400">Unique Clean Messages</span>
            <span className="font-mono text-slate-900 dark:text-white tabular-nums">
              {ds ? `${ds.totalCleanRows.toLocaleString()} (${ds.spamCount} spam / ${ds.hamCount} ham)` : '—'}
            </span>
          </div>
          <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row">
            <span className="text-slate-500 dark:text-slate-400">Best Held-Out Model</span>
            <span className="font-medium text-slate-900 dark:text-white tabular-nums">
              {best ? `${best.name} (${(best.accuracy * 100).toFixed(2)}% acc · ${(best.f1 * 100).toFixed(2)}% F1)` : '—'}
            </span>
          </div>
          <div className="flex flex-col justify-between gap-1 py-3 sm:flex-row">
            <span className="text-slate-500 dark:text-slate-400">Standalone Python / Streamlit Project</span>
            <span className="font-mono text-xs text-slate-700 dark:text-slate-300">
              SmartMail_AI/ (scikit-learn, pandas, numpy, nltk, streamlit, plotly)
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
