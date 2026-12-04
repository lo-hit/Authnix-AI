import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import type {
  ForensicIndicator,
  MetadataSummary,
  SupportedFileType,
  SuspiciousRegion,
} from '../types/forensics';

export interface DecodedRaster {
  width: number;
  height: number;
  rgba: Uint8Array;
}

export interface ImageForensicsOutput {
  width: number;
  height: number;
  indicators: ForensicIndicator[];
  regions: SuspiciousRegion[];
  metadata: MetadataSummary;
  originalPngBuffer: Buffer;
  elaPngBuffer: Buffer;
  annotatedPngBuffer: Buffer;
}

const KNOWN_EDITING_TOOLS = [
  'adobe photoshop',
  'photoshop',
  'gimp',
  'canva',
  'photopea',
  'illustrator',
  'coreldraw',
  'pixelmator',
  'snapseed',
  'picsart',
  'lightroom',
  'affinity photo',
  'paint.net',
  'microsoft paint',
  'foxit',
  'sejda',
  'ilovepdf',
  'smallpdf',
];

export function decodeImageBuffer(
  buffer: Buffer,
  fileType: SupportedFileType
): DecodedRaster {
  if (fileType === 'png') {
    const parsed = PNG.sync.read(buffer);
    return {
      width: parsed.width,
      height: parsed.height,
      rgba: new Uint8Array(parsed.data),
    };
  }
  const decoded = jpeg.decode(buffer, {
    useTArray: true,
    formatAsRGBA: true,
    tolerantDecoding: true,
    maxResolutionInMP: 35,
  });
  return {
    width: decoded.width,
    height: decoded.height,
    rgba: decoded.data,
  };
}

export function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const png = new PNG({ width, height });
  Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength).copy(png.data);
  return PNG.sync.write(png);
}

/**
 * Downscales large images to maxDim for fast, consistent forensic grid analysis
 * while preserving coordinate mapping back to original dimensions.
 */
function resizeNearest(
  src: DecodedRaster,
  maxDim = 640
): { width: number; height: number; rgba: Uint8Array; scaleX: number; scaleY: number } {
  const longest = Math.max(src.width, src.height);
  if (longest <= maxDim) {
    return {
      width: src.width,
      height: src.height,
      rgba: src.rgba,
      scaleX: 1,
      scaleY: 1,
    };
  }
  const ratio = maxDim / longest;
  const w = Math.max(32, Math.round(src.width * ratio));
  const h = Math.max(32, Math.round(src.height * ratio));
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(src.height - 1, Math.floor((y / h) * src.height));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(src.width - 1, Math.floor((x / w) * src.width));
      const si = (sy * src.width + sx) * 4;
      const di = (y * w + x) * 4;
      out[di] = src.rgba[si];
      out[di + 1] = src.rgba[si + 1];
      out[di + 2] = src.rgba[si + 2];
      out[di + 3] = 255;
    }
  }
  return {
    width: w,
    height: h,
    rgba: out,
    scaleX: src.width / w,
    scaleY: src.height / h,
  };
}

