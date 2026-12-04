export interface KnowledgeChunk {
  id: string;
  topic: string;
  keywords: string[];
  content: string;
}

export const KNOWLEDGE_BASE: KnowledgeChunk[] = [
  {
    id: 'kb-project-overview',
    topic: 'AUTHENIX AI — AI-Based Document Forgery and Tampering Detection System',
    keywords: ['authenix', 'authenix ai', 'project', 'title', 'overview', 'purpose', 'about', 'platform', 'features'],
    content:
      'AUTHENIX AI ("Trust Every Document. Detect Every Alteration.") is the product platform for the academic project "AI-Based Document Forgery and Tampering Detection System". It accepts PDF, JPG, JPEG, and PNG documents (educational certificates, marks cards, invoices, receipts, IDs, and official letters), computes SHA-256 digests, extracts text via OCR/PDF stream parsing, runs computer-vision and structural forensics, highlights suspicious bounding-box regions, assigns a transparent tampering-risk score (0-100), and generates downloadable PDF forensic reports.',
  },
  {
    id: 'kb-ela',
    topic: 'Error Level Analysis (ELA)',
    keywords: ['ela', 'error level', 'compression', 'jpeg', 'recompression', 'residual', 'heatmap'],
    content:
      'Error Level Analysis (ELA) re-saves an image at a known JPEG quality level (90%) and measures the per-pixel difference against the original image. Authentic uniformly compressed regions exhibit consistent error levels, whereas spliced or edited patches saved at a different compression history often produce localized residual spikes. Note: ELA is a preliminary indicator, not legal proof, and is less informative on lossless PNG files or heavily re-compressed social-media images.',
  },
  {
    id: 'kb-noise-copymove',
    topic: 'Noise Inconsistency & Copy-Move Detection',
    keywords: ['noise', 'laplacian', 'copy-move', 'clone', 'duplicate', 'stamp', 'signature', 'resampling'],
    content:
      'Laplacian Noise Inconsistency measures high-frequency pixel variance across 24x24 windows to spot regions that were blurred, smoothed, or pasted from a different camera or scanner. Copy-Move Detection extracts quantized 16x16 textured block fingerprints and checks for near-identical patches located at least 48px apart, helping detect cloned signatures, seals, or duplicated digits.',
  },
  {
    id: 'kb-pdf-forensics',
    topic: 'PDF Structural, Incremental Update & Font Analysis',
    keywords: ['pdf', 'eof', 'incremental', 'font', 'metadata', 'producer', 'moddate', 'layout'],
    content:
      'For PDF documents, AUTHENIX AI counts %%EOF trailer markers to detect incremental updates (post-issuance edits appended to an existing PDF), audits Creator/Producer/CreationDate/ModDate metadata for editing tools (such as Photoshop, Canva, GIMP, or online PDF editors), and inspects text-stream bounding boxes to spot mixed font families or sudden font-height jumps along the same baseline.',
  },
  {
    id: 'kb-ocr',
    topic: 'OCR Text Extraction & Entity Parsing',
    keywords: ['ocr', 'optical character', 'text', 'tesseract', 'entities', 'names', 'dates', 'marks', 'confidence'],
    content:
      'OCR (Optical Character Recognition) extracts machine-readable text from scanned document images using Tesseract.js, while native digital PDFs are parsed via PDF text streams. The entity extractor identifies candidate names, dates, registration/certificate IDs, marks/percentages, and issuing institutions, and records mean OCR confidence.',
  },
  {
    id: 'kb-risk-scoring',
    topic: 'Tampering Risk Score & Experimental Thresholds',
    keywords: ['risk', 'score', 'low', 'medium', 'high', 'inconclusive', 'threshold', 'why', 'high risk'],
    content:
      'The transparent Risk Scoring Engine combines weighted active forensic indicators with peak anomaly severity to produce a 0-100 score. Experimental thresholds classify 0-29 as Low Risk, 30-59 as Medium Risk, and 60-100 as High Risk. If insufficient visual or structural evidence is available, the system outputs Inconclusive rather than inventing a score. Automated risk scores are preliminary indicators only and never constitute legal certification.',
  },
  {
    id: 'kb-verification-steps',
    topic: 'Document Verification Next Steps & Certificate Verification',
    keywords: ['verify', 'certificate', 'what should i do', 'next steps', 'high risk', 'official', 'university'],
    content:
      'If a document receives a Medium or High Risk score: (1) Review the highlighted suspicious regions and compare the Original vs ELA Heatmap and Annotated views; (2) Check whether benign re-saving (e.g., WhatsApp compression or PDF scanner apps) explains metadata or compression anomalies; (3) Verify the certificate directly with the issuing university, registrar portal, QR/verification code, or original sealed transcript; (4) Never treat automated forensic output as standalone legal proof of forgery.',
  },
  {
    id: 'kb-reports-scans',
    topic: 'Downloading Reports & Managing Scan History',
    keywords: ['report', 'download', 'pdf report', 'history', 'recent scans', 'sha256', 'delete'],
    content:
      'Users can view all past scans on the Scan History page, open any scan to inspect Original vs Annotated/ELA previews, and download a formal PDF Forensic Analysis Report from the Results or Reports pages. Each report includes the document name, Scan ID, SHA-256 hash, risk score, forensic findings, suspicious region coordinates, OCR summary, engine version, and legal disclaimer.',
  },
  {
    id: 'kb-dl-honesty',
    topic: 'Deep Learning PyTorch Interface Status',
    keywords: ['pytorch', 'deep learning', 'model', 'doctamper', 'casia', 'imd2020', 'trained', 'ai'],
    content:
      'AUTHENIX AI includes a dedicated PyTorch training and evaluation pipeline (supporting DocTamper, CASIA, IMD2020, and synthetic datasets) in ml-training/. Unless a trained checkpoint is explicitly mounted in production, the live engine transparently reports the Deep Learning Classifier status as Unavailable rather than fabricating predictions, and relies on real mathematical computer-vision and structural forensics.',
  },
];
