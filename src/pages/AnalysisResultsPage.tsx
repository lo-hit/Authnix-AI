import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  FileText,
  Layers,
  Loader2,
  ScanSearch,
  ShieldAlert,
} from 'lucide-react';
import { AuthorizedImage } from '../components/AuthorizedImage';
import { RiskIndicatorText } from '../components/RiskIndicatorText';
import { useAuth } from '../contexts/AuthContext';
import { downloadForensicPdfReport } from '../services/apiClient';
import {
  getAnalysisResultForScan,
  hydrateFullAnalysisFromFirestore,
  logAuditEvent,
} from '../services/firestoreService';
import type { FullAnalysisPayload, ScanRecord, SuspiciousRegion } from '../types/forensics';

interface AnalysisResultsPageProps {
  scanId: string;
  scans: ScanRecord[];
  inMemoryPayload: FullAnalysisPayload | null;
  onBack: () => void;
  onAskDocuSense: (payload: FullAnalysisPayload) => void;
}

export function AnalysisResultsPage({
  scanId,
  scans,
  inMemoryPayload,
  onBack,
  onAskDocuSense,
}: AnalysisResultsPageProps) {
  const { user } = useAuth();
  const [analysis, setAnalysis] = useState<FullAnalysisPayload | null>(
    inMemoryPayload?.scanId === scanId ? inMemoryPayload : null
  );
  const [loading, setLoading] = useState(!analysis);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'regions' | 'ocr'>('overview');
  const [viewerMode, setViewerMode] = useState<'annotated' | 'ela' | 'original' | 'split'>(
    'annotated'
  );
  const [selectedRegion, setSelectedRegion] = useState<SuspiciousRegion | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  useEffect(() => {
    if (inMemoryPayload?.scanId === scanId) {
      setAnalysis(inMemoryPayload);
      setLoading(false);
      return;
    }

    if (!user) return;
    const scanRec = scans.find((s) => s.scanId === scanId);
    if (!scanRec) {
      setLoading(false);
      setError('Scan record not found or you do not have permission to view it.');
      return;
    }

    setLoading(true);
    getAnalysisResultForScan(user.uid, scanId)
      .then((res) => {
        if (!res) {
          setError('Detailed analysis results are not yet available for this scan.');
        } else {
          setAnalysis(hydrateFullAnalysisFromFirestore(scanRec, res));
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load analysis results.');
      })
      .finally(() => setLoading(false));
  }, [scanId, user, scans, inMemoryPayload]);

  const handleDownloadPdf = async () => {
    if (!analysis || !user) return;
    setDownloadingPdf(true);
    try {
      await downloadForensicPdfReport(analysis.scanId, analysis);
      logAuditEvent(user.uid, 'REPORT_DOWNLOADED', analysis.scanId, analysis.fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-slate-600">
        <Loader2 className="w-6 h-6 animate-spin text-blue-700 mb-3" />
        <p className="text-sm font-medium">Loading AUTHENIX AI forensic results...</p>
      </div>
    );
  }

  if (error || !analysis) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
        <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
        <h2 className="font-display text-lg font-bold text-slate-900">
          Unable to Load Analysis Results
        </h2>
        <p className="text-xs text-slate-600">{error || 'Missing analysis record.'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg"
        >
          Back to Scan History
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <p className="text-xs font-semibold text-blue-700 mb-0.5">
            AUTHENIX AI · Forensic Inspection Report
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 break-words">
            {analysis.fileName}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1">
            <span className="font-mono">ID: {analysis.scanId}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">SHA-256: {analysis.sha256.slice(0, 16)}...</span>
            <span aria-hidden="true">·</span>
            <span>{analysis.pageCount} page(s)</span>
            <span aria-hidden="true">·</span>
            <span>{new Date(analysis.completedAt || analysis.createdAt).toLocaleString()}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onAskDocuSense(analysis)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-600 rounded-lg transition-colors whitespace-nowrap"
          >
            <Bot className="w-4 h-4" />
            <span>Ask DocuSense AI</span>
          </button>
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
          >
            {downloadingPdf ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Download PDF Report</span>
          </button>
        </div>
      </div>

      {/* Preliminary Evidence Disclaimer */}
      <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <strong>Preliminary Assessment Notice:</strong> {analysis.disclaimer}
        </div>
      </div>

      {/* Top Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-slate-500">Tampering Risk Score</div>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="font-mono tabular-nums text-3xl font-bold text-slate-900">
              {analysis.riskScore}
            </span>
            <span className="text-xs text-slate-500 font-mono">/ 100</span>
          </div>
          <div className="mt-2">
            <RiskIndicatorText level={analysis.riskLevel} />
          </div>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-slate-500">Suspicious Regions</div>
          <div className="font-mono tabular-nums text-3xl font-bold text-slate-900 mt-2">
            {analysis.regions.length}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            Evidence sufficiency: <strong className="text-slate-700">{analysis.evidenceSufficiency}</strong>
          </div>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-slate-500">OCR Extraction Confidence</div>
          <div className="font-mono tabular-nums text-3xl font-bold text-slate-900 mt-2">
            {analysis.ocrConfidence}%
          </div>
          <div className="text-xs text-slate-500 mt-2 truncate" title={analysis.ocrEngineNote}>
            {analysis.ocrText ? `${analysis.ocrText.split(/\s+/).length} words extracted` : 'No readable text'}
          </div>
        </div>

        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-slate-500">Deep Learning Interface</div>
          <div className="text-sm font-bold text-slate-900 mt-2 flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-slate-500 shrink-0" />
            <span>{analysis.deepLearning.checkpointLoaded ? 'Checkpoint Active' : 'Not Loaded'}</span>
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {analysis.deepLearning.classificationLabel}
          </div>
        </div>
      </div>

      {/* View Switcher Tabs: Overview / Suspicious Region Viewer / OCR Extraction */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'overview'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Forensic Overview</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('regions')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'regions'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ScanSearch className="w-3.5 h-3.5" />
          <span>Suspicious Region Viewer ({analysis.regions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ocr')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            activeTab === 'ocr'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>OCR Extraction & Entities</span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            {/* Side-by-side Preview Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Original vs. Annotated Comparison
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('regions')}
                  className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Open Region Viewer</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">Original Document</div>
                  <div className="bg-slate-950 rounded-lg p-2 flex justify-center">
                    <AuthorizedImage
                      src={analysis.artifacts.originalUrl}
                      alt="Original uploaded document"
                      className="max-h-64 w-auto object-contain rounded"
                    />
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-500 mb-2">
                    Annotated Forensic Overlay
                  </div>
                  <div className="bg-slate-950 rounded-lg p-2 flex justify-center">
                    <AuthorizedImage
                      src={analysis.artifacts.annotatedUrl}
                      alt="Annotated document highlighting suspicious regions"
                      className="max-h-64 w-auto object-contain rounded"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Page-by-Page Breakdown */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-slate-900 mb-4">
                Page-by-Page Breakdown
              </h2>
              <div className="space-y-3">
                {analysis.pageResults.map((pg) => (
                  <div
                    key={pg.pageNumber}
                    className="p-4 rounded-lg border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">
                        Page {pg.pageNumber} · {pg.width} × {pg.height}
                      </div>
                      <div className="text-slate-600 mt-0.5">
                        {pg.wordCount} words · {pg.anomaliesCount} anomalies flagged
                        {pg.fontsDetected.length > 0 && ` · ${pg.fontsDetected.length} font stream(s)`}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                      Page Score: {pg.pageRiskScore}/100
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Forensic Indicators */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Forensic Indicators
              </h2>
              <div className="space-y-3">
                {analysis.indicators.map((ind) => (
                  <div
                    key={ind.id}
                    className="p-3.5 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-900">
                      <span>{ind.category}</span>
                      <span className="font-mono tabular-nums">
                        {ind.status === 'unavailable' ? 'N/A' : `${ind.score}/100`}
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                      {ind.name} · Confidence {ind.confidence}%
                    </div>
                    <p className="text-xs text-slate-700 mt-1.5 leading-relaxed">{ind.summary}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Metadata & Limitations */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs">
              <h2 className="font-display text-base font-bold text-slate-900">
                Metadata & Model Transparency
              </h2>
              <div className="space-y-1.5 text-slate-600">
                <div>
                  <strong className="text-slate-800">Engine Version:</strong>{' '}
                  <span className="font-mono">{analysis.modelVersion}</span>
                </div>
                <div>
                  <strong className="text-slate-800">Full SHA-256:</strong>{' '}
                  <span className="font-mono break-all">{analysis.sha256}</span>
                </div>
                {analysis.metadata.softwareTraces.length > 0 && (
                  <div className="text-red-700">
                    <strong>Software Signatures:</strong>{' '}
                    {analysis.metadata.softwareTraces.join(', ')}
                  </div>
                )}
              </div>
              <div className="pt-3 border-t border-slate-200 text-slate-600 leading-relaxed">
                <strong className="text-slate-800">Limitations:</strong> {analysis.limitations}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SUSPICIOUS REGION VIEWER */}
      {activeTab === 'regions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Interactive Forensic Layer Inspector
              </h2>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['annotated', 'ela', 'original', 'split'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setViewerMode(m)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      viewerMode === m
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m === 'annotated'
                      ? 'Annotated Boxes'
                      : m === 'ela'
                        ? 'ELA Heatmap'
                        : m === 'original'
                          ? 'Original'
                          : 'Side-by-Side'}
                  </button>
                ))}
              </div>
            </div>

            {viewerMode === 'split' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-950 rounded-lg p-3 flex justify-center">
                  <AuthorizedImage
                    src={analysis.artifacts.originalUrl}
                    alt="Original document"
                    className="max-h-[460px] w-auto object-contain rounded"
                  />
                </div>
                <div className="bg-slate-950 rounded-lg p-3 flex justify-center">
                  <AuthorizedImage
                    src={analysis.artifacts.elaUrl}
                    alt="ELA heatmap"
                    className="max-h-[460px] w-auto object-contain rounded"
                  />
                </div>
              </div>
            ) : (
              <div className="relative bg-slate-950 rounded-lg p-4 flex justify-center">
                <div className="relative inline-block">
                  <AuthorizedImage
                    src={
                      viewerMode === 'ela'
                        ? analysis.artifacts.elaUrl
                        : viewerMode === 'annotated'
                          ? analysis.artifacts.annotatedUrl
                          : analysis.artifacts.originalUrl
                    }
                    alt={`${viewerMode} forensic layer`}
                    className="max-h-[500px] w-auto object-contain rounded"
                  />
                  {selectedRegion && (
                    <div
                      aria-label="Selected suspicious region highlight"
                      className="absolute border-2 border-cyan-400 bg-cyan-400/15 pointer-events-none"
                      style={{
                        left: `${selectedRegion.normX * 100}%`,
                        top: `${selectedRegion.normY * 100}%`,
                        width: `${Math.max(4, selectedRegion.normWidth * 100)}%`,
                        height: `${Math.max(4, selectedRegion.normHeight * 100)}%`,
                      }}
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Flagged Region Coordinates
            </h2>
            {analysis.regions.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                No localized anomalous bounding boxes exceeded detection thresholds.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                {analysis.regions.map((reg) => {
                  const active = selectedRegion?.id === reg.id;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => setSelectedRegion(active ? null : reg)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors text-xs ${
                        active
                          ? 'border-blue-600 bg-blue-50'
                          : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span>{reg.indicatorType}</span>
                        <span className="font-mono uppercase text-[11px] text-slate-600">
                          {reg.severity} · {reg.confidence}%
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-[11px] text-slate-500 mt-1">
                        Page {reg.page} · x={reg.x}, y={reg.y}, {reg.width}×{reg.height}
                      </div>
                      <p className="text-slate-700 mt-1 leading-snug">{reg.reason}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: OCR EXTRACTION PAGE */}
      {activeTab === 'ocr' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Extracted Document Text
              </h2>
              <span className="font-mono tabular-nums text-xs text-slate-600">
                Confidence: {analysis.ocrConfidence}%
              </span>
            </div>
            <p className="text-xs text-slate-500">{analysis.ocrEngineNote}</p>
            <pre className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap break-words max-h-[420px] overflow-y-auto">
              {analysis.ocrText || 'No machine-readable text was extracted from this document.'}
            </pre>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Parsed Structured Entities
            </h2>
            {(
              [
                ['Candidate / Signatory Names', analysis.entities.names],
                ['Dates Detected', analysis.entities.dates],
                ['Registration / Reference IDs', analysis.entities.registrationIds],
                ['Marks / Scores / Values', analysis.entities.numericValues],
                ['Institutions / Organizations', analysis.entities.organizations],
              ] as [string, string[]][]
            ).map(([label, items]) => (
              <div key={label} className="pb-3 border-b border-slate-200 last:border-b-0">
                <div className="text-xs font-semibold text-slate-700 mb-1.5">{label}</div>
                {items.length === 0 ? (
                  <p className="text-xs text-slate-400">None detected</p>
                ) : (
                  <ul className="space-y-1">
                    {items.map((val) => (
                      <li key={val} className="text-xs font-mono text-slate-900">
                        {val}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
