import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export interface HistoryRecord {
  id: number;
  sender: string;
  subject: string;
  body: string;
  cleanedText: string;
  prediction: 'SPAM' | 'HAM';
  confidence: number;
  spamProbability: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  modelUsed: string;
  topIndicators: { token: string; contribution: number; direction: 'spam' | 'ham' }[];
  securityCategories: string[];
  source: 'single' | 'bulk';
  createdAt: string;
}

export interface InsertHistoryInput {
  sender?: string;
  subject: string;
  body: string;
  cleanedText: string;
  prediction: 'SPAM' | 'HAM';
  confidence: number;
  spamProbability: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  modelUsed: string;
  topIndicators: { token: string; contribution: number; direction: 'spam' | 'ham' }[];
  securityCategories?: string[];
  source: 'single' | 'bulk';
}

export interface DateFilterOptions {
  range?: 'today' | '7d' | '30d' | '90d' | 'all' | 'custom';
  from?: string;
  to?: string;
}

const DB_DIR = path.resolve(process.cwd(), 'database');
export const DB_PATH = path.join(DB_DIR, 'history.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(DB_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS analysis_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      cleaned_text TEXT NOT NULL DEFAULT '',
      prediction TEXT NOT NULL CHECK (prediction IN ('SPAM', 'HAM')),
      confidence REAL NOT NULL,
      spam_probability REAL NOT NULL,
      risk_level TEXT NOT NULL CHECK (risk_level IN ('Low', 'Medium', 'High')),
      model_used TEXT NOT NULL,
      top_indicators TEXT NOT NULL DEFAULT '[]',
      security_categories TEXT NOT NULL DEFAULT '[]',
      source TEXT NOT NULL DEFAULT 'single' CHECK (source IN ('single', 'bulk')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_history_created_at ON analysis_history (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_history_prediction ON analysis_history (prediction);
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe additive migration for existing SQLite databases created before sender/security columns
  const cols = db
    .prepare('PRAGMA table_info(analysis_history)')
    .all()
    .map((r) => String(r.name));
  if (!cols.includes('sender')) {
    db.exec("ALTER TABLE analysis_history ADD COLUMN sender TEXT NOT NULL DEFAULT ''");
  }
  if (!cols.includes('security_categories')) {
    db.exec("ALTER TABLE analysis_history ADD COLUMN security_categories TEXT NOT NULL DEFAULT '[]'");
  }

  dbInstance = db;
  return db;
}

function safeJsonArray<T>(raw: unknown): T[] {
  try {
    const parsed = JSON.parse(String(raw ?? '[]'));
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function mapRow(row: Record<string, unknown>): HistoryRecord {
  return {
    id: Number(row.id),
    sender: String(row.sender ?? ''),
    subject: String(row.subject ?? ''),
    body: String(row.body ?? ''),
    cleanedText: String(row.cleaned_text ?? ''),
    prediction: row.prediction === 'SPAM' ? 'SPAM' : 'HAM',
    confidence: Number(row.confidence),
    spamProbability: Number(row.spam_probability),
    riskLevel:
      row.risk_level === 'High' ? 'High' : row.risk_level === 'Medium' ? 'Medium' : 'Low',
    modelUsed: String(row.model_used ?? ''),
    topIndicators: safeJsonArray(row.top_indicators),
    securityCategories: safeJsonArray<string>(row.security_categories),
    source: row.source === 'bulk' ? 'bulk' : 'single',
    createdAt: String(row.created_at),
  };
}

function buildDateWhere(opts?: DateFilterOptions): { clause: string; params: unknown[] } {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const range = opts?.range ?? 'all';
  const now = new Date();

  if (range === 'today') {
    const day = now.toISOString().slice(0, 10);
    conditions.push('substr(created_at, 1, 10) = ?');
    params.push(day);
  } else if (range === '7d' || range === '30d' || range === '90d') {
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
    conditions.push('created_at >= ?');
    params.push(cutoff);
  } else if (range === 'custom') {
    if (opts?.from && /^\d{4}-\d{2}-\d{2}$/.test(opts.from)) {
      conditions.push('substr(created_at, 1, 10) >= ?');
      params.push(opts.from);
    }
    if (opts?.to && /^\d{4}-\d{2}-\d{2}$/.test(opts.to)) {
      conditions.push('substr(created_at, 1, 10) <= ?');
      params.push(opts.to);
    }
  }

  return {
    clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

export function insertHistory(entry: InsertHistoryInput): HistoryRecord {
  const db = getDb();
  const createdAt = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO analysis_history (
      sender, subject, body, cleaned_text, prediction, confidence, spam_probability,
      risk_level, model_used, top_indicators, security_categories, source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    (entry.sender ?? '').slice(0, 255),
    entry.subject.slice(0, 500),
    entry.body.slice(0, 20000),
    entry.cleanedText.slice(0, 20000),
    entry.prediction,
    entry.confidence,
    entry.spamProbability,
    entry.riskLevel,
    entry.modelUsed,
    JSON.stringify(entry.topIndicators.slice(0, 20)),
    JSON.stringify((entry.securityCategories ?? []).slice(0, 12)),
    entry.source,
    createdAt
  );

  const inserted = db
    .prepare('SELECT * FROM analysis_history WHERE id = ?')
    .get(Number(result.lastInsertRowid));
  if (!inserted) {
    throw new Error('Failed to retrieve inserted history record.');
  }
  return mapRow(inserted);
}

export function insertHistoryBatch(entries: InsertHistoryInput[]): number {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO analysis_history (
      sender, subject, body, cleaned_text, prediction, confidence, spam_probability,
      risk_level, model_used, top_indicators, security_categories, source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  let count = 0;
  db.exec('BEGIN TRANSACTION');
  try {
    for (const entry of entries) {
      stmt.run(
        (entry.sender ?? '').slice(0, 255),
        entry.subject.slice(0, 500),
        entry.body.slice(0, 20000),
        entry.cleanedText.slice(0, 20000),
        entry.prediction,
        entry.confidence,
        entry.spamProbability,
        entry.riskLevel,
        entry.modelUsed,
        JSON.stringify(entry.topIndicators.slice(0, 12)),
        JSON.stringify((entry.securityCategories ?? []).slice(0, 12)),
        entry.source,
        now
      );
      count++;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return count;
}

export function queryHistory(opts: {
  search?: string;
  prediction?: 'ALL' | 'SPAM' | 'HAM';
  from?: string;
  to?: string;
  sortBy?: 'newest' | 'oldest' | 'confidence_desc' | 'spam_prob_desc';
  limit?: number;
  offset?: number;
}): { items: HistoryRecord[]; total: number } {
  const db = getDb();
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (opts.prediction === 'SPAM' || opts.prediction === 'HAM') {
    conditions.push('prediction = ?');
    params.push(opts.prediction);
  }

  if (opts.from && /^\d{4}-\d{2}-\d{2}$/.test(opts.from)) {
    conditions.push('substr(created_at, 1, 10) >= ?');
    params.push(opts.from);
  }

  if (opts.to && /^\d{4}-\d{2}-\d{2}$/.test(opts.to)) {
    conditions.push('substr(created_at, 1, 10) <= ?');
    params.push(opts.to);
  }

  if (opts.search && opts.search.trim().length > 0) {
    const pattern = `%${opts.search.trim()}%`;
    conditions.push('(sender LIKE ? OR subject LIKE ? OR body LIKE ? OR model_used LIKE ?)');
    params.push(pattern, pattern, pattern, pattern);
  }

  const orderMap: Record<string, string> = {
    newest: 'ORDER BY id DESC',
    oldest: 'ORDER BY id ASC',
    confidence_desc: 'ORDER BY confidence DESC, id DESC',
    spam_prob_desc: 'ORDER BY spam_probability DESC, id DESC',
  };
  const orderSql = orderMap[opts.sortBy ?? 'newest'] ?? 'ORDER BY id DESC';

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const limit = Math.min(Math.max(Math.floor(opts.limit ?? 100), 1), 500);
  const offset = Math.max(Math.floor(opts.offset ?? 0), 0);

  const countRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM analysis_history ${whereClause}`)
    .get(...params);
  const total = Number(countRow?.cnt ?? 0);

  const rows = db
    .prepare(`SELECT * FROM analysis_history ${whereClause} ${orderSql} LIMIT ? OFFSET ?`)
    .all(...params, limit, offset);

  return {
    items: rows.map(mapRow),
    total,
  };
}

export function deleteHistoryById(id: number): boolean {
  const db = getDb();
  const result = db.prepare('DELETE FROM analysis_history WHERE id = ?').run(id);
  return result.changes > 0;
}

export function clearAllHistory(): number {
  const db = getDb();
  const result = db.prepare('DELETE FROM analysis_history').run();
  return Number(result.changes);
}

export function getDashboardStats(dateFilter?: DateFilterOptions) {
  const db = getDb();
  const { clause, params } = buildDateWhere(dateFilter);

  const totals = db
    .prepare(`
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN prediction = 'SPAM' THEN 1 ELSE 0 END) AS spam,
        SUM(CASE WHEN prediction = 'HAM' THEN 1 ELSE 0 END) AS ham,
        SUM(CASE WHEN source = 'single' AND prediction = 'SPAM' THEN 1 ELSE 0 END) AS single_spam,
        SUM(CASE WHEN source = 'single' AND prediction = 'HAM' THEN 1 ELSE 0 END) AS single_ham,
        SUM(CASE WHEN source = 'bulk' AND prediction = 'SPAM' THEN 1 ELSE 0 END) AS bulk_spam,
        SUM(CASE WHEN source = 'bulk' AND prediction = 'HAM' THEN 1 ELSE 0 END) AS bulk_ham,
        AVG(confidence) AS avg_confidence
      FROM analysis_history
      ${clause}
    `)
    .get(...params);

  const total = Number(totals?.total ?? 0);
  const spam = Number(totals?.spam ?? 0);
  const ham = Number(totals?.ham ?? 0);
  const spamPercentage = total > 0 ? (spam / total) * 100 : 0;

  const dailyRows = db
    .prepare(`
      SELECT
        substr(created_at, 1, 10) AS day,
        SUM(CASE WHEN prediction = 'SPAM' THEN 1 ELSE 0 END) AS spam,
        SUM(CASE WHEN prediction = 'HAM' THEN 1 ELSE 0 END) AS ham,
        COUNT(*) AS total
      FROM analysis_history
      ${clause}
      GROUP BY substr(created_at, 1, 10)
      ORDER BY day DESC
      LIMIT 30
    `)
    .all(...params)
    .reverse()
    .map((r) => ({
      day: String(r.day),
      spam: Number(r.spam),
      ham: Number(r.ham),
      total: Number(r.total),
    }));

  const weeklyRows = db
    .prepare(`
      SELECT
        strftime('%Y-W%W', created_at) AS week,
        SUM(CASE WHEN prediction = 'SPAM' THEN 1 ELSE 0 END) AS spam,
        SUM(CASE WHEN prediction = 'HAM' THEN 1 ELSE 0 END) AS ham,
        COUNT(*) AS total
      FROM analysis_history
      ${clause}
      GROUP BY strftime('%Y-W%W', created_at)
      ORDER BY week DESC
      LIMIT 12
    `)
    .all(...params)
    .reverse()
    .map((r) => ({
      week: String(r.week),
      spam: Number(r.spam),
      ham: Number(r.ham),
      total: Number(r.total),
    }));

  const monthlyRows = db
    .prepare(`
      SELECT
        substr(created_at, 1, 7) AS month,
        SUM(CASE WHEN prediction = 'SPAM' THEN 1 ELSE 0 END) AS spam,
        SUM(CASE WHEN prediction = 'HAM' THEN 1 ELSE 0 END) AS ham,
        COUNT(*) AS total
      FROM analysis_history
      ${clause}
      GROUP BY substr(created_at, 1, 7)
      ORDER BY month DESC
      LIMIT 12
    `)
    .all(...params)
    .reverse()
    .map((r) => ({
      month: String(r.month),
      spam: Number(r.spam),
      ham: Number(r.ham),
      total: Number(r.total),
    }));

  const distRow = db
    .prepare(`
      SELECT
        SUM(CASE WHEN spam_probability < 0.2 THEN 1 ELSE 0 END) AS b0_20,
        SUM(CASE WHEN spam_probability >= 0.2 AND spam_probability < 0.4 THEN 1 ELSE 0 END) AS b20_40,
        SUM(CASE WHEN spam_probability >= 0.4 AND spam_probability < 0.6 THEN 1 ELSE 0 END) AS b40_60,
        SUM(CASE WHEN spam_probability >= 0.6 AND spam_probability < 0.8 THEN 1 ELSE 0 END) AS b60_80,
        SUM(CASE WHEN spam_probability >= 0.8 THEN 1 ELSE 0 END) AS b80_100
      FROM analysis_history
      ${clause}
    `)
    .get(...params);

  const spamDistribution = [
    { range: '0–20%', count: Number(distRow?.b0_20 ?? 0), zone: 'Safe' },
    { range: '20–40%', count: Number(distRow?.b20_40 ?? 0), zone: 'Low' },
    { range: '40–60%', count: Number(distRow?.b40_60 ?? 0), zone: 'Uncertain' },
    { range: '60–80%', count: Number(distRow?.b60_80 ?? 0), zone: 'Suspicious' },
    { range: '80–100%', count: Number(distRow?.b80_100 ?? 0), zone: 'High Risk' },
  ];

  const todayStr = new Date().toISOString().slice(0, 10);
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const todayRow = db
    .prepare(
      `SELECT
        SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 ELSE 0 END) AS today_count,
        SUM(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 ELSE 0 END) AS yesterday_count
       FROM analysis_history`
    )
    .get(todayStr, yesterdayStr);
  const todayCount = Number(todayRow?.today_count ?? 0);
  const yesterdayCount = Number(todayRow?.yesterday_count ?? 0);
  const todayTrendPct =
    yesterdayCount > 0 ? Number((((todayCount - yesterdayCount) / yesterdayCount) * 100).toFixed(1)) : null;

  const recentRows = db
    .prepare(`SELECT * FROM analysis_history ${clause} ORDER BY id DESC LIMIT 10`)
    .all(...params)
    .map(mapRow);

  const latest = recentRows[0] ?? null;

  return {
    totalAnalyzed: total,
    totalSpam: spam,
    totalHam: ham,
    todayCount,
    todayTrendPct,
    spamPercentage: Number(spamPercentage.toFixed(1)),
    avgConfidence: Number(((totals?.avg_confidence as number | null) ?? 0) * 100),
    latestDetection: latest
      ? {
          id: latest.id,
          prediction: latest.prediction,
          confidence: latest.confidence,
          riskLevel: latest.riskLevel,
          createdAt: latest.createdAt,
        }
      : null,
    sourceBreakdown: {
      singleSpam: Number(totals?.single_spam ?? 0),
      singleHam: Number(totals?.single_ham ?? 0),
      bulkSpam: Number(totals?.bulk_spam ?? 0),
      bulkHam: Number(totals?.bulk_ham ?? 0),
    },
    dailyActivity: dailyRows,
    weeklyActivity: weeklyRows,
    monthlyActivity: monthlyRows,
    spamDistribution,
    recentHistory: recentRows,
  };
}

export function getSecurityInsightsSummary() {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT id, sender, subject, body, prediction, confidence, risk_level, top_indicators, security_categories, created_at FROM analysis_history ORDER BY id DESC LIMIT 1000'
    )
    .all();

  const categoryCounts = new Map<string, number>();
  const spamWordCounts = new Map<string, number>();
  const recentFlagged: {
    id: number;
    preview: string;
    sender: string;
    prediction: 'SPAM' | 'HAM';
    riskLevel: string;
    confidence: number;
    categories: string[];
    createdAt: string;
  }[] = [];

  const totalScanned = rows.length;
  let flaggedByRules = 0;
  let hamWithWarnings = 0;
  let highRiskCount = 0;

  for (const row of rows) {
    const cats = safeJsonArray<string>(row.security_categories);
    const indicators = safeJsonArray<{ token: string; direction?: string; contribution?: number }>(
      row.top_indicators
    );
    const pred = row.prediction === 'SPAM' ? 'SPAM' : 'HAM';

    if (cats.length > 0) {
      flaggedByRules++;
      if (pred === 'HAM') hamWithWarnings++;
    }
    if (row.risk_level === 'High') highRiskCount++;
    for (const c of cats) {
      categoryCounts.set(c, (categoryCounts.get(c) ?? 0) + 1);
    }

    if (pred === 'SPAM') {
      for (const ind of indicators) {
        if (ind.direction === 'spam' && typeof ind.token === 'string' && ind.token.trim()) {
          const tok = ind.token.trim();
          spamWordCounts.set(tok, (spamWordCounts.get(tok) ?? 0) + 1);
        }
      }
    }

    if (recentFlagged.length < 8 && (pred === 'SPAM' || cats.length > 0)) {
      const subj = String(row.subject ?? '').trim();
      const body = String(row.body ?? '').trim();
      recentFlagged.push({
        id: Number(row.id),
        preview: (subj || body).slice(0, 110),
        sender: String(row.sender ?? ''),
        prediction: pred,
        riskLevel: String(row.risk_level ?? 'Low'),
        confidence: Number(row.confidence ?? 0),
        categories: cats,
        createdAt: String(row.created_at ?? ''),
      });
    }
  }

  const topCategories = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const topSpamWords = Array.from(spamWordCounts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return {
    totalScanned,
    flaggedByRules,
    hamWithWarnings,
    highRiskCount,
    topCategories,
    topSpamWords,
    recentFlagged,
  };
}

export function exportAllHistory(): HistoryRecord[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM analysis_history ORDER BY id DESC').all();
  return rows.map(mapRow);
}

export interface PersistedAppSettings {
  spamThreshold: number;
  theme: 'dark' | 'light';
}

const DEFAULT_SETTINGS: PersistedAppSettings = {
  spamThreshold: 0.5,
  theme: 'dark',
};

export function getAppSettings(): PersistedAppSettings {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM app_settings').all();
  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(String(r.key), String(r.value));
  }
  const rawThresh = Number(map.get('spamThreshold'));
  const spamThreshold = Number.isFinite(rawThresh)
    ? Math.min(0.95, Math.max(0.15, rawThresh))
    : DEFAULT_SETTINGS.spamThreshold;
  const theme = map.get('theme') === 'light' ? 'light' : DEFAULT_SETTINGS.theme;
  return { spamThreshold, theme };
}

export function updateAppSettings(patch: Partial<PersistedAppSettings>): PersistedAppSettings {
  const db = getDb();
  const now = new Date().toISOString();
  const upsert = db.prepare(
    'INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  );
  if (typeof patch.spamThreshold === 'number' && Number.isFinite(patch.spamThreshold)) {
    const clamped = Math.min(0.95, Math.max(0.15, Number(patch.spamThreshold.toFixed(2))));
    upsert.run('spamThreshold', String(clamped), now);
  }
  if (patch.theme === 'dark' || patch.theme === 'light') {
    upsert.run('theme', patch.theme, now);
  }
  return getAppSettings();
}

export function resetAppSettings(): PersistedAppSettings {
  const db = getDb();
  db.prepare('DELETE FROM app_settings').run();
  return { ...DEFAULT_SETTINGS };
}

export function checkDatabaseStatus(): { connected: boolean; recordCount: number; path: string; sizeBytes: number } {
  try {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM analysis_history').get();
    const sizeBytes = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
    return {
      connected: true,
      recordCount: Number(row?.cnt ?? 0),
      path: 'database/history.db',
      sizeBytes,
    };
  } catch {
    return {
      connected: false,
      recordCount: 0,
      path: 'database/history.db',
      sizeBytes: 0,
    };
  }
}
