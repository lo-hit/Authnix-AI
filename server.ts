import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import jpeg from 'jpeg-js';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { generateDocuSenseReply } from './src/chatbot/chatService';
import { analyzeImageForensics } from './src/forensics/imageForensics';
import { runFullForensicPipeline } from './src/forensics/pipeline';
import { buildForensicPdfReport } from './src/forensics/reportGenerator';
import { computeRiskAssessment } from './src/forensics/riskScoring';
import {
  MAX_FILE_SIZE_BYTES,
  computeSha256,
  isValidResourceId,
  sanitizeFileName,
  validateFileBuffer,
} from './src/forensics/validation';
import type { FullAnalysisPayload, PipelineStageState, ScanStatus } from './src/types/forensics';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
const ADMIN_EMAIL = 'mukkannavarlohit16@gmail.com';

// Load Firebase projectId safely for stateless verifyIdToken()
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const cfg = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    if (cfg.projectId && cfg.projectId !== 'remixed-project-id') {
      firebaseProjectId = cfg.projectId;
    }
  } catch {
    // ignore malformed config
  }
}

if (firebaseProjectId) {
  if (getApps().length === 0) {
    initializeApp({ projectId: firebaseProjectId });
  } else {
    getApp();
  }
}

interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
}

interface BackgroundJob {
  scanId: string;
  userId: string;
  fileName: string;
  fileSize: number;
  sha256: string;
  status: ScanStatus;
  progress: number;
  currentStage: string;
  stages: PipelineStageState[];
  result?: FullAnalysisPayload;
  error?: string;
  createdAt: string;
  completedAt?: string;
  sourceBuffer?: Buffer;
}

const jobRegistry = new Map<string, BackgroundJob>();
const rateWindow = new Map<string, { count: number; resetAt: number }>();

