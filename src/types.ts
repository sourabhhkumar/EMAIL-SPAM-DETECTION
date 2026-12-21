export type ModelKey = 'multinomial_nb' | 'logistic_regression' | 'linear_svm';

export type PageId =
  | 'dashboard'
  | 'detect'
  | 'bulk'
  | 'history'
  | 'performance'
  | 'insights'
  | 'settings'
  | 'about';

export type DateRangePreset = 'today' | '7d' | '30d' | '90d' | 'all' | 'custom';

export interface ClassMetrics {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface ModelMetrics {
  key: ModelKey;
  name: string;
  description: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  macroF1: number;
  confusionMatrix: [[number, number], [number, number]];
  report: {
    ham: ClassMetrics;
    spam: ClassMetrics;
    macroAvg: ClassMetrics;
    weightedAvg: ClassMetrics;
  };
  trainingTimeMs: number;
}

export interface DatasetStats {
  sourceName: string;
  totalRawRows: number;
  duplicatesRemoved: number;
  invalidRowsSkipped: number;
  totalCleanRows: number;
  hamCount: number;
  spamCount: number;
  spamRatio: number;
  trainSize: number;
  testSize: number;
  trainHam: number;
  trainSpam: number;
  testHam: number;
  testSpam: number;
  vocabSize: number;
  avgTokensPerMessage: number;
  topSpamTerms: { term: string; score: number }[];
  topHamTerms: { term: string; score: number }[];
}

export interface ModelSummary {
  version: string;
  trainedAt: string;
  activeModel: ModelKey;
  bestModel: ModelKey;
  datasetStats: DatasetStats;
  metrics: Record<ModelKey, ModelMetrics>;
}

export interface TokenAttribution {
  token: string;
  contribution: number;
  direction: 'spam' | 'ham';
  tfidf?: number;
}

export interface SecurityIndicator {
  category: string;
  severity: 'Low' | 'Medium' | 'High';
  matchedPhrases: string[];
  guidance: string;
}

export interface SecurityScanResult {
  ruleRiskScore: number;
  indicatorCount: number;
  hasSuspiciousUrl: boolean;
  senderWarning: string | null;
  indicators: SecurityIndicator[];
  urlsDetected: string[];
}

export interface SecurityInsightsSummary {
  totalScanned: number;
  flaggedByRules: number;
  hamWithWarnings: number;
  highRiskCount: number;
  topCategories: { category: string; count: number }[];
  topSpamWords: { word: string; count: number }[];
  recentFlagged: {
    id: number;
    preview: string;
    sender: string;
    prediction: 'SPAM' | 'HAM';
    riskLevel: string;
    confidence: number;
    categories: string[];
    createdAt: string;
  }[];
}

export interface AppSettings {
  spamThreshold: number;
  theme: 'dark' | 'light';
}

export interface SystemStatus {
  appVersion: string;
  checkedAt: string;
  runtime: string;
  database: {
    connected: boolean;
    recordCount: number;
    path: string;
    sizeBytes: number;
  };
  model: {
    available: boolean;
    activeModelName: string;
    vocabSize: number;
    trainedAt: string;
    path: string;
  };
  dataset: {
    available: boolean;
    path: string;
    sizeBytes: number;
    cleanRows: number;
  };
}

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
  topIndicators: TokenAttribution[];
  securityCategories: string[];
  source: 'single' | 'bulk';
  createdAt: string;
}

export interface DashboardStats {
  totalAnalyzed: number;
  totalSpam: number;
  totalHam: number;
  todayCount: number;
  todayTrendPct: number | null;
  spamPercentage: number;
  avgConfidence: number;
  latestDetection: {
    id: number;
    prediction: 'SPAM' | 'HAM';
    confidence: number;
    riskLevel: 'Low' | 'Medium' | 'High';
    createdAt: string;
  } | null;
  sourceBreakdown: {
    singleSpam: number;
    singleHam: number;
    bulkSpam: number;
    bulkHam: number;
  };
  dailyActivity: { day: string; spam: number; ham: number; total: number }[];
  weeklyActivity: { week: string; spam: number; ham: number; total: number }[];
  monthlyActivity: { month: string; spam: number; ham: number; total: number }[];
  spamDistribution: { range: string; count: number; zone: string }[];
  recentHistory: HistoryRecord[];
}

export interface DashboardPayload {
  stats: DashboardStats;
  model: ModelSummary;
  appliedRange?: {
    range: DateRangePreset;
    from: string | null;
    to: string | null;
  };
}

export interface PreprocessingPreview {
  original: string;
  lowercased: string;
  normalized: string;
  tokens: string[];
  filteredTokens: string[];
  ngrams: string[];
  topTfidfFeatures: { term: string; weight: number }[];
}

export interface PredictionResult {
  prediction: 'SPAM' | 'HAM';
  spamProbability: number;
  hamProbability: number;
  confidence: number;
  rawScore: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  modelKey: ModelKey;
  modelName: string;
  explanation: string;
  topIndicators: TokenAttribution[];
  suspiciousIndicators: string[];
  preprocessing: PreprocessingPreview;
}

export interface BulkItemResult {
  rowIndex: number;
  sender?: string;
  subject: string;
  text: string;
  prediction: 'SPAM' | 'HAM';
  confidence: number;
  spamProbability: number;
  riskLevel: 'Low' | 'Medium' | 'High';
  modelUsed: string;
  suspiciousIndicators: string[];
  securityCategories?: string[];
}

export interface BulkResultPayload {
  total: number;
  truncated: boolean;
  spamCount: number;
  hamCount: number;
  savedToHistory: boolean;
  modelUsed: string;
  results: BulkItemResult[];
  csvExport: string;
}