function inspectImageMetadata(
  buffer: Buffer,
  fileType: SupportedFileType,
  width: number,
  height: number
): MetadataSummary {
  const headerSlice = buffer.subarray(0, Math.min(buffer.length, 65536));
  const ascii = headerSlice.toString('latin1');
  const lower = ascii.toLowerCase();

  const softwareTraces: string[] = [];
  for (const tool of KNOWN_EDITING_TOOLS) {
    if (lower.includes(tool)) {
      softwareTraces.push(tool);
    }
  }

  const exifFields: Record<string, string> = {};
  if (fileType === 'jpg' || fileType === 'jpeg') {
    if (ascii.includes('Exif')) exifFields['EXIF Header'] = 'Present';
    if (ascii.includes('JFIF')) exifFields['JFIF Marker'] = 'Present';
    if (ascii.includes('http://ns.adobe.com/xap')) exifFields['Adobe XMP'] = 'Embedded';
    // Check JPEG quantization tables (DQT 0xFF 0xDB) count
    let dqtCount = 0;
    for (let i = 0; i < Math.min(buffer.length - 1, 16384); i++) {
      if (buffer[i] === 0xff && buffer[i + 1] === 0xdb) dqtCount++;
    }
    exifFields['Quantization Tables'] = String(dqtCount);
  } else if (fileType === 'png') {
    const textMatches = ascii.match(/(?:Software|Author|Creation Time|Comment)[^\x00]{1,80}/g);
    if (textMatches) {
      textMatches.slice(0, 5).forEach((m, idx) => {
        exifFields[`PNG Chunk ${idx + 1}`] = m.replace(/[^\x20-\x7e]/g, ' ').trim();
      });
    }
  }

  return {
    fileType,
    dimensions: { width, height },
    softwareTraces: Array.from(new Set(softwareTraces)),
    exifFields,
    hasEditingSoftwareTrace: softwareTraces.length > 0,
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function drawRectOnRgba(
  rgba: Uint8Array,
  imgW: number,
  imgH: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: [number, number, number],
  thickness = 3
): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(imgW - 1, Math.round(x + w));
  const y1 = Math.min(imgH - 1, Math.round(y + h));

  // Subtle translucent fill tint
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const idx = (py * imgW + px) * 4;
      const isBorder =
        px < x0 + thickness ||
        px > x1 - thickness ||
        py < y0 + thickness ||
        py > y1 - thickness;
      if (isBorder) {
        rgba[idx] = color[0];
        rgba[idx + 1] = color[1];
        rgba[idx + 2] = color[2];
        rgba[idx + 3] = 255;
      } else {
        rgba[idx] = Math.round(rgba[idx] * 0.85 + color[0] * 0.15);
        rgba[idx + 1] = Math.round(rgba[idx + 1] * 0.85 + color[1] * 0.15);
        rgba[idx + 2] = Math.round(rgba[idx + 2] * 0.85 + color[2] * 0.15);
      }
    }
  }
}