function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip}:${req.path.startsWith('/api/v1/scans/analyze') ? 'upload' : 'api'}`;
    const now = Date.now();
    const entry = rateWindow.get(key);
    if (!entry || now > entry.resetAt) {
      rateWindow.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (entry.count >= maxRequests) {
      res.status(429).json({ error: 'Rate limit exceeded. Please wait briefly before retrying.' });
      return;
    }
    entry.count += 1;
    next();
  };
}

async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!firebaseProjectId) {
    res.status(503).json({ error: 'Firebase project configuration is not initialized on the server.' });
    return;
  }
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Empty authentication token.' });
    return;
  }
  try {
    const decoded = await getAuth().verifyIdToken(idToken);
    req.authUser = {
      uid: decoded.uid,
      email: decoded.email || '',
      emailVerified: Boolean(decoded.email_verified),
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
  }
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const user = req.authUser;
  if (!user || !user.emailVerified || user.email !== ADMIN_EMAIL) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

// Lazily generated deterministic benchmark sample for the Landing Page "Try Document Analysis" view
let cachedBenchmarkSample: {
  payload: FullAnalysisPayload;
  originalPng: Buffer;
  elaPng: Buffer;
  annotatedPng: Buffer;
} | null = null;

function getBenchmarkSample() {
  if (cachedBenchmarkSample) return cachedBenchmarkSample;
  const w = 480;
  const h = 340;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const border = x < 18 || x > w - 18 || y < 18 || y > h - 18;
      if (border) {
        rgba[i] = 15;
        rgba[i + 1] = 23;
        rgba[i + 2] = 42;
      } else {
        const paperNoise = ((x * 13 + y * 7) % 5) - 2;
        rgba[i] = 246 + paperNoise;
        rgba[i + 1] = 247 + paperNoise;
        rgba[i + 2] = 250 + paperNoise;
      }
      rgba[i + 3] = 255;
    }
  }
  // Simulated text lines and seal
  for (let y = 60; y < 80; y++) {
    for (let x = 90; x < 390; x++) {
      const i = (y * w + x) * 4;
      if ((x % 9) < 6) {
        rgba[i] = 30;
        rgba[i + 1] = 41;
        rgba[i + 2] = 59;
      }
    }
  }
  // Deliberately spliced high-contrast numeric patch saved at different quantization
  for (let y = 175; y < 225; y++) {
    for (let x = 250; x < 380; x++) {
      const i = (y * w + x) * 4;
      rgba[i] = ((x + y) % 4 === 0) ? 20 : 255;
      rgba[i + 1] = ((x + y) % 4 === 0) ? 40 : 255;
      rgba[i + 2] = ((x + y) % 4 === 0) ? 90 : 255;
    }
  }

  const encoded = jpeg.encode({ data: rgba, width: w, height: h }, 88);
  const sha256 = computeSha256(encoded.data);
  const cvOut = analyzeImageForensics(encoded.data, 'jpg');
  const risk = computeRiskAssessment(cvOut.indicators, true);

  const payload: FullAnalysisPayload = {
    scanId: 'benchmark_sample_01',
    resultId: 'res_benchmark_sample_01',
    fileName: 'Synthetic_Certificate_Benchmark_Fixture.jpg',
    fileType: 'jpg',
    fileSize: encoded.data.length,
    sha256,
    status: 'completed',
    progress: 100,
    currentStage: 'Completed',
    stages: [
      { stage: 1, name: 'Document Validation & SHA-256 Hashing', status: 'completed', durationMs: 2 },
      { stage: 2, name: 'PDF / Image Decoding', status: 'completed', durationMs: 14 },
      { stage: 3, name: 'Preprocessing & Normalization', status: 'completed', durationMs: 8 },
      { stage: 4, name: 'OCR & Text Extraction', status: 'completed', durationMs: 12 },
      { stage: 5, name: 'Computer Vision & Structural Forensics', status: 'completed', durationMs: 38 },
      { stage: 6, name: 'Deep Learning Model Interface', status: 'skipped', note: 'No PyTorch checkpoint loaded' },
      { stage: 7, name: 'Suspicious Region Localization', status: 'completed', durationMs: 11 },
      { stage: 8, name: 'Risk Assessment & Report Packaging', status: 'completed', durationMs: 4 },
    ],
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    evidenceSufficiency: risk.evidenceSufficiency,
    pageCount: 1,
    ocrText:
      'Synthetic Academic Benchmark Fixture — Computer Vision Forensics Demonstration (Contains simulated spliced patch at x=250..380, y=175..225).',
    ocrConfidence: 88,
    ocrEngineNote: 'Benchmark demonstration fixture evaluated live by the statistical CV forensics engine.',
    entities: {
      names: ['Academic Benchmark Sample'],
      dates: ['2026-05-15'],
      registrationIds: ['BENCH-2026-001'],
      numericValues: ['94.5%'],
      organizations: ['AUTHENIX Research Benchmark'],
    },
    indicators: cvOut.indicators,
    regions: cvOut.regions,
    pageResults: [
      {
        pageNumber: 1,
        width: w,
        height: h,
        textPreview: 'Synthetic Academic Benchmark Fixture evaluated live by AUTHENIX CV Engine.',
        wordCount: 16,
        fontsDetected: [],
        anomaliesCount: cvOut.regions.length,
        pageRiskScore: risk.riskScore,
      },
    ],
    metadata: cvOut.metadata,
    deepLearning: {
      checkpointLoaded: false,
      architecture: 'ResNet50-UNet Tamper Localizer (PyTorch)',
      statusMessage: 'No trained PyTorch checkpoint loaded; statistical CV forensics active.',
      predictionAvailable: false,
      classificationLabel: 'Unavailable (Checkpoint Not Loaded)',
      confidence: null,
    },
    modelVersion: 'AUTHENIX-CV-Engine-v1.0',
    limitations:
      'Benchmark fixture generated dynamically to demonstrate Error Level Analysis, Laplacian noise, and region bounding boxes without fabricating clinical/real user data.',
    disclaimer:
      'Automated document forensics indicators are preliminary decision-support signals only and do not constitute legal proof.',
    artifacts: {
      originalUrl: '/api/v1/sample-demo/artifact/original',
      elaUrl: '/api/v1/sample-demo/artifact/ela',
      annotatedUrl: '/api/v1/sample-demo/artifact/annotated',
    },
    createdAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
  };

  cachedBenchmarkSample = {
    payload,
    originalPng: cvOut.originalPngBuffer,
    elaPng: cvOut.elaPngBuffer,
    annotatedPng: cvOut.annotatedPngBuffer,
  };
  return cachedBenchmarkSample;
}

function enqueueForensicJob(job: BackgroundJob, buffer: Buffer): void {
  setImmediate(async () => {
    try {
      job.status = 'processing';
      const result = await runFullForensicPipeline({
        scanId: job.scanId,
        userId: job.userId,
        fileName: job.fileName,
        buffer,
        uploadsRoot: UPLOADS_ROOT,
        onProgress: (progress, currentStage, stages) => {
          job.progress = progress;
          job.currentStage = currentStage;
          job.stages = stages;
        },
      });
      job.result = result;
      job.status = 'completed';
      job.progress = 100;
      job.currentStage = 'Completed';
      job.stages = result.stages;
      job.completedAt = result.completedAt;
      job.sourceBuffer = undefined; // Release upload buffer after artifacts are persisted
    } catch (err) {
      job.status = 'failed';
      job.currentStage = 'Failed';
      job.error = err instanceof Error ? err.message : 'Forensic pipeline execution failed.';
    }
  });
}

async function startServer() {
  await fsp.mkdir(UPLOADS_ROOT, { recursive: true });
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Public health check
  app.get('/api/v1/health', (_req, res) => {
    const jobs = Array.from(jobRegistry.values());
    res.json({
      status: 'healthy',
      service: 'AUTHENIX AI Forensics Engine',
      projectTitle: 'AI-Based Document Forgery and Tampering Detection System',
      firebaseConfigured: Boolean(firebaseProjectId),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      deepLearningCheckpointLoaded: false,
      activeJobs: jobs.filter((j) => j.status === 'queued' || j.status === 'processing').length,
      totalSessionJobs: jobs.length,
    });
  });

  // Public benchmark sample demo for Landing Page "Try Document Analysis"
  app.get('/api/v1/sample-demo', (_req, res) => {
    const sample = getBenchmarkSample();
    res.json(sample.payload);
  });

  app.get('/api/v1/sample-demo/artifact/:kind', (req, res) => {
    const sample = getBenchmarkSample();
    const { kind } = req.params;
    res.setHeader('Content-Type', 'image/png');
    if (kind === 'ela') res.send(sample.elaPng);
    else if (kind === 'annotated') res.send(sample.annotatedPng);
    else res.send(sample.originalPng);
  });

  // Upload & enqueue background forensic scan
  app.post(
    '/api/v1/scans/analyze',
    rateLimit(25, 60000),
    requireAuth,
    upload.single('document'),
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No document file uploaded.' });
        return;
      }

      const safeName = sanitizeFileName(file.originalname);
      const validation = validateFileBuffer(file.buffer, safeName);
      if (!validation.valid || !validation.detectedType) {
        res.status(400).json({ error: validation.error || 'Invalid document file.' });
        return;
      }

      const scanId = `scan_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
      const sha256 = computeSha256(file.buffer);

      const job: BackgroundJob = {
        scanId,
        userId: user.uid,
        fileName: safeName,
        fileSize: file.size,
        sha256,
        status: 'queued',
        progress: 5,
        currentStage: 'Queued for Forensic Analysis',
        stages: [
          { stage: 1, name: 'Document Validation & SHA-256 Hashing', status: 'pending' },
          { stage: 2, name: 'PDF / Image Decoding', status: 'pending' },
          { stage: 3, name: 'Preprocessing & Normalization', status: 'pending' },
          { stage: 4, name: 'OCR & Text Extraction', status: 'pending' },
          { stage: 5, name: 'Computer Vision & Structural Forensics', status: 'pending' },
          { stage: 6, name: 'Deep Learning Model Interface', status: 'pending' },
          { stage: 7, name: 'Suspicious Region Localization', status: 'pending' },
          { stage: 8, name: 'Risk Assessment & Report Packaging', status: 'pending' },
        ],
        createdAt: new Date().toISOString(),
        sourceBuffer: file.buffer,
      };

      jobRegistry.set(scanId, job);
      enqueueForensicJob(job, file.buffer);

      res.status(202).json({
        scanId,
        fileName: safeName,
        fileType: validation.detectedType,
        fileSize: file.size,
        sha256,
        status: job.status,
        progress: job.progress,
      });
    }
  );

  // Poll scan job progress & full analysis results (strictly ownership-checked)
  app.get(
    '/api/v1/scans/:scanId/status',
    rateLimit(120, 60000),
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const scanId = String(req.params.scanId || '');
      if (!isValidResourceId(scanId)) {
        res.status(400).json({ error: 'Invalid scan identifier.' });
        return;
      }
      const job = jobRegistry.get(scanId);
      if (!job) {
        res.status(404).json({ error: 'Active scan job not found in current session.' });
        return;
      }
      const user = req.authUser!;
      const isAdmin = user.emailVerified && user.email === ADMIN_EMAIL;
      if (job.userId !== user.uid && !isAdmin) {
        res.status(403).json({ error: 'Access denied to this scan.' });
        return;
      }

      res.json({
        scanId: job.scanId,
        status: job.status,
        progress: job.progress,
        currentStage: job.currentStage,
        stages: job.stages,
        error: job.error,
        result: job.result,
      });
    }
  );

  // Retry failed job
  app.post(
    '/api/v1/scans/:scanId/retry',
    rateLimit(20, 60000),
    requireAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const scanId = String(req.params.scanId || '');
      const job = jobRegistry.get(scanId);
      if (!job) {
        res.status(404).json({ error: 'Scan job not found.' });
        return;
      }
      if (job.userId !== req.authUser!.uid) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      if (!job.sourceBuffer) {
        res.status(409).json({ error: 'Original upload buffer is no longer available; please re-upload the document.' });
        return;
      }
      job.status = 'queued';
      job.progress = 5;
      job.error = undefined;
      enqueueForensicJob(job, job.sourceBuffer);
      res.json({ scanId, status: 'queued' });
    }
  );

  // Protected forensic visual artifacts (original, ela, annotated)
  app.get(
    '/api/v1/scans/:scanId/artifact/:kind',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const scanId = String(req.params.scanId || '');
      const kind = String(req.params.kind || '');
      if (!isValidResourceId(scanId) || !['original', 'ela', 'annotated'].includes(kind)) {
        res.status(400).json({ error: 'Invalid artifact request.' });
        return;
      }

      const user = req.authUser!;
      const job = jobRegistry.get(scanId);
      const isAdmin = user.emailVerified && user.email === ADMIN_EMAIL;
      const ownerUid = job ? job.userId : user.uid;

      if (job && job.userId !== user.uid && !isAdmin) {
        res.status(403).json({ error: 'Access denied to scan artifact.' });
        return;
      }

      const targetPath = path.resolve(UPLOADS_ROOT, ownerUid, scanId, `${kind}.png`);
      if (!targetPath.startsWith(UPLOADS_ROOT + path.sep) || !fs.existsSync(targetPath)) {
        res.status(404).json({ error: 'Artifact image not found.' });
        return;
      }

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.sendFile(targetPath);
    }
  );

  // Generate & stream downloadable PDF Forensic Report
  app.post(
    '/api/v1/scans/:scanId/report',
    rateLimit(30, 60000),
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const scanId = String(req.params.scanId || '');
      if (!isValidResourceId(scanId)) {
        res.status(400).json({ error: 'Invalid scan identifier.' });
        return;
      }
      const user = req.authUser!;
      const isAdmin = user.emailVerified && user.email === ADMIN_EMAIL;
      const job = jobRegistry.get(scanId);
      if (job && job.userId !== user.uid && !isAdmin) {
        res.status(403).json({ error: 'Access denied to report.' });
        return;
      }

      const analysis: FullAnalysisPayload | undefined =
        job?.result || (req.body?.analysis as FullAnalysisPayload | undefined);
      if (!analysis || analysis.scanId !== scanId) {
        res.status(404).json({ error: 'Analysis data unavailable for report generation.' });
        return;
      }

      const ownerUid = job ? job.userId : user.uid;
      const scanDir = path.resolve(UPLOADS_ROOT, ownerUid, scanId);
      const safeDir = scanDir.startsWith(UPLOADS_ROOT + path.sep) ? scanDir : undefined;

      try {
        const pdfBuffer = await buildForensicPdfReport(analysis, safeDir);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="AUTHENIX_Report_${scanId}.pdf"`
        );
        res.send(pdfBuffer);
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Failed to build PDF report.',
        });
      }
    }
  );

  // Delete uploaded scan artifacts on disk when user deletes a scan
  app.delete(
    '/api/v1/scans/:scanId/artifacts',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const scanId = String(req.params.scanId || '');
      if (!isValidResourceId(scanId)) {
        res.status(400).json({ error: 'Invalid scan identifier.' });
        return;
      }
      const user = req.authUser!;
      const job = jobRegistry.get(scanId);
      if (job && job.userId !== user.uid && user.email !== ADMIN_EMAIL) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      jobRegistry.delete(scanId);
      const scanDir = path.resolve(UPLOADS_ROOT, user.uid, scanId);
      if (scanDir.startsWith(UPLOADS_ROOT + path.sep) && fs.existsSync(scanDir)) {
        await fsp.rm(scanDir, { recursive: true, force: true });
      }
      res.json({ deleted: true });
    }
  );

  // DocuSense AI RAG Chatbot endpoint (authenticated + prompt-injection safe)
  app.post(
    '/api/v1/chat/message',
    rateLimit(40, 60000),
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const { message, history, selectedScan, recentScans, consentShareOcrText } = req.body || {};
      if (typeof message !== 'string' || message.trim().length === 0) {
        res.status(400).json({ error: 'Message text is required.' });
        return;
      }

      // Enforce ownership if an in-memory scan is referenced
      if (selectedScan && typeof selectedScan.scanId === 'string') {
        const job = jobRegistry.get(selectedScan.scanId);
        const user = req.authUser!;
        const isAdmin = user.emailVerified && user.email === ADMIN_EMAIL;
        if (job && job.userId !== user.uid && !isAdmin) {
          res.status(403).json({ error: 'Unauthorized scan context reference.' });
          return;
        }
      }

      try {
        const result = await generateDocuSenseReply({
          message: message.trim(),
          history: Array.isArray(history) ? history : [],
          selectedScan: selectedScan || null,
          recentScans: Array.isArray(recentScans) ? recentScans : [],
          consentShareOcrText: Boolean(consentShareOcrText),
        });
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'DocuSense AI request failed.';
        const statusCode = msg.includes('GEMINI_API_KEY') ? 503 : 500;
        res.status(statusCode).json({ error: msg });
      }
    }
  );

  // Admin Overview Endpoint
  app.get(
    '/api/v1/admin/overview',
    requireAuth,
    requireAdmin,
    (_req: AuthenticatedRequest, res: Response) => {
      const jobs = Array.from(jobRegistry.values());
      res.json({
        systemHealth: 'operational',
        engineVersion: 'AUTHENIX-CV-Engine-v1.0',
        deepLearningStatus: {
          checkpointLoaded: false,
          supportedDatasets: ['DocTamper', 'CASIA v2.0', 'IMD2020', 'Synthetic Academic Fixtures'],
          trainingScriptPath: 'ml-training/train.py',
        },
        sessionJobs: {
          total: jobs.length,
          queued: jobs.filter((j) => j.status === 'queued').length,
          processing: jobs.filter((j) => j.status === 'processing').length,
          completed: jobs.filter((j) => j.status === 'completed').length,
          failed: jobs.filter((j) => j.status === 'failed').length,
        },
        recentFailedJobs: jobs
          .filter((j) => j.status === 'failed')
          .slice(0, 10)
          .map((j) => ({
            scanId: j.scanId,
            fileName: j.fileName,
            error: j.error || 'Unknown error',
            createdAt: j.createdAt,
          })),
      });
    }
  );

  // Multer & global safe error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  // Vite dev middleware vs static production build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AUTHENIX AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
