import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { findColumn, parseCsv, toCsv } from './server/csv.ts';
import {
  checkDatabaseStatus,
  clearAllHistory,
  deleteHistoryById,
  exportAllHistory,
  getAppSettings,
  getDashboardStats,
  getSecurityInsightsSummary,
  insertHistory,
  insertHistoryBatch,
  queryHistory,
  resetAppSettings,
  updateAppSettings,
  type DateFilterOptions,
} from './server/db.ts';
import {
  getPublicModelSummary,
  loadOrTrainBundle,
  predictMessage,
  setActiveModel,
  trainFromCsv,
  type ModelKey,
} from './server/ml.ts';
import { analyzeSecurityIndicators } from './server/security.ts';

const PORT = Number(process.env.PORT) || 3000;
const APP_VERSION = '2.0.0';
const MAX_CSV_BYTES = 5 * 1024 * 1024;
const VALID_MODELS = new Set<ModelKey>(['multinomial_nb', 'logistic_regression', 'linear_svm']);
const VALID_RANGES = new Set(['today', '7d', '30d', '90d', 'all', 'custom']);

async function bootstrap() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '15mb' }));

  const bundle = loadOrTrainBundle();
  console.log(
    `[SmartMail AI] Loaded model bundle (${bundle.activeModel}) trained on ${bundle.datasetStats.totalCleanRows} unique messages.`
  );

  // --- API ROUTES ---

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', version: APP_VERSION });
  });

  app.get('/api/system/status', (_req: Request, res: Response) => {
    const dbStatus = checkDatabaseStatus();
    const datasetPath = path.resolve(process.cwd(), 'data', 'spam_dataset.csv');
    const modelPath = path.resolve(process.cwd(), 'models', 'model_bundle.json');
    const datasetExists = fs.existsSync(datasetPath);
    const modelExists = fs.existsSync(modelPath);

    let activeModelName = '';
    let vocabSize = 0;
    let trainedAt = '';
    let cleanRows = 0;
    try {
      const current = loadOrTrainBundle();
      activeModelName = current.metrics[current.activeModel].name;
      vocabSize = current.datasetStats.vocabSize;
      trainedAt = current.trainedAt;
      cleanRows = current.datasetStats.totalCleanRows;
    } catch {
      activeModelName = '';
    }

    res.json({
      appVersion: APP_VERSION,
      checkedAt: new Date().toISOString(),
      runtime: `Node.js ${process.version}`,
      database: dbStatus,
      model: {
        available: modelExists && activeModelName !== '',
        activeModelName,
        vocabSize,
        trainedAt,
        path: 'models/model_bundle.json',
      },
      dataset: {
        available: datasetExists,
        path: 'data/spam_dataset.csv',
        sizeBytes: datasetExists ? fs.statSync(datasetPath).size : 0,
        cleanRows,
      },
    });
  });

  app.get('/api/dashboard', (req: Request, res: Response) => {
    try {
      const rawRange = typeof req.query.range === 'string' ? req.query.range : 'all';
      const range = (VALID_RANGES.has(rawRange) ? rawRange : 'all') as DateFilterOptions['range'];
      const from = typeof req.query.from === 'string' ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' ? req.query.to : undefined;
      const dbStats = getDashboardStats({ range, from, to });
      const modelSummary = getPublicModelSummary(loadOrTrainBundle());
      res.json({
        stats: dbStats,
        model: modelSummary,
        appliedRange: { range, from: from ?? null, to: to ?? null },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load dashboard.' });
    }
  });

  app.get('/api/security/insights', (_req: Request, res: Response) => {
    try {
      res.json(getSecurityInsightsSummary());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load security insights.' });
    }
  });

  app.post('/api/security/scan', (req: Request, res: Response) => {
    try {
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const sender = typeof req.body?.sender === 'string' ? req.body.sender.trim() : '';
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      if (!subject && !body && !sender) {
        res.status(400).json({ error: 'Provide a sender address, subject, or message content to inspect.' });
        return;
      }
      res.json(analyzeSecurityIndicators(subject, body, sender));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Security scan failed.' });
    }
  });

  app.get('/api/models', (_req: Request, res: Response) => {
    try {
      res.json(getPublicModelSummary(loadOrTrainBundle()));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load model metrics.' });
    }
  });

  app.post('/api/models/active', (req: Request, res: Response) => {
    try {
      const key = String(req.body?.modelKey ?? '') as ModelKey;
      if (!VALID_MODELS.has(key)) {
        res.status(400).json({ error: 'Invalid model key selected.' });
        return;
      }
      const updated = setActiveModel(key);
      res.json(getPublicModelSummary(updated));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to switch model.' });
    }
  });

  app.get('/api/settings', (_req: Request, res: Response) => {
    try {
      res.json(getAppSettings());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load settings.' });
    }
  });

  app.put('/api/settings', (req: Request, res: Response) => {
    try {
      const patch: { spamThreshold?: number; theme?: 'dark' | 'light' } = {};
      if (typeof req.body?.spamThreshold === 'number') {
        patch.spamThreshold = req.body.spamThreshold;
      }
      if (req.body?.theme === 'dark' || req.body?.theme === 'light') {
        patch.theme = req.body.theme;
      }
      res.json(updateAppSettings(patch));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save settings.' });
    }
  });

  app.post('/api/settings/reset', (_req: Request, res: Response) => {
    try {
      res.json(resetAppSettings());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to reset settings.' });
    }
  });

  app.post('/api/models/retrain', (req: Request, res: Response) => {
    try {
      const csvContent = typeof req.body?.csvContent === 'string' ? req.body.csvContent : '';
      const fileName =
        typeof req.body?.fileName === 'string'
          ? req.body.fileName.slice(0, 120)
          : 'uploaded_dataset.csv';
      if (!csvContent.trim()) {
        res.status(400).json({ error: 'CSV content is empty.' });
        return;
      }
      if (Buffer.byteLength(csvContent, 'utf8') > MAX_CSV_BYTES) {
        res.status(413).json({ error: 'CSV file exceeds the 5 MB upload limit.' });
        return;
      }
      const updated = trainFromCsv(csvContent, fileName);
      res.json(getPublicModelSummary(updated));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Model retraining failed.' });
    }
  });

  app.post('/api/predict', (req: Request, res: Response) => {
    try {
      const sender = typeof req.body?.sender === 'string' ? req.body.sender.trim() : '';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      const modelKeyRaw =
        typeof req.body?.modelKey === 'string' ? (req.body.modelKey as ModelKey) : undefined;
      const saveToHistory = req.body?.saveToHistory !== false;

      if (!body && !subject) {
        res.status(400).json({ error: 'Please enter an email subject or message body to analyze.' });
        return;
      }

      if (body.length > 20000 || subject.length > 500 || sender.length > 255) {
        res.status(400).json({
          error: 'Input exceeds maximum allowed length (255 sender / 500 subject / 20,000 body chars).',
        });
        return;
      }

      const modelKey = modelKeyRaw && VALID_MODELS.has(modelKeyRaw) ? modelKeyRaw : undefined;
      const thresholdRaw =
        typeof req.body?.threshold === 'number' && Number.isFinite(req.body.threshold)
          ? req.body.threshold
          : getAppSettings().spamThreshold;
      const result = predictMessage(subject, body, modelKey, thresholdRaw);
      const security = analyzeSecurityIndicators(subject, body, sender);

      let historyId: number | null = null;
      if (saveToHistory) {
        const record = insertHistory({
          sender,
          subject,
          body: body || subject,
          cleanedText: result.preprocessing.normalized,
          prediction: result.prediction,
          confidence: result.confidence,
          spamProbability: result.spamProbability,
          riskLevel: result.riskLevel,
          modelUsed: result.modelName,
          topIndicators: result.topIndicators.map((i) => ({
            token: i.token,
            contribution: i.contribution,
            direction: i.direction,
          })),
          securityCategories: security.indicators.map((ind) => ind.category),
          source: 'single',
        });
        historyId = record.id;
      }

      res.json({ result, security, historyId, analyzedAt: new Date().toISOString() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Prediction failed.' });
    }
  });

  app.post('/api/predict/bulk', (req: Request, res: Response) => {
    try {
      const csvContent = typeof req.body?.csvContent === 'string' ? req.body.csvContent : '';
      const selectedColumn =
        typeof req.body?.selectedColumn === 'string' ? req.body.selectedColumn.trim() : '';
      const modelKeyRaw =
        typeof req.body?.modelKey === 'string' ? (req.body.modelKey as ModelKey) : undefined;
      const saveToHistory = Boolean(req.body?.saveToHistory);

      if (!csvContent.trim()) {
        res.status(400).json({ error: 'Uploaded CSV file is empty.' });
        return;
      }
      if (Buffer.byteLength(csvContent, 'utf8') > MAX_CSV_BYTES) {
        res.status(413).json({ error: 'Uploaded CSV exceeds the 5 MB file size limit.' });
        return;
      }

      const { headers, rows } = parseCsv(csvContent);
      if (headers.length === 0 || rows.length === 0) {
        res.status(400).json({ error: 'No valid data rows found in the CSV file.' });
        return;
      }

      const textCol =
        selectedColumn && headers.includes(selectedColumn)
          ? selectedColumn
          : findColumn(headers, ['text', 'message', 'email', 'body', 'content', 'sms', 'v2']);
      const subjectCol = findColumn(headers, ['subject', 'title', 'header']);
      const senderCol = findColumn(headers, ['sender', 'from', 'email_from']);

      if (!textCol && !subjectCol) {
        res.status(400).json({
          error: `Could not find a text column. Detected columns: [${headers.join(', ')}]. Select a valid column or include text/message/email.`,
        });
        return;
      }

      const maxRows = 1000;
      const limitedRows = rows.slice(0, maxRows);
      const modelKey = modelKeyRaw && VALID_MODELS.has(modelKeyRaw) ? modelKeyRaw : undefined;
      const activeThreshold = getAppSettings().spamThreshold;

      const results = limitedRows
        .map((row, idx) => {
          const sender = senderCol ? (row[senderCol] ?? '').trim() : '';
          const subject = subjectCol && subjectCol !== textCol ? (row[subjectCol] ?? '').trim() : '';
          const body = textCol ? (row[textCol] ?? '').trim() : '';
          if (!subject && !body) return null;
          const pred = predictMessage(subject, body, modelKey, activeThreshold);
          const sec = analyzeSecurityIndicators(subject, body, sender);
          return {
            rowIndex: idx + 1,
            sender,
            subject,
            text: body || subject,
            prediction: pred.prediction,
            confidence: pred.confidence,
            spamProbability: pred.spamProbability,
            riskLevel: pred.riskLevel,
            modelUsed: pred.modelName,
            suspiciousIndicators: pred.suspiciousIndicators,
            securityCategories: sec.indicators.map((i) => i.category),
            cleanedText: pred.preprocessing.normalized,
            topIndicators: pred.topIndicators.slice(0, 6).map((t) => ({
              token: t.token,
              contribution: t.contribution,
              direction: t.direction,
            })),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (results.length === 0) {
        res.status(400).json({ error: 'No non-empty email records found in the CSV file.' });
        return;
      }

      if (saveToHistory) {
        insertHistoryBatch(
          results.map((r) => ({
            sender: r.sender,
            subject: r.subject,
            body: r.text,
            cleanedText: r.cleanedText,
            prediction: r.prediction,
            confidence: r.confidence,
            spamProbability: r.spamProbability,
            riskLevel: r.riskLevel,
            modelUsed: r.modelUsed,
            topIndicators: r.topIndicators,
            securityCategories: r.securityCategories,
            source: 'bulk',
          }))
        );
      }

      const spamCount = results.filter((r) => r.prediction === 'SPAM').length;
      const hamCount = results.length - spamCount;
      const exportCsv = toCsv(
        ['row', 'sender', 'subject', 'text', 'prediction', 'confidence_pct', 'spam_probability_pct', 'risk_level', 'model_used', 'ml_indicators', 'rule_flags'],
        results.map((r) => [
          r.rowIndex,
          r.sender,
          r.subject,
          r.text,
          r.prediction,
          (r.confidence * 100).toFixed(2),
          (r.spamProbability * 100).toFixed(2),
          r.riskLevel,
          r.modelUsed,
          r.suspiciousIndicators.join('; '),
          r.securityCategories.join('; '),
        ])
      );

      res.json({
        total: results.length,
        truncated: rows.length > maxRows,
        spamCount,
        hamCount,
        savedToHistory: saveToHistory,
        modelUsed: results[0].modelUsed,
        results: results.map(({ topIndicators: _t, cleanedText: _c, ...rest }) => rest),
        csvExport: exportCsv,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Bulk analysis failed.' });
    }
  });

  app.get('/api/history/export', (_req: Request, res: Response) => {
    try {
      const records = exportAllHistory();
      const csv = toCsv(
        ['id', 'created_at', 'source', 'sender', 'prediction', 'confidence_pct', 'spam_probability_pct', 'risk_level', 'model_used', 'security_categories', 'subject', 'body'],
        records.map((r) => [
          r.id,
          r.createdAt,
          r.source,
          r.sender,
          r.prediction,
          (r.confidence * 100).toFixed(2),
          (r.spamProbability * 100).toFixed(2),
          r.riskLevel,
          r.modelUsed,
          r.securityCategories.join('; '),
          r.subject,
          r.body,
        ])
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="smartmail_database_${new Date().toISOString().slice(0, 10)}.csv"`
      );
      res.send(csv);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to export history.' });
    }
  });

  app.get('/api/history', (req: Request, res: Response) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const rawPred = typeof req.query.prediction === 'string' ? req.query.prediction.toUpperCase() : 'ALL';
      const prediction = rawPred === 'SPAM' || rawPred === 'HAM' ? rawPred : 'ALL';
      const from = typeof req.query.from === 'string' ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' ? req.query.to : undefined;
      const rawSort = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'newest';
      const sortBy = (
        ['newest', 'oldest', 'confidence_desc', 'spam_prob_desc'].includes(rawSort) ? rawSort : 'newest'
      ) as 'newest' | 'oldest' | 'confidence_desc' | 'spam_prob_desc';
      const limit = Number(req.query.limit) || 100;
      const offset = Number(req.query.offset) || 0;
      res.json(queryHistory({ search, prediction, from, to, sortBy, limit, offset }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch history.' });
    }
  });

  app.delete('/api/history/:id', (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid record ID.' });
        return;
      }
      const deleted = deleteHistoryById(id);
      if (!deleted) {
        res.status(404).json({ error: 'Record not found.' });
        return;
      }
      res.json({ deleted: true, id });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to delete record.' });
    }
  });

  app.delete('/api/history', (_req: Request, res: Response) => {
    try {
      const count = clearAllHistory();
      res.json({ cleared: true, count });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to clear history.' });
    }
  });

  // --- VITE / STATIC FRONTEND ---
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SmartMail AI] Server listening on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[SmartMail AI] Failed to start server:', err);
  process.exit(1);
});
