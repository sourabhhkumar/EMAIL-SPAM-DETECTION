import { Menu, Moon, Sun } from 'lucide-react';
import type { PageId } from '../types';

interface TopBarProps {
  activePage: PageId;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onNavigate: (page: PageId) => void;
}

const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Dashboard',
  detect: 'Email Detection',
  bulk: 'Bulk Detection',
  history: 'Detection History',
  performance: 'Model Performance',
  insights: 'Security Insights',
  settings: 'Settings',
  about: 'About Project',
};

function formatToday(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function TopBar({
  activePage,
  theme,
  onToggleTheme,
  onOpenMobileMenu,
  onNavigate,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm dark:border-[#1B2A4A] dark:bg-[#060B18]/90 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-[#1B2A4A] dark:text-slate-300 dark:hover:bg-[#111B33] lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden text-slate-500 dark:text-slate-400 sm:inline whitespace-nowrap">
            SmartMail AI
          </span>
          <span className="hidden text-slate-300 dark:text-slate-600 sm:inline" aria-hidden="true">
            /
          </span>
          <h1 className="truncate font-display text-base font-semibold text-slate-900 dark:text-white">
            {PAGE_TITLES[activePage]}
          </h1>
          <span className="hidden text-slate-300 dark:text-slate-700 xl:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden font-mono text-xs text-slate-500 dark:text-slate-400 xl:inline whitespace-nowrap tabular-nums">
            {formatToday()}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#1B2A4A] dark:bg-[#0C1428] dark:text-slate-200 dark:hover:bg-[#111B33] whitespace-nowrap shrink-0"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-blue-600" />
          )}
          <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>

        {activePage !== 'detect' && (
          <button
            type="button"
            onClick={() => onNavigate('detect')}
            className="inline-flex h-10 items-center justify-center rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-xs font-semibold text-white transition-opacity hover:opacity-95 whitespace-nowrap shrink-0"
          >
            Analyze Email
          </button>
        )}
      </div>
    </header>
  );
}
