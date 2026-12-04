import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PNG } from 'pngjs';
import type {
  ForensicIndicator,
  MetadataSummary,
  PageResult,
  SuspiciousRegion,
} from '../types/forensics';
import { MAX_PDF_PAGES } from './validation';

export interface PdfForensicsOutput {
  pageCount: number;
  extractedText: string;
  ocrConfidence: number;
  indicators: ForensicIndicator[];
  regions: SuspiciousRegion[];
  pageResults: PageResult[];
  metadata: MetadataSummary;
  originalPreviewPng: Buffer;
  elaPreviewPng: Buffer;
  annotatedPreviewPng: Buffer;
}

const SUSPICIOUS_PDF_PRODUCERS = [
  'photoshop',
  'canva',
  'gimp',
  'ilovepdf',
  'smallpdf',
  'sejda',
  'foxit',
  'nitro',
  'pdfescape',
  'libreoffice draw',
  'inkscape',
  'illustrator',
];

function drawFilledBox(
  rgba: Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number,
  bw: number,
  bh: number,
  fill: [number, number, number],
  border?: [number, number, number]
): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(w - 1, Math.round(x + Math.max(2, bw)));
  const y1 = Math.min(h - 1, Math.round(y + Math.max(2, bh)));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const idx = (py * w + px) * 4;
      const isEdge = border && (px === x0 || px === x1 || py === y0 || py === y1 || px === x0 + 1 || py === y0 + 1);
      const c = isEdge && border ? border : fill;
      rgba[idx] = c[0];
      rgba[idx + 1] = c[1];
      rgba[idx + 2] = c[2];
      rgba[idx + 3] = 255;
    }
  }
}

