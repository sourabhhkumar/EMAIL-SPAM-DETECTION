import type {
  AppSettings,
  BulkResultPayload,
  DashboardPayload,
  DateRangePreset,
  HistoryRecord,
  ModelKey,
  ModelSummary,
  PredictionResult,
  SecurityInsightsSummary,
  SecurityScanResult,
  SystemStatus,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getDashboard: (filter?: { range: DateRangePreset; from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (filter?.range) qs.set('range', filter.range);
    if (filter?.range === 'custom' && filter.from) qs.set('from', filter.from);
    if (filter?.range === 'custom' && filter.to) qs.set('to', filter.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<DashboardPayload>(`/api/dashboard${suffix}`);
  },

  getSystemStatus: () => requestJson<SystemStatus>('/api/system/status'),

  getSecurityInsights: () => requestJson<SecurityInsightsSummary>('/api/security/insights'),

  scanSecurity: (payload: { sender?: string; subject: string; body: string }) =>
    requestJson<SecurityScanResult>('/api/security/scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getModels: () => requestJson<ModelSummary>('/api/models'),

  setActiveModel: (modelKey: ModelKey) =>
    requestJson<ModelSummary>('/api/models/active', {
      method: 'POST',
      body: JSON.stringify({ modelKey }),
    }),

  retrainModels: (csvContent: string, fileName: string) =>
    requestJson<ModelSummary>('/api/models/retrain', {
      method: 'POST',
      body: JSON.stringify({ csvContent, fileName }),
    }),

  getSettings: () => requestJson<AppSettings>('/api/settings'),

  updateSettings: (patch: Partial<AppSettings>) =>
    requestJson<AppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),

  resetSettings: () =>
    requestJson<AppSettings>('/api/settings/reset', {
      method: 'POST',
    }),

  predict: (payload: {
    sender?: string;
    subject: string;
    body: string;
    modelKey?: ModelKey;
    threshold?: number;
    saveToHistory?: boolean;
  }) =>
    requestJson<{
      result: PredictionResult;
      security: SecurityScanResult;
      historyId: number | null;
      analyzedAt: string;
    }>('/api/predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  predictBulk: (payload: {
    csvContent: string;
    selectedColumn?: string;
    modelKey?: ModelKey;
    saveToHistory: boolean;
  }) =>
    requestJson<BulkResultPayload>('/api/predict/bulk', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getHistory: (params: {
    search?: string;
    prediction?: 'ALL' | 'SPAM' | 'HAM';
    from?: string;
    to?: string;
    sortBy?: 'newest' | 'oldest' | 'confidence_desc' | 'spam_prob_desc';
    limit?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.prediction) qs.set('prediction', params.prediction);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.limit) qs.set('limit', String(params.limit));
    return requestJson<{ items: HistoryRecord[]; total: number }>(`/api/history?${qs.toString()}`);
  },

  deleteHistoryItem: (id: number) =>
    requestJson<{ deleted: boolean; id: number }>(`/api/history/${id}`, {
      method: 'DELETE',
    }),

  clearHistory: () =>
    requestJson<{ cleared: boolean; count: number }>('/api/history', {
      method: 'DELETE',
    }),
};

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
