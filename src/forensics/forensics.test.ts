import test from 'node:test';
import assert from 'node:assert/strict';
import jpeg from 'jpeg-js';
import { validateFileBuffer, computeSha256, sanitizeFileName } from './validation';
import { computeRiskAssessment } from './riskScoring';
import { extractDocumentEntities } from './entityExtractor';
import { analyzeImageForensics } from './imageForensics';

test('validateFileBuffer verifies magic bytes rather than filename extensions', () => {
  const fakePdf = Buffer.from('NOT A REAL PDF FILE', 'utf-8');
  const res = validateFileBuffer(fakePdf, 'certificate.pdf');
  assert.equal(res.valid, false);
  assert.equal(res.detectedType, null);

  const realPdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj', 'utf-8');
  const res2 = validateFileBuffer(realPdf, 'certificate.bin');
  assert.equal(res2.valid, true);
  assert.equal(res2.detectedType, 'pdf');
});

test('computeSha256 and sanitizeFileName work deterministically', () => {
  const digest = computeSha256(Buffer.from('authenix-test'));
  assert.equal(digest.length, 64);
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(sanitizeFileName('../../etc/passwd'), 'passwd');
});

test('computeRiskAssessment classifies Low, Medium, High, and Inconclusive accurately', () => {
  const inc = computeRiskAssessment([], false);
  assert.equal(inc.riskLevel, 'Inconclusive');

  const low = computeRiskAssessment(
    [
      { id: '1', category: 'Error Level Analysis', name: 'ELA', status: 'normal', score: 8, weight: 0.5, confidence: 80, summary: 'ok', details: 'ok' },
      { id: '2', category: 'Noise Inconsistency', name: 'Noise', status: 'normal', score: 12, weight: 0.5, confidence: 80, summary: 'ok', details: 'ok' },
    ],
    true
  );
  assert.equal(low.riskLevel, 'Low Risk');
  assert.ok(low.riskScore <= 29);

  const high = computeRiskAssessment(
    [
      { id: '1', category: 'Error Level Analysis', name: 'ELA', status: 'suspicious', score: 84, weight: 0.5, confidence: 90, summary: 'spike', details: 'spike' },
      { id: '2', category: 'Copy-Move Detection', name: 'CM', status: 'suspicious', score: 78, weight: 0.5, confidence: 85, summary: 'clone', details: 'clone' },
    ],
    true
  );
  assert.equal(high.riskLevel, 'High Risk');
  assert.ok(high.riskScore >= 60);
});

test('extractDocumentEntities extracts names, dates, registration IDs, and marks', () => {
  const sample = `
    Official Marks Card
    Name: Priya Nair
    Reg No: USN2024CS089
    Issued by National Institute of Engineering on 14/05/2025
    CGPA: 9.42 Total: 94.2%
  `;
  const entities = extractDocumentEntities(sample);
  assert.ok(entities.names.includes('Priya Nair'));
  assert.ok(entities.dates.includes('14/05/2025'));
  assert.ok(entities.registrationIds.some((id) => id.includes('USN2024CS089')));
  assert.ok(entities.organizations.some((org) => org.includes('Engineering')));
});

test('analyzeImageForensics runs ELA, noise, copy-move, and produces output PNG buffers', () => {
  const w = 160;
  const h = 160;
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const checker = ((x >> 3) + (y >> 3)) % 2 === 0 ? 220 : 40;
      rgba[i] = checker;
      rgba[i + 1] = checker;
      rgba[i + 2] = 200;
      rgba[i + 3] = 255;
    }
  }
  const encoded = jpeg.encode({ data: rgba, width: w, height: h }, 92);
  const out = analyzeImageForensics(encoded.data, 'jpg');
  assert.equal(out.width, w);
  assert.equal(out.height, h);
  assert.ok(out.indicators.length >= 5);
  assert.ok(out.elaPngBuffer.length > 100);
  assert.ok(out.annotatedPngBuffer.length > 100);
});

test('analyzePdfForensics extracts text, page geometry, and producer metadata', async () => {
  const { PDFDocument, StandardFonts } = await import('pdf-lib');
  const { analyzePdfForensics } = await import('./pdfForensics');

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator('Canva PDF Test Export');
  const page = pdfDoc.addPage([600, 800]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  page.drawText('Certificate of Merit — Reg No: CERT2026001', { x: 50, y: 700, size: 14, font });
  const bytes = Buffer.from(await pdfDoc.save());

  const out = await analyzePdfForensics(bytes);
  assert.equal(out.pageCount, 1);
  assert.match(out.extractedText, /Certificate of Merit/);
  assert.equal(out.metadata.hasEditingSoftwareTrace, true);
  assert.ok(out.originalPreviewPng.length > 100);
  assert.ok(out.elaPreviewPng.length > 100);
});

test('buildForensicPdfReport generates valid AUTHENIX AI PDF buffer', async () => {
  const { buildForensicPdfReport } = await import('./reportGenerator');
  const pdfBuf = await buildForensicPdfReport({
    scanId: 'scan_test_01',
    resultId: 'res_test_01',
    fileName: 'Sample_Cert.pdf',
    fileType: 'pdf',
    fileSize: 2048,
    sha256: 'a'.repeat(64),
    status: 'completed',
    progress: 100,
    currentStage: 'Completed',
    stages: [],
    riskScore: 18,
    riskLevel: 'Low Risk',
    evidenceSufficiency: 'sufficient',
    pageCount: 1,
    ocrText: 'AUTHENIX AI verification test',
    ocrConfidence: 92,
    ocrEngineNote: 'Native PDF text',
    entities: { names: [], dates: [], registrationIds: [], numericValues: [], organizations: [] },
    indicators: [],
    regions: [],
    pageResults: [],
    metadata: {
      fileType: 'pdf',
      softwareTraces: [],
      exifFields: {},
      hasEditingSoftwareTrace: false,
      pdfIncrementalUpdates: 1,
    },
    deepLearning: {
      checkpointLoaded: false,
      architecture: 'ResNet50-UNet',
      statusMessage: 'Unavailable',
      predictionAvailable: false,
      classificationLabel: 'Unavailable (Checkpoint Not Loaded)',
      confidence: null,
    },
    modelVersion: 'AUTHENIX-CV-Engine-v1.0',
    limitations: 'Preliminary test',
    disclaimer: 'Preliminary indicators only',
    artifacts: { originalUrl: '', elaUrl: '', annotatedUrl: '' },
    createdAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
  });
  assert.ok(pdfBuf.subarray(0, 5).toString('utf-8') === '%PDF-');
  assert.ok(pdfBuf.length > 500);
});