export async function analyzePdfForensics(buffer: Buffer): Promise<PdfForensicsOutput> {
  const rawAscii = buffer.toString('latin1');
  const eofMatches = rawAscii.match(/%%EOF/g) || [];
  const incrementalUpdates = Math.max(0, eofMatches.length - 1);

  let pdfCreator = '';
  let pdfProducer = '';
  let pdfCreationDate = '';
  let pdfModDate = '';
  let pdfLibPageCount = 1;

  try {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    pdfLibPageCount = pdfDoc.getPageCount();
    pdfCreator = pdfDoc.getCreator() || '';
    pdfProducer = pdfDoc.getProducer() || '';
    const cd = pdfDoc.getCreationDate();
    const md = pdfDoc.getModificationDate();
    pdfCreationDate = cd ? cd.toISOString() : '';
    pdfModDate = md ? md.toISOString() : '';
  } catch {
    // Continue to pdfjs inspection if pdf-lib metadata parsing encounters non-standard xref
  }

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
  });
  const pdf = await loadingTask.promise;
  const pageCount = Math.min(MAX_PDF_PAGES, pdf.numPages || pdfLibPageCount || 1);

  const pageResults: PageResult[] = [];
  const allTextChunks: string[] = [];
  const suspiciousRegions: SuspiciousRegion[] = [];
  let totalFontAnomalies = 0;
  let page1Boxes: { nx: number; ny: number; nw: number; nh: number; anomalous: boolean }[] = [];

  for (let pNum = 1; pNum <= pageCount; pNum++) {
    const page = await pdf.getPage(pNum);
    const viewport = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();

    const fonts = new Set<string>();
    const lineGroups = new Map<number, { font: string; height: number; x: number; w: number; str: string }[]>();
    const pageWords: string[] = [];

    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      pageWords.push(item.str);
      const fontName = item.fontName || 'unknown';
      fonts.add(fontName);

      const tx = item.transform;
      const x = tx[4];
      const yFromTop = viewport.height - tx[5];
      const h = Math.max(6, Math.abs(tx[3]) || item.height || 10);
      const w = Math.max(6, item.width || item.str.length * 5);

      const lineBucket = Math.round(yFromTop / 6) * 6;
      const group = lineGroups.get(lineBucket) || [];
      group.push({ font: fontName, height: h, x, w, str: item.str });
      lineGroups.set(lineBucket, group);

      if (pNum === 1 && page1Boxes.length < 250) {
        page1Boxes.push({
          nx: Math.max(0, Math.min(0.98, x / viewport.width)),
          ny: Math.max(0, Math.min(0.98, (yFromTop - h) / viewport.height)),
          nw: Math.max(0.01, Math.min(0.8, w / viewport.width)),
          nh: Math.max(0.01, Math.min(0.1, h / viewport.height)),
          anomalous: false,
        });
      }
    }

    // Detect lines with mixed font sizes or >2 distinct font families on the same baseline
    let pageAnomalies = 0;
    for (const [lineY, items] of lineGroups.entries()) {
      if (items.length < 2) continue;
      const distinctFonts = new Set(items.map((i) => i.font));
      const heights = items.map((i) => i.height);
      const maxH = Math.max(...heights);
      const minH = Math.min(...heights);

      if (distinctFonts.size >= 3 || (minH > 0 && maxH / minH > 1.45 && items.some((i) => /\d/.test(i.str)))) {
        pageAnomalies++;
        totalFontAnomalies++;
        const first = items[0];
        if (suspiciousRegions.length < 15) {
          suspiciousRegions.push({
            id: `reg-pdf-${pNum}-${lineY}`,
            page: pNum,
            x: Math.round(first.x),
            y: Math.round(lineY),
            width: Math.round(Math.max(80, items.reduce((a, b) => a + b.w, 0))),
            height: Math.round(maxH + 6),
            normX: Math.max(0.02, first.x / viewport.width),
            normY: Math.max(0.02, (lineY - maxH) / viewport.height),
            normWidth: Math.min(0.85, Math.max(0.15, items.reduce((a, b) => a + b.w, 0) / viewport.width)),
            normHeight: Math.min(0.12, (maxH + 6) / viewport.height),
            severity: 'medium',
            indicatorType: 'PDF Structure & Fonts',
            reason: `Baseline y=${lineY} mixes ${distinctFonts.size} fonts / height ratio ${(maxH / Math.max(1, minH)).toFixed(2)}x`,
            confidence: 74,
          });
        }
        if (pNum === 1) {
          for (const b of page1Boxes) {
            if (Math.abs(b.ny * viewport.height - (lineY - maxH)) < 14) {
              b.anomalous = true;
            }
          }
        }
      }
    }

    const joined = pageWords.join(' ').trim();
    allTextChunks.push(joined);

    pageResults.push({
      pageNumber: pNum,
      width: Math.round(viewport.width),
      height: Math.round(viewport.height),
      textPreview: joined.slice(0, 320),
      wordCount: joined ? joined.split(/\s+/).length : 0,
      fontsDetected: Array.from(fonts).slice(0, 12),
      anomaliesCount: pageAnomalies,
      pageRiskScore: Math.min(90, pageAnomalies * 22 + incrementalUpdates * 15),
    });
  }

  const extractedText = allTextChunks.join('\n\n').trim();
  const hasEmbeddedText = extractedText.length > 15;

  const combinedToolsStr = `${pdfCreator} ${pdfProducer}`.toLowerCase();
  const softwareTraces = SUSPICIOUS_PDF_PRODUCERS.filter((t) => combinedToolsStr.includes(t));
  const datesDiffer = Boolean(
    pdfCreationDate &&
      pdfModDate &&
      Math.abs(new Date(pdfModDate).getTime() - new Date(pdfCreationDate).getTime()) > 120000
  );

  const structureScore = Math.min(90, incrementalUpdates * 28 + (datesDiffer ? 24 : 0));
  const fontScore = Math.min(82, totalFontAnomalies * 20);
  const metadataScore = softwareTraces.length > 0 ? 68 : datesDiffer ? 35 : 0;

  // Render clean 600x800 structural layout & anomaly preview PNGs for Page 1
  const pw = 600;
  const ph = 800;
  const origRgba = new Uint8Array(pw * ph * 4).fill(255);
  const elaRgba = new Uint8Array(pw * ph * 4);
  for (let i = 0; i < pw * ph; i++) {
    elaRgba[i * 4] = 15;
    elaRgba[i * 4 + 1] = 23;
    elaRgba[i * 4 + 2] = 42;
    elaRgba[i * 4 + 3] = 255;
  }

  for (const box of page1Boxes) {
    const bx = box.nx * pw;
    const by = box.ny * ph;
    const bw = box.nw * pw;
    const bh = box.nh * ph;
    drawFilledBox(origRgba, pw, ph, bx, by, bw, bh, [226, 232, 240], [148, 163, 184]);
    drawFilledBox(
      elaRgba,
      pw,
      ph,
      bx,
      by,
      bw,
      bh,
      box.anomalous ? [220, 38, 38] : [56, 189, 248],
      box.anomalous ? [254, 202, 202] : undefined
    );
  }

  const annotatedRgba = new Uint8Array(origRgba);
  for (const reg of suspiciousRegions.filter((r) => r.page === 1)) {
    drawFilledBox(
      annotatedRgba,
      pw,
      ph,
      reg.normX * pw,
      reg.normY * ph,
      reg.normWidth * pw,
      reg.normHeight * ph,
      [254, 226, 226],
      [220, 38, 38]
    );
  }

  const encodeBuf = (rgba: Uint8Array): Buffer => {
    const png = new PNG({ width: pw, height: ph });
    Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength).copy(png.data);
    return PNG.sync.write(png);
  };

  const indicators: ForensicIndicator[] = [
    {
      id: 'ind-pdf-incremental',
      category: 'PDF Structure & Fonts',
      name: 'PDF Incremental Updates & Revision Chain',
      status: incrementalUpdates >= 2 ? 'suspicious' : incrementalUpdates === 1 ? 'elevated' : 'normal',
      score: structureScore,
      weight: 0.36,
      confidence: 92,
      summary:
        incrementalUpdates === 0
          ? 'Single %%EOF marker found; no appended incremental PDF revisions detected.'
          : `Detected ${incrementalUpdates} incremental PDF revision(s) (%%EOF count = ${eofMatches.length}).`,
      details: 'Multiple %%EOF trailers indicate the PDF was re-saved or modified after initial generation.',
    },
    {
      id: 'ind-pdf-fonts',
      category: 'PDF Structure & Fonts',
      name: 'Text Bounding-Box & Font Consistency',
      status: fontScore >= 45 ? 'suspicious' : fontScore >= 20 ? 'elevated' : 'normal',
      score: fontScore,
      weight: 0.34,
      confidence: hasEmbeddedText ? 82 : 40,
      summary: !hasEmbeddedText
        ? 'PDF contains minimal selectable text (likely a scanned image wrapped in PDF).'
        : totalFontAnomalies === 0
          ? 'Text baselines and embedded font scales appear structurally consistent.'
          : `${totalFontAnomalies} baseline line(s) exhibit mixed font families or sudden size jumps.`,
      details: `Inspected ${pageCount} page(s) via PDF text-stream geometry.`,
    },
    {
      id: 'ind-pdf-metadata',
      category: 'Metadata Inspection',
      name: 'PDF Producer, Creator & Timestamp Audit',
      status: metadataScore >= 55 ? 'suspicious' : metadataScore >= 25 ? 'elevated' : 'normal',
      score: metadataScore,
      weight: 0.3,
      confidence: 88,
      summary:
        softwareTraces.length > 0
          ? `PDF Producer/Creator references editing software: ${softwareTraces.join(', ')}.`
          : datesDiffer
            ? 'PDF ModDate differs significantly from CreationDate.'
            : 'PDF metadata producer and timestamps show no editing software anomalies.',
      details: `Creator: ${pdfCreator || 'N/A'} | Producer: ${pdfProducer || 'N/A'} | Created: ${pdfCreationDate || 'N/A'} | Modified: ${pdfModDate || 'N/A'}`,
    },
  ];

  const metadata: MetadataSummary = {
    fileType: 'pdf',
    dimensions: pageResults[0] ? { width: pageResults[0].width, height: pageResults[0].height } : undefined,
    softwareTraces,
    exifFields: {},
    pdfCreator: pdfCreator || undefined,
    pdfProducer: pdfProducer || undefined,
    pdfCreationDate: pdfCreationDate || undefined,
    pdfModDate: pdfModDate || undefined,
    pdfIncrementalUpdates: incrementalUpdates,
    hasEditingSoftwareTrace: softwareTraces.length > 0 || datesDiffer,
  };

  return {
    pageCount,
    extractedText,
    ocrConfidence: hasEmbeddedText ? 96 : 0,
    indicators,
    regions: suspiciousRegions,
    pageResults,
    metadata,
    originalPreviewPng: encodeBuf(origRgba),
    elaPreviewPng: encodeBuf(elaRgba),
    annotatedPreviewPng: encodeBuf(annotatedRgba),
  };
}
