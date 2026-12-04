import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import type { FullAnalysisPayload } from '../types/forensics';

export function buildForensicPdfReport(
  analysis: FullAnalysisPayload,
  scanArtifactDir?: string
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Header Banner
    doc.rect(0, 0, doc.page.width, 102).fill('#0F172A');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(18)
      .text('AUTHENIX AI — Forensic Analysis Report', 48, 22);
    doc
      .fillColor('#93C5FD')
      .font('Helvetica')
      .fontSize(10)
      .text('AI-Based Document Forgery and Tampering Detection System', 48, 48);
    doc
      .fillColor('#38BDF8')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Trust Every Document. Detect Every Alteration. · Generated: ${new Date().toUTCString()}`, 48, 66);

    doc.moveDown(3);

    // Summary Metadata Block
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(13).text('1. Document Identification & Assessment');
    doc.moveDown(0.5);

    const rows: [string, string][] = [
      ['Document Name', analysis.fileName],
      ['Scan ID', analysis.scanId],
      ['SHA-256 Digest', analysis.sha256],
      ['File Type / Size', `${analysis.fileType.toUpperCase()} (${(analysis.fileSize / 1024).toFixed(1)} KB, ${analysis.pageCount} page(s))`],
      ['Analysis Timestamp', analysis.completedAt || analysis.createdAt],
      ['Risk Score', `${analysis.riskScore} / 100`],
      ['Risk Classification', `${analysis.riskLevel} (Evidence: ${analysis.evidenceSufficiency})`],
      ['Engine Version', analysis.modelVersion],
    ];

    doc.fontSize(9.5);
    for (const [label, value] of rows) {
      doc.font('Helvetica-Bold').fillColor('#334155').text(`${label}: `, { continued: true });
      doc.font('Helvetica').fillColor('#0F172A').text(value);
    }

    doc.moveDown(1);

    // Forensic Indicators
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0F172A').text('2. Forensic Indicators Breakdown');
    doc.moveDown(0.4);
    for (const ind of analysis.indicators) {
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#1E293B')
        .text(`[${ind.status.toUpperCase()}] ${ind.category} — ${ind.name} (Score: ${ind.score}/100, Confidence: ${ind.confidence}%)`);
      doc.font('Helvetica').fontSize(9).fillColor('#475569').text(ind.summary);
      doc.moveDown(0.3);
    }

    doc.moveDown(0.8);

    // Suspicious Regions
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0F172A').text('3. Highlighted Suspicious Regions');
    doc.moveDown(0.4);
    if (analysis.regions.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor('#475569').text('No localized anomalous bounding boxes exceeded detection thresholds.');
    } else {
      for (const reg of analysis.regions.slice(0, 12)) {
        doc
          .font('Helvetica')
          .fontSize(9)
          .fillColor('#0F172A')
          .text(
            `• Page ${reg.page} [${reg.severity.toUpperCase()}] (${reg.x}, ${reg.y}, ${reg.width}x${reg.height}) — ${reg.indicatorType}: ${reg.reason}`
          );
      }
    }

    // Visual Evidence Images (if present on disk)
    if (scanArtifactDir) {
      const elaPath = path.join(scanArtifactDir, 'ela.png');
      const annPath = path.join(scanArtifactDir, 'annotated.png');
      if (fs.existsSync(elaPath) && fs.existsSync(annPath)) {
        doc.addPage();
        doc.font('Helvetica-Bold').fontSize(13).fillColor('#0F172A').text('4. Visual Forensic Evidence Overlays');
        doc.moveDown(0.5);
        doc.font('Helvetica-Bold').fontSize(10).text('Annotated Suspicious Regions');
        doc.image(annPath, { fit: [240, 260] });
        doc.moveDown(1);
        doc.font('Helvetica-Bold').fontSize(10).text('Error Level Analysis (ELA) / Structure Map');
        doc.image(elaPath, { fit: [240, 260] });
      }
    }

    doc.addPage();
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0F172A').text('5. OCR Text & Extracted Entities');
    doc.moveDown(0.4);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#334155')
      .text(`OCR Confidence: ${analysis.ocrConfidence}% | Note: ${analysis.ocrEngineNote}`);
    doc.moveDown(0.4);
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#0F172A')
      .text(analysis.ocrText ? analysis.ocrText.slice(0, 3500) : 'No machine-readable text extracted.');

    doc.moveDown(1.2);
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0F172A').text('6. Methodology, Limitations & Legal Disclaimer');
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(9).fillColor('#334155').text(analysis.limitations);
    doc.moveDown(0.4);
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#991B1B').text(analysis.disclaimer);

    doc.end();
  });
}
