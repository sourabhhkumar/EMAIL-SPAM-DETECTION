import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import { api, formatDateTime } from '../api';
import type { ModelKey, ModelSummary, SystemStatus } from '../types';

interface SettingsViewProps {
  theme: 'dark' | 'light';
  onChangeTheme: (next: 'dark' | 'light') => void;
  modelSummary: ModelSummary | null;
  onModelUpdated: (updated: ModelSummary) => void;
  onHistoryCleared: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsView({
  theme,
  onChangeTheme,
  modelSummary,
  onModelUpdated,
  onHistoryCleared,
}: SettingsViewProps) {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [switching, setSwitching] = useState<ModelKey | null>(null);
  const [threshold, setThreshold] = useState(0.5);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmResetSettings, setConfirmResetSettings] = useState(false);
  const [resettingSettings, setResettingSettings] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshStatus() {
    setChecking(true);
    try {
      const res = await api.getSystemStatus();
      setStatus(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check system status.');
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void refreshStatus();
    api
      .getSettings()
      .then((s) => setThreshold(s.spamThreshold))
      .catch(() => undefined);
  }, []);

  async function handleSelectTheme(next: 'dark' | 'light') {
    onChangeTheme(next);
    try {
      await api.updateSettings({ theme: next });
    } catch {
      // localStorage still retains preference even if backend persistence fails
    }
  }

  async function handleSaveThreshold() {
    setSavingThreshold(true);
    setError(null);
    setMessage(null);
    try {
      const saved = await api.updateSettings({ spamThreshold: threshold });
      setThreshold(saved.spamThreshold);
      setMessage(`Spam classification threshold saved to ${(saved.spamThreshold * 100).toFixed(0)}%.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save threshold.');
    } finally {
      setSavingThreshold(false);
    }
  }

  async function handleResetSettings() {
    setResettingSettings(true);
    setError(null);
    setMessage(null);
    try {
      const defaults = await api.resetSettings();
      setThreshold(defaults.spamThreshold);
      onChangeTheme(defaults.theme);
      setConfirmResetSettings(false);
      setMessage('Settings reset to defaults (50% threshold, dark theme).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset settings.');
    } finally {
      setResettingSettings(false);
    }
  }

  async function handleSelectModel(key: ModelKey) {
    setSwitching(key);
    setError(null);
    setMessage(null);
    try {
      const updated = await api.setActiveModel(key);
      onModelUpdated(updated);
      setMessage(`Active classifier updated to ${updated.metrics[key].name}.`);
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch model.');
    } finally {
      setSwitching(null);
    }
  }

  async function handleClearDb() {
    setClearing(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api.clearHistory();
      setConfirmClear(false);
      setMessage(`Deleted ${res.count} record(s) from SQLite history.`);
      onHistoryCleared();
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clear database.');
    } finally {
      setClearing(false);
    }
  }

  const StatusBadge = ({ ok, label }: { ok: boolean; label: string }) => (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
        ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
      }`}
    >
      {ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
      {label}
    </span>
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Settings &amp; System Monitoring
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Persistent configuration stored in SQLite, verified backend component health, and database tools.
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Real-checked System Monitoring */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-[#1B2A4A]">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Verified Component Status
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {status ? `Last checked ${formatDateTime(status.checkedAt)} · v${status.appVersion} · ${status.runtime}` : 'Checking backend...'}
            </p>
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={() => void refreshStatus()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-[#1B2A4A] dark:text-slate-200 dark:hover:bg-[#111B33]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            Re-check
          </button>
        </div>

        <div className="mt-4 divide-y divide-slate-100 text-xs dark:divide-[#1B2A4A]">
          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <div className="font-medium text-slate-900 dark:text-white">SQLite Database</div>
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {status ? `${status.database.path} · ${status.database.recordCount.toLocaleString()} rows · ${formatBytes(status.database.sizeBytes)}` : '—'}
              </div>
            </div>
            <StatusBadge
              ok={Boolean(status?.database.connected)}
              label={status?.database.connected ? 'Connected' : 'Unavailable'}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <div className="font-medium text-slate-900 dark:text-white">Trained ML Model Bundle</div>
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {status?.model.available ? `${status.model.activeModelName} · ${status.model.vocabSize.toLocaleString()} features` : 'models/model_bundle.json'}
              </div>
            </div>
            <StatusBadge
              ok={Boolean(status?.model.available)}
              label={status?.model.available ? 'Available' : 'Missing'}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div>
              <div className="font-medium text-slate-900 dark:text-white">Training Dataset CSV</div>
              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {status ? `${status.dataset.path} · ${formatBytes(status.dataset.sizeBytes)} · ${status.dataset.cleanRows.toLocaleString()} clean rows` : '—'}
              </div>
            </div>
            <StatusBadge
              ok={Boolean(status?.dataset.available)}
              label={status?.dataset.available ? 'Present' : 'Not found'}
            />
          </div>
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Theme Selection
        </h3>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void handleSelectTheme('dark')}
            className={`inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors ${
              theme === 'dark'
                ? 'border-blue-500 bg-blue-600/15 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1B2A4A] dark:text-slate-300 dark:hover:bg-[#111B33]'
            }`}
          >
            <Moon className="h-4 w-4" />
            Deep Navy (Dark)
          </button>
          <button
            type="button"
            onClick={() => void handleSelectTheme('light')}
            className={`inline-flex h-11 items-center gap-2 rounded-lg border px-4 text-xs font-semibold transition-colors ${
              theme === 'light'
                ? 'border-blue-500 bg-blue-50 text-blue-700'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-[#1B2A4A] dark:text-slate-300 dark:hover:bg-[#111B33]'
            }`}
          >
            <Sun className="h-4 w-4" />
            Crisp Light
          </button>
        </div>
      </section>

      {/* Classification Threshold */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Prediction Decision Threshold
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Minimum calibrated spam probability required to flag a message as SPAM. Stored persistently in SQLite.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <input
            type="range"
            min={0.2}
            max={0.9}
            step={0.05}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            aria-label="Spam classification threshold"
            className="w-64 accent-blue-600"
          />
          <span className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
            {(threshold * 100).toFixed(0)}%
          </span>
          <button
            type="button"
            disabled={savingThreshold}
            onClick={() => void handleSaveThreshold()}
            className="inline-flex h-9 items-center rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-50"
          >
            {savingThreshold ? 'Saving...' : 'Save Threshold'}
          </button>
        </div>
      </section>

      {/* Default Classifier */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Default Classification Model
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          {modelSummary &&
            Object.values(modelSummary.metrics).map((m) => {
              const isActive = modelSummary.activeModel === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  disabled={switching === m.key}
                  onClick={() => void handleSelectModel(m.key)}
                  className={`flex flex-col items-start rounded-lg border p-4 text-left transition-colors ${
                    isActive
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-500/10'
                      : 'border-slate-200 hover:border-slate-300 dark:border-[#1B2A4A] dark:hover:border-slate-600'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {m.name}
                    </span>
                    {isActive && <Check className="h-4 w-4 text-blue-600 dark:text-blue-400" />}
                  </div>
                  <span className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {(m.accuracy * 100).toFixed(2)}% acc · {(m.f1 * 100).toFixed(2)}% F1
                  </span>
                </button>
              );
            })}
        </div>
      </section>

      {/* Database Export, Clear & Reset Settings */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[#1B2A4A] dark:bg-[#0C1428]">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Database Export &amp; Reset Controls
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Download the full SQLite archive as CSV, clear saved scan history, or restore default settings.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <a
            href="/api/history/export"
            download
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#1B2A4A] dark:bg-[#091022] dark:text-slate-200 dark:hover:bg-[#111B33]"
          >
            <Download className="h-4 w-4" />
            Export Database CSV
          </a>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 px-4 text-xs font-semibold text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
            >
              <Trash2 className="h-4 w-4" />
              Reset SQLite History
            </button>
          ) : (
            <div className="inline-flex flex-wrap items-center gap-2.5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 dark:border-red-800 dark:bg-red-950/40">
              <span className="text-xs font-medium text-red-800 dark:text-red-200">
                Delete all history?
              </span>
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleClearDb()}
                className="rounded-md bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {clearing ? 'Clearing...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white/60 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}

          {!confirmResetSettings ? (
            <button
              type="button"
              onClick={() => setConfirmResetSettings(true)}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-amber-200 px-4 text-xs font-semibold text-amber-700 hover:bg-amber-50 dark:border-amber-900/50 dark:text-amber-300 dark:hover:bg-amber-950/30"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Settings
            </button>
          ) : (
            <div className="inline-flex flex-wrap items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 dark:border-amber-800 dark:bg-amber-950/40">
              <span className="text-xs font-medium text-amber-900 dark:text-amber-200">
                Restore defaults?
              </span>
              <button
                type="button"
                disabled={resettingSettings}
                onClick={() => void handleResetSettings()}
                className="rounded-md bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {resettingSettings ? 'Resetting...' : 'Confirm'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetSettings(false)}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white/60 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
