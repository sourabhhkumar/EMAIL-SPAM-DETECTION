/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { AboutProjectView } from './components/AboutProjectView';
import { BulkDetectionView } from './components/BulkDetectionView';
import { DashboardView } from './components/DashboardView';
import { EmailDetectionView } from './components/EmailDetectionView';
import { HistoryView } from './components/HistoryView';
import { ModelPerformanceView } from './components/ModelPerformanceView';
import { SecurityInsightsView } from './components/SecurityInsightsView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import type { DashboardPayload, DateRangePreset, ModelSummary, PageId } from './types';

function getInitialTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined') return 'dark';
  const stored = window.localStorage.getItem('smartmail_theme');
  if (stored === 'light' || stored === 'dark') return stored;
  return 'dark';
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>(getInitialTheme);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [dateFilter, setDateFilter] = useState<{ range: DateRangePreset; from: string; to: string }>({
    range: 'all',
    from: '',
    to: '',
  });
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historySignal, setHistorySignal] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('smartmail_theme', theme);
  }, [theme]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await api.getDashboard(dateFilter);
      setDashboard(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to SmartMail AI backend.');
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleDataChanged = useCallback(() => {
    setHistorySignal((s) => s + 1);
    void loadDashboard();
  }, [loadDashboard]);

  const handleModelUpdated = useCallback(
    (updated: ModelSummary) => {
      setDashboard((prev) => (prev ? { ...prev, model: updated } : prev));
      void loadDashboard();
    },
    [loadDashboard]
  );

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-slate-900 transition-colors duration-150 dark:bg-[#060B18] dark:text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        modelSummary={dashboard?.model ?? null}
      />

      <div className="flex min-h-screen flex-col lg:pl-64">
        <TopBar
          activePage={activePage}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={setActivePage}
        />

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {activePage === 'dashboard' && (
            <DashboardView
              data={dashboard}
              loading={loading}
              error={error}
              theme={theme}
              dateFilter={dateFilter}
              onChangeDateFilter={setDateFilter}
              onRefresh={loadDashboard}
              onNavigate={setActivePage}
            />
          )}

          {activePage === 'detect' && (
            <EmailDetectionView
              modelSummary={dashboard?.model ?? null}
              theme={theme}
              onSavedHistory={handleDataChanged}
            />
          )}

          {activePage === 'bulk' && (
            <BulkDetectionView
              modelSummary={dashboard?.model ?? null}
              onSavedHistory={handleDataChanged}
            />
          )}

          {activePage === 'history' && (
            <HistoryView refreshSignal={historySignal} onChanged={handleDataChanged} />
          )}

          {activePage === 'performance' && (
            <ModelPerformanceView
              modelSummary={dashboard?.model ?? null}
              theme={theme}
              onModelUpdated={handleModelUpdated}
            />
          )}

          {activePage === 'insights' && (
            <SecurityInsightsView theme={theme} refreshSignal={historySignal} />
          )}

          {activePage === 'settings' && (
            <SettingsView
              theme={theme}
              onChangeTheme={setTheme}
              modelSummary={dashboard?.model ?? null}
              onModelUpdated={handleModelUpdated}
              onHistoryCleared={handleDataChanged}
            />
          )}

          {activePage === 'about' && (
            <AboutProjectView modelSummary={dashboard?.model ?? null} />
          )}
        </main>
      </div>
    </div>
  );
}
