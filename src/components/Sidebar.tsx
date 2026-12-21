import {
  BarChart3,
  Clock,
  FileSpreadsheet,
  Info,
  LayoutDashboard,
  ScanSearch,
  Settings,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ModelSummary, PageId } from '../types';

interface SidebarProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  modelSummary: ModelSummary | null;
}

const PRIMARY_NAV: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'detect', label: 'Email Detection', icon: ScanSearch },
  { id: 'bulk', label: 'Bulk Detection', icon: FileSpreadsheet },
  { id: 'history', label: 'Detection History', icon: Clock },
  { id: 'performance', label: 'Model Performance', icon: BarChart3 },
  { id: 'insights', label: 'Security Insights', icon: ShieldAlert },
];

const SECONDARY_NAV: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'about', label: 'About Project', icon: Info },
];

export function Sidebar({
  activePage,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  modelSummary,
}: SidebarProps) {
  const activeMetrics = modelSummary ? modelSummary.metrics[modelSummary.activeModel] : null;

  const renderLink = ({ id, label, icon: Icon }: (typeof PRIMARY_NAV)[number]) => {
    const isActive = activePage === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => {
          onNavigate(id);
          onCloseMobile();
        }}
        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap ${
          isActive
            ? 'bg-gradient-to-r from-blue-600/15 to-indigo-600/10 text-blue-700 dark:from-blue-500/20 dark:to-indigo-500/15 dark:text-blue-300'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[#111B33] dark:hover:text-slate-100'
        }`}
        aria-current={isActive ? 'page' : undefined}
      >
        <Icon
          className={`h-4 w-4 shrink-0 ${
            isActive ? 'text-blue-600 dark:text-blue-400' : 'text-slate-400 dark:text-slate-500'
          }`}
          strokeWidth={2}
        />
        <span className="truncate">{label}</span>
      </button>
    );
  };

  const content = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white dark:border-[#1B2A4A] dark:bg-[#091022]">
      <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-[#1B2A4A]">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm shadow-blue-900/30">
            <ShieldCheck className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
            SmartMail AI
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 lg:hidden"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        <div className="space-y-1">{PRIMARY_NAV.map(renderLink)}</div>

        <div className="mt-6 space-y-1 border-t border-slate-200 pt-4 dark:border-[#1B2A4A]">
          {SECONDARY_NAV.map(renderLink)}
        </div>
      </nav>

      <div className="border-t border-slate-200 px-5 py-4 text-xs dark:border-[#1B2A4A]">
        <div className="font-medium text-slate-900 dark:text-slate-200">
          {activeMetrics ? activeMetrics.name : 'Loading classifier...'}
        </div>
        {activeMetrics && modelSummary && (
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{(activeMetrics.accuracy * 100).toFixed(1)}% test acc</span>
            <span aria-hidden="true">·</span>
            <span>{modelSummary.datasetStats.totalCleanRows.toLocaleString()} msgs</span>
          </div>
        )}
        <div className="mt-1 text-slate-500 dark:text-slate-400">
          SQLite local storage
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-64 max-w-[82vw]">{content}</aside>
        </div>
      )}
    </>
  );
}
