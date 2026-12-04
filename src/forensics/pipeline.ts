import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  DeepLearningStatus,
  FullAnalysisPayload,
  PageResult,
  PipelineStageState,
  SupportedFileType,
} from '../types/forensics';
import { extractDocumentEntities } from './entityExtractor';
import { analyzeImageForensics } from './imageForensics';
import { runImageOcr } from './ocrEngine';
import { analyzePdfForensics } from './pdfForensics';
import { computeRiskAssessment } from './riskScoring';
import { computeSha256, isValidResourceId, validateFileBuffer } from './validation';

const MODEL_VERSION = 'AUTHENIX-CV-Engine-v1.0 (Statistical Forensics + PyTorch Interface)';
const MANDATORY_DISCLAIMER =
  'Automated document forensics indicators are preliminary decision-support signals only and do not constitute legal proof or official certification of forgery or authenticity.';
const STANDARD_LIMITATIONS =
  'Statistical ELA, noise-floor, copy-move, and PDF structural checks depend on document resolution, re-encoding history, and scanner quality. No trained PyTorch deep-learning weights are currently loaded; deep-learning classification is reported as unavailable rather than fabricated.';

export async function runFullForensicPipeline(params: {
  scanId: string;
  userId: string;
  fileName: string;
  buffer: Buffer;
  uploadsRoot: string;
  onProgress?: (progress: number, currentStage: string, stages: PipelineStageState[]) => void;
}): Promise<FullAnalysisPayload> {
  const { scanId, userId, fileName, buffer, uploadsRoot, onProgress } = params;

  if (!isValidResourceId(scanId) || !isValidResourceId(userId)) {
    throw new Error('Invalid scan or user identifier.');
  }

  const stages: PipelineStageState[] = [
    { stage: 1, name: 'Document Validation & SHA-256 Hashing', status: 'running' },
    { stage: 2, name: 'PDF / Image Decoding', status: 'pending' },
    { stage: 3, name: 'Preprocessing & Normalization', status: 'pending' },
    { stage: 4, name: 'OCR & Text Extraction', status: 'pending' },
    { stage: 5, name: 'Computer Vision & Structural Forensics', status: 'pending' },
    { stage: 6, name: 'Deep Learning Model Interface', status: 'pending' },
    { stage: 7, name: 'Suspicious Region Localization', status: 'pending' },
    { stage: 8, name: 'Risk Assessment & Report Packaging', status: 'pending' },
  ];

  const notify = (progress: number, label: string) => {
    onProgress?.(progress, label, stages.map((s) => ({ ...s })));
  };

  notify(10, stages[0].name);

  // Stage 1: Document Validation
  const t0 = Date.now();
  const validation = validateFileBuffer(buffer, fileName);
  if (!validation.valid || !validation.detectedType) {
    stages[0].status = 'failed';
    throw new Error(validation.error || 'Document validation failed.');
  }
  const fileType: SupportedFileType = validation.detectedType;
  const sha256 = computeSha256(buffer);
  stages[0].status = 'completed';
  stages[0].durationMs = Date.now() - t0;

  // Confined storage directory under uploads/<userId>/<scanId>
  const resolvedRoot = path.resolve(uploadsRoot);
  const scanDir = path.resolve(resolvedRoot, userId, scanId);
  if (!scanDir.startsWith(resolvedRoot + path.sep)) {
    throw new Error('Unsafe storage path rejected.');
  }
  await fs.mkdir(scanDir, { recursive: true });

  // Stage 2 & 3: Decode
  stages[1].status = 'running';
  notify(25, stages[1].name);

  let ocrText = '';
  let ocrConfidence = 0;
  let ocrEngineNote = '';
  let pageCount = 1;
  let pageResults: PageResult[] = [];

  // Run either PDF or Image Forensics
  if (fileType === 'pdf') {
    const tPdf = Date.now();
    const pdfOut = await analyzePdfForensics(buffer);
    stages[1].status = 'completed';
    stages[1].durationMs = Date.now() - tPdf;

    stages[2].status = 'completed';
    stages[2].note = `Normalized ${pdfOut.pageCount} PDF page coordinate grid(s).`;

    stages[3].status = 'running';
    notify(50, stages[3].name);
    ocrText = pdfOut.extractedText;
    ocrConfidence = pdfOut.ocrConfidence;
    ocrEngineNote = pdfOut.extractedText
      ? 'Extracted native PDF text streams and bounding-box geometry.'
      : 'PDF contains no embedded text stream (scanned image PDF).';
    stages[3].status = 'completed';

    stages[4].status = 'completed';
    pageCount = pdfOut.pageCount;
    pageResults = pdfOut.pageResults;

    // Stage 6: PyTorch DL Interface (Honest Check — no fake pretrained weights)
    const dlStatus: DeepLearningStatus = {
      checkpointLoaded: false,
      architecture: 'ResNet50-UNet Tamper Localizer (PyTorch)',
      statusMessage:
        'No trained PyTorch checkpoint mounted in runtime. Deep learning prediction omitted; statistical structural & metadata indicators active.',
      predictionAvailable: false,
      classificationLabel: 'Unavailable (Checkpoint Not Loaded)',
      confidence: null,
    };
    stages[5].status = 'skipped';
    stages[5].note = 'No PyTorch .pt checkpoint present; skipping synthetic prediction.';

    const allIndicators = [
      ...pdfOut.indicators,
      {
        id: 'ind-dl',
        category: 'Deep Learning Classifier' as const,
        name: 'PyTorch Tampering Localization Network',
        status: 'unavailable' as const,
        score: 0,
        weight: 0,
        confidence: 0,
        summary: 'Deep learning checkpoint not loaded in current environment.',
        details: dlStatus.statusMessage,
      },
    ];

    stages[6].status = 'running';
    notify(80, stages[6].name);
    await Promise.all([
      fs.writeFile(path.join(scanDir, 'original.png'), pdfOut.originalPreviewPng),
      fs.writeFile(path.join(scanDir, 'ela.png'), pdfOut.elaPreviewPng),
      fs.writeFile(path.join(scanDir, 'annotated.png'), pdfOut.annotatedPreviewPng),
      fs.writeFile(path.join(scanDir, `source.${fileType}`), buffer),
    ]);
    stages[6].status = 'completed';

    stages[7].status = 'running';
    notify(92, stages[7].name);
    const hasEvidence = pdfOut.pageCount > 0;
    const risk = computeRiskAssessment(allIndicators, hasEvidence);
    const entities = extractDocumentEntities(ocrText);
    stages[7].status = 'completed';

    return {
      scanId,
      resultId: `res_${scanId}`,
      fileName,
      fileType,
      fileSize: buffer.length,
      sha256,
      status: 'completed',
      progress: 100,
      currentStage: 'Completed',
      stages,
      riskScore: risk.riskScore,
      riskLevel: risk.riskLevel,
      evidenceSufficiency: risk.evidenceSufficiency,
      pageCount,
      ocrText,
      ocrConfidence,
      ocrEngineNote,
      entities,
      indicators: allIndicators,
      regions: pdfOut.regions,
      pageResults,
      metadata: pdfOut.metadata,
      deepLearning: dlStatus,
      modelVersion: MODEL_VERSION,
      limitations: STANDARD_LIMITATIONS,
      disclaimer: MANDATORY_DISCLAIMER,
      artifacts: {
        originalUrl: `/api/v1/scans/${scanId}/artifact/original`,
        elaUrl: `/api/v1/scans/${scanId}/artifact/ela`,
        annotatedUrl: `/api/v1/scans/${scanId}/artifact/annotated`,
      },
      createdAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
    };
  }

  // Image Document Pipeline (JPG / JPEG / PNG)
  const tImg = Date.now();
  const imgOut = analyzeImageForensics(buffer, fileType);
  stages[1].status = 'completed';
  stages[1].durationMs = Date.now() - tImg;
  stages[2].status = 'completed';
  stages[2].note = `Decoded ${imgOut.width}x${imgOut.height} raster and normalized grayscale luminance.`;

  // Stage 4: OCR Extraction
  stages[3].status = 'running';
  notify(50, stages[3].name);
  const ocrOut = await runImageOcr(imgOut.originalPngBuffer);
  ocrText = ocrOut.text;
  ocrConfidence = ocrOut.confidence;
  ocrEngineNote = ocrOut.engineNote;
  stages[3].status = 'completed';

  // Stage 5: Image Forensics
  stages[4].status = 'completed';
  notify(70, stages[4].name);

  // Stage 6: PyTorch DL Interface
  const dlStatus: DeepLearningStatus = {
    checkpointLoaded: false,
    architecture: 'ResNet50-UNet Tamper Localizer (PyTorch)',
    statusMessage:
      'No trained PyTorch checkpoint mounted in runtime. Deep learning prediction omitted; statistical CV forensics active.',
    predictionAvailable: false,
    classificationLabel: 'Unavailable (Checkpoint Not Loaded)',
    confidence: null,
  };
  stages[5].status = 'skipped';
  stages[5].note = 'No PyTorch .pt checkpoint present; skipping synthetic prediction.';

  const allIndicators = [
    ...imgOut.indicators,
    {
      id: 'ind-dl',
      category: 'Deep Learning Classifier' as const,
      name: 'PyTorch Tampering Localization Network',
      status: 'unavailable' as const,
      score: 0,
      weight: 0,
      confidence: 0,
      summary: 'Deep learning checkpoint not loaded in current environment.',
      details: dlStatus.statusMessage,
    },
  ];

  // Stage 7: Save Visual Artifacts
  stages[6].status = 'running';
  notify(85, stages[6].name);
  await Promise.all([
    fs.writeFile(path.join(scanDir, 'original.png'), imgOut.originalPngBuffer),
    fs.writeFile(path.join(scanDir, 'ela.png'), imgOut.elaPngBuffer),
    fs.writeFile(path.join(scanDir, 'annotated.png'), imgOut.annotatedPngBuffer),
    fs.writeFile(path.join(scanDir, `source.${fileType}`), buffer),
  ]);
  stages[6].status = 'completed';

  // Stage 8: Risk Assessment
  stages[7].status = 'running';
  notify(95, stages[7].name);
  const hasEvidence = imgOut.width >= 32 && imgOut.height >= 32;
  const risk = computeRiskAssessment(allIndicators, hasEvidence);
  const entities = extractDocumentEntities(ocrText);

  pageResults = [
    {
      pageNumber: 1,
      width: imgOut.width,
      height: imgOut.height,
      textPreview: ocrText.slice(0, 320),
      wordCount: ocrText ? ocrText.split(/\s+/).length : 0,
      fontsDetected: [],
      anomaliesCount: imgOut.regions.length,
      pageRiskScore: risk.riskScore,
    },
  ];
  stages[7].status = 'completed';

  return {
    scanId,
    resultId: `res_${scanId}`,
    fileName,
    fileType,
    fileSize: buffer.length,
    sha256,
    status: 'completed',
    progress: 100,
    currentStage: 'Completed',
    stages,
    riskScore: risk.riskScore,
    riskLevel: risk.riskLevel,
    evidenceSufficiency: risk.evidenceSufficiency,
    pageCount: 1,
    ocrText,
    ocrConfidence,
    ocrEngineNote,
    entities,
    indicators: allIndicators,
    regions: imgOut.regions,
    pageResults,
    metadata: imgOut.metadata,
    deepLearning: dlStatus,
    modelVersion: MODEL_VERSION,
    limitations: STANDARD_LIMITATIONS,
    disclaimer: MANDATORY_DISCLAIMER,
    artifacts: {
      originalUrl: `/api/v1/scans/${scanId}/artifact/original`,
      elaUrl: `/api/v1/scans/${scanId}/artifact/ela`,
      annotatedUrl: `/api/v1/scans/${scanId}/artifact/annotated`,
    },
    createdAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
  };
}