export function analyzeImageForensics(
  buffer: Buffer,
  fileType: SupportedFileType
): ImageForensicsOutput {
  const decoded = decodeImageBuffer(buffer, fileType);
  const work = resizeNearest(decoded, 640);
  const { width: w, height: h, rgba, scaleX, scaleY } = work;

  const metadata = inspectImageMetadata(buffer, fileType, decoded.width, decoded.height);

  // --- 1. ERROR LEVEL ANALYSIS (ELA) ---
  const recompressed = jpeg.encode({ data: rgba, width: w, height: h }, 90);
  const recompDecoded = jpeg.decode(recompressed.data, {
    useTArray: true,
    formatAsRGBA: true,
    tolerantDecoding: true,
  });

  const elaRgba = new Uint8Array(w * h * 4);
  const elaErrorMap = new Float32Array(w * h);

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const dr = Math.abs(rgba[p] - recompDecoded.data[p]);
    const dg = Math.abs(rgba[p + 1] - recompDecoded.data[p + 1]);
    const db = Math.abs(rgba[p + 2] - recompDecoded.data[p + 2]);
    const avgDiff = (dr + dg + db) / 3;
    elaErrorMap[i] = avgDiff;

    // Colorize ELA heatmap: deep navy -> cyan -> amber -> crimson
    const amp = Math.min(255, avgDiff * 14);
    if (amp < 64) {
      elaRgba[p] = 10;
      elaRgba[p + 1] = Math.round(25 + amp * 1.8);
      elaRgba[p + 2] = Math.round(60 + amp * 2.5);
    } else if (amp < 150) {
      const t = (amp - 64) / 86;
      elaRgba[p] = Math.round(20 + t * 225);
      elaRgba[p + 1] = Math.round(160 + t * 40);
      elaRgba[p + 2] = Math.round(210 - t * 180);
    } else {
      const t = (amp - 150) / 105;
      elaRgba[p] = 245;
      elaRgba[p + 1] = Math.round(200 - t * 165);
      elaRgba[p + 2] = Math.round(30 - t * 20);
    }
    elaRgba[p + 3] = 255;
  }

  // Block-level ELA stats (16x16 blocks)
  const blockSize = 16;
  const cols = Math.floor(w / blockSize);
  const rows = Math.floor(h / blockSize);
  const blockElaMeans: { gx: number; gy: number; mean: number }[] = [];

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      let sum = 0;
      for (let dy = 0; dy < blockSize; dy++) {
        for (let dx = 0; dx < blockSize; dx++) {
          const idx = (gy * blockSize + dy) * w + (gx * blockSize + dx);
          sum += elaErrorMap[idx];
        }
      }
      blockElaMeans.push({ gx, gy, mean: sum / (blockSize * blockSize) });
    }
  }

  const elaMed = median(blockElaMeans.map((b) => b.mean));
  const elaAbsDevs = blockElaMeans.map((b) => Math.abs(b.mean - elaMed));
  const elaMad = Math.max(0.35, median(elaAbsDevs));

  const suspiciousRegions: SuspiciousRegion[] = [];
  let elaOutliers = 0;
  const maxElaZ = blockElaMeans.reduce((acc, b) => {
    const z = (b.mean - elaMed) / (1.4826 * elaMad);
    if (z > 3.6 && b.mean > 4.5) {
      elaOutliers++;
      if (suspiciousRegions.length < 18) {
        const px = Math.round(b.gx * blockSize * scaleX);
        const py = Math.round(b.gy * blockSize * scaleY);
        const pw = Math.round(blockSize * scaleX * 1.5);
        const ph = Math.round(blockSize * scaleY * 1.5);
        suspiciousRegions.push({
          id: `reg-ela-${b.gx}-${b.gy}`,
          page: 1,
          x: px,
          y: py,
          width: pw,
          height: ph,
          normX: (b.gx * blockSize) / w,
          normY: (b.gy * blockSize) / h,
          normWidth: Math.min(0.25, (blockSize * 1.5) / w),
          normHeight: Math.min(0.25, (blockSize * 1.5) / h),
          severity: z > 5.5 ? 'high' : 'medium',
          indicatorType: 'Error Level Analysis',
          reason: `Localized compression residual divergence (z=${z.toFixed(1)}, mean=${b.mean.toFixed(1)})`,
          confidence: Math.min(92, Math.round(52 + z * 5)),
        });
      }
    }
    return Math.max(acc, z);
  }, 0);

  const elaOutlierRatio = blockElaMeans.length > 0 ? elaOutliers / blockElaMeans.length : 0;
  const elaScore =
    fileType === 'png'
      ? Math.min(45, Math.round(elaOutlierRatio * 220)) // PNGs aren't natively JPEG-compressed; interpret cautiously
      : Math.min(92, Math.round(elaOutlierRatio * 480 + Math.max(0, maxElaZ - 2.8) * 6));

  // --- 2. LAPLACIAN NOISE INCONSISTENCY ---
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
  }

  const lap = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      lap[i] = Math.abs(
        4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - w] - gray[i + w]
      );
    }
  }

  const nBlock = 24;
  const nCols = Math.floor(w / nBlock);
  const nRows = Math.floor(h / nBlock);
  const noiseStats: { gx: number; gy: number; std: number }[] = [];

  for (let gy = 0; gy < nRows; gy++) {
    for (let gx = 0; gx < nCols; gx++) {
      let sum = 0;
      let sumSq = 0;
      let count = 0;
      for (let dy = 1; dy < nBlock - 1; dy++) {
        for (let dx = 1; dx < nBlock - 1; dx++) {
          const val = lap[(gy * nBlock + dy) * w + (gx * nBlock + dx)];
          sum += val;
          sumSq += val * val;
          count++;
        }
      }
      const mean = sum / count;
      const variance = Math.max(0, sumSq / count - mean * mean);
      noiseStats.push({ gx, gy, std: Math.sqrt(variance) });
    }
  }

  const noiseMed = median(noiseStats.map((n) => n.std));
  const noiseMad = Math.max(0.8, median(noiseStats.map((n) => Math.abs(n.std - noiseMed))));
  let noiseOutliers = 0;
  for (const n of noiseStats) {
    const z = Math.abs(n.std - noiseMed) / (1.4826 * noiseMad);
    if (z > 3.2 && n.std > 6) {
      noiseOutliers++;
      if (suspiciousRegions.length < 24) {
        suspiciousRegions.push({
          id: `reg-noise-${n.gx}-${n.gy}`,
          page: 1,
          x: Math.round(n.gx * nBlock * scaleX),
          y: Math.round(n.gy * nBlock * scaleY),
          width: Math.round(nBlock * scaleX),
          height: Math.round(nBlock * scaleY),
          normX: (n.gx * nBlock) / w,
          normY: (n.gy * nBlock) / h,
          normWidth: nBlock / w,
          normHeight: nBlock / h,
          severity: z > 5 ? 'high' : 'medium',
          indicatorType: 'Noise Inconsistency',
          reason: `High-frequency Laplacian noise variance anomaly (z=${z.toFixed(1)})`,
          confidence: Math.min(89, Math.round(50 + z * 5)),
        });
      }
    }
  }
  const noiseRatio = noiseStats.length > 0 ? noiseOutliers / noiseStats.length : 0;
  const noiseScore = Math.min(88, Math.round(noiseRatio * 420));

  // --- 3. COPY-MOVE CLONE DETECTION (Quantized Textured Block Matching) ---
  const cmSize = 16;
  const stride = 8;
  const buckets = new Map<string, { x: number; y: number; mean: number }[]>();

  for (let y = 0; y <= h - cmSize; y += stride) {
    for (let x = 0; x <= w - cmSize; x += stride) {
      // Compute 4-quadrant means + variance to ignore flat paper backgrounds
      let q1 = 0, q2 = 0, q3 = 0, q4 = 0, sumSq = 0;
      for (let dy = 0; dy < cmSize; dy++) {
        for (let dx = 0; dx < cmSize; dx++) {
          const v = gray[(y + dy) * w + (x + dx)];
          sumSq += v * v;
          if (dy < 8 && dx < 8) q1 += v;
          else if (dy < 8 && dx >= 8) q2 += v;
          else if (dy >= 8 && dx < 8) q3 += v;
          else q4 += v;
        }
      }
      const totalMean = (q1 + q2 + q3 + q4) / 256;
      const variance = sumSq / 256 - totalMean * totalMean;
      if (variance < 280) continue; // Ignore uniform backgrounds & faint gradients

      const b1 = Math.round(q1 / 64 / 6);
      const b2 = Math.round(q2 / 64 / 6);
      const b3 = Math.round(q3 / 64 / 6);
      const b4 = Math.round(q4 / 64 / 6);
      const vBin = Math.round(Math.sqrt(variance) / 8);
      const key = `${b1}_${b2}_${b3}_${b4}_${vBin}`;
      const list = buckets.get(key) || [];
      if (list.length < 12) {
        list.push({ x, y, mean: totalMean });
        buckets.set(key, list);
      }
    }
  }

  let clonePairs = 0;
  for (const candidates of buckets.values()) {
    if (candidates.length < 2) continue;
    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const a = candidates[i];
        const b = candidates[j];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist >= 48) {
          // Verify pixel-level MAD between the two patches
          let diffSum = 0;
          for (let dy = 0; dy < cmSize; dy += 2) {
            for (let dx = 0; dx < cmSize; dx += 2) {
              diffSum += Math.abs(
                gray[(a.y + dy) * w + (a.x + dx)] - gray[(b.y + dy) * w + (b.x + dx)]
              );
            }
          }
          const madPatch = diffSum / 64;
          if (madPatch < 4.5) {
            clonePairs++;
            if (suspiciousRegions.length < 28 && clonePairs <= 3) {
              suspiciousRegions.push({
                id: `reg-cm-${clonePairs}`,
                page: 1,
                x: Math.round(b.x * scaleX),
                y: Math.round(b.y * scaleY),
                width: Math.round(cmSize * scaleX),
                height: Math.round(cmSize * scaleY),
                normX: b.x / w,
                normY: b.y / h,
                normWidth: cmSize / w,
                normHeight: cmSize / h,
                severity: 'high',
                indicatorType: 'Copy-Move Detection',
                reason: `Near-identical textured patch duplicated ${Math.round(dist * scaleX)}px away`,
                confidence: 78,
              });
            }
          }
        }
      }
    }
  }
  const copyMoveScore = Math.min(85, clonePairs * 14);

  // --- 4. RESAMPLING & EDGE ACUTANCE CONSISTENCY ---
  let edgeBlocks = 0;
  let sharpOutliers = 0;
  const edgeMeans: number[] = [];
  for (let gy = 0; gy < nRows; gy++) {
    for (let gx = 0; gx < nCols; gx++) {
      let edgeSum = 0;
      let cnt = 0;
      for (let dy = 1; dy < nBlock - 1; dy++) {
        for (let dx = 1; dx < nBlock - 1; dx++) {
          const i = (gy * nBlock + dy) * w + (gx * nBlock + dx);
          const gxGrad = Math.abs(gray[i + 1] - gray[i - 1]);
          const gyGrad = Math.abs(gray[i + w] - gray[i - w]);
          edgeSum += gxGrad + gyGrad;
          cnt++;
        }
      }
      const m = edgeSum / cnt;
      if (m > 8) {
        edgeBlocks++;
        edgeMeans.push(m);
      }
    }
  }
  const edgeMed = median(edgeMeans);
  for (const em of edgeMeans) {
    if (edgeMed > 0 && em > edgeMed * 2.8) sharpOutliers++;
  }
  const resampleScore =
    edgeBlocks > 0 ? Math.min(65, Math.round((sharpOutliers / edgeBlocks) * 260)) : 0;

  // --- 5. METADATA SCORE ---
  const metadataScore = metadata.hasEditingSoftwareTrace ? 68 : 0;

  // Deduplicate / merge overlapping suspicious regions cleanly
  const mergedRegions = deduplicateRegions(suspiciousRegions).slice(0, 12);

  // Render annotated overlay onto original scaled work image
  const annotatedRgba = new Uint8Array(work.rgba);
  for (const reg of mergedRegions) {
    const color: [number, number, number] =
      reg.severity === 'high'
        ? [220, 38, 38]
        : reg.severity === 'medium'
          ? [217, 119, 6]
          : [37, 99, 235];
    drawRectOnRgba(
      annotatedRgba,
      w,
      h,
      reg.normX * w,
      reg.normY * h,
      Math.max(18, reg.normWidth * w),
      Math.max(18, reg.normHeight * h),
      color,
      2
    );
  }

  const indicators: ForensicIndicator[] = [
    {
      id: 'ind-ela',
      category: 'Error Level Analysis',
      name: 'JPEG Recompression Residual Variance',
      status: elaScore >= 55 ? 'suspicious' : elaScore >= 28 ? 'elevated' : 'normal',
      score: elaScore,
      weight: 0.28,
      confidence: fileType === 'png' ? 54 : 84,
      summary:
        elaOutliers === 0
          ? 'Compression error residuals remain spatially uniform across blocks.'
          : `${elaOutliers} image blocks show elevated compression residual divergence (peak z=${maxElaZ.toFixed(1)}).`,
      details:
        fileType === 'png'
          ? 'PNG uses lossless compression; ELA measures synthetic recompression edge sensitivity and should be weighed alongside noise analysis.'
          : 'Computed 90%-quality JPEG recompression difference across 16x16 pixel blocks.',
    },
    {
      id: 'ind-noise',
      category: 'Noise Inconsistency',
      name: 'Laplacian High-Frequency Noise Floor',
      status: noiseScore >= 55 ? 'suspicious' : noiseScore >= 28 ? 'elevated' : 'normal',
      score: noiseScore,
      weight: 0.24,
      confidence: 80,
      summary:
        noiseOutliers === 0
          ? 'Sensor/scan noise floor is consistent across the document surface.'
          : `${noiseOutliers} blocks exhibit noise variance deviating from the global median (${noiseMed.toFixed(1)}).`,
      details: 'Discrete 3x3 Laplacian residual variance measured across 24x24 pixel windows.',
    },
    {
      id: 'ind-copymove',
      category: 'Copy-Move Detection',
      name: 'Textured Block Clone Matching',
      status: copyMoveScore >= 45 ? 'suspicious' : copyMoveScore >= 20 ? 'elevated' : 'normal',
      score: copyMoveScore,
      weight: 0.2,
      confidence: 76,
      summary:
        clonePairs === 0
          ? 'No duplicated textured patches detected at >=48px separation.'
          : `Detected ${clonePairs} near-identical non-adjacent textured block pair(s).`,
      details: 'Quantized 16x16 quadrant-luminance and variance descriptor matching.',
    },
    {
      id: 'ind-resample',
      category: 'Resampling & Edges',
      name: 'Sobel Gradient Acutance Consistency',
      status: resampleScore >= 50 ? 'suspicious' : resampleScore >= 25 ? 'elevated' : 'normal',
      score: resampleScore,
      weight: 0.12,
      confidence: 70,
      summary:
        sharpOutliers === 0
          ? 'Edge sharpness transitions align with uniform document capture.'
          : `${sharpOutliers} textured blocks diverge significantly from median edge acutance.`,
      details: 'Evaluates horizontal and vertical Sobel gradient magnitude ratios across text and stamp blocks.',
    },
    {
      id: 'ind-metadata',
      category: 'Metadata Inspection',
      name: 'EXIF & Software Producer Inspection',
      status: metadata.hasEditingSoftwareTrace ? 'suspicious' : 'normal',
      score: metadataScore,
      weight: 0.16,
      confidence: 90,
      summary: metadata.hasEditingSoftwareTrace
        ? `Detected image-editing software signature(s): ${metadata.softwareTraces.join(', ')}.`
        : 'No consumer image-editing software tags detected in file headers.',
      details:
        Object.keys(metadata.exifFields).length > 0
          ? Object.entries(metadata.exifFields)
              .map(([k, v]) => `${k}: ${v}`)
              .join(' | ')
          : 'Header metadata inspected; minimal EXIF/XMP tags present.',
    },
  ];

  return {
    width: decoded.width,
    height: decoded.height,
    indicators,
    regions: mergedRegions,
    metadata,
    originalPngBuffer: encodePng(w, h, work.rgba),
    elaPngBuffer: encodePng(w, h, elaRgba),
    annotatedPngBuffer: encodePng(w, h, annotatedRgba),
  };
}

function deduplicateRegions(regions: SuspiciousRegion[]): SuspiciousRegion[] {
  const kept: SuspiciousRegion[] = [];
  for (const r of regions) {
    const overlaps = kept.some(
      (k) =>
        Math.abs(k.normX - r.normX) < 0.06 &&
        Math.abs(k.normY - r.normY) < 0.06 &&
        k.indicatorType === r.indicatorType
    );
    if (!overlaps) kept.push(r);
  }
  return kept.sort((a, b) => b.confidence - a.confidence);
}
