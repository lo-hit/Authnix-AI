import { useMemo, useState } from 'react';
import { Download, Eye, Loader2, Search, Trash2 } from 'lucide-react';
import { RiskIndicatorText } from '../components/RiskIndicatorText';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteServerScanArtifacts,
  downloadForensicPdfReport,
} from '../services/apiClient';
import {
  deleteScanAndResult,
  formatTimestamp,
  getAnalysisResultForScan,
  hydrateFullAnalysisFromFirestore,
  logAuditEvent,
} from '../services/firestoreService';
import type { RiskLevel, ScanRecord } from '../types/forensics';

export function ScanHistoryPage({
  scans,
  onNavigate,
}: {
  scans: ScanRecord[];
  onNavigate: (route: string) => void;
}) {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [filterRisk, setFilterRisk] = useState<'all' | RiskLevel>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return scans.filter((s) => {
      const matchesSearch =
        !search.trim() ||
        s.fileName.toLowerCase().includes(search.toLowerCase()) ||
        s.sha256.toLowerCase().includes(search.toLowerCase());
      const matchesRisk = filterRisk === 'all' || s.riskLevel === filterRisk;
      return matchesSearch && matchesRisk;
    });
  }, [scans, search, filterRisk]);

  const handleDelete = async (scan: ScanRecord) => {
    if (!user) return;
    setDeletingId(scan.scanId);
    setError(null);
    try {
      await deleteServerScanArtifacts(scan.scanId);
      await deleteScanAndResult(scan.scanId);
      logAuditEvent(user.uid, 'SCAN_DELETED', scan.scanId, scan.fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete scan.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700">
            AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">Scan History</h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search scan history"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search filename or SHA-256..."
              className="pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {(['all', 'Low Risk', 'Medium Risk', 'High Risk'] as const).map((level) => (
              <button
                key={level}
                type="button"
                onClick={() => setFilterRisk(level)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  filterRisk === level
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {level === 'all' ? 'All' : level}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No matching scans found. Upload a document to start forensic verification.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 font-semibold">Document</th>
                  <th className="px-4 py-3 font-semibold">SHA-256 Digest</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Assessment</th>
                  <th className="px-6 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((scan) => (
                  <tr key={scan.scanId} className="hover:bg-slate-50">
                    <td className="px-6 py-3.5 font-semibold text-slate-900 max-w-[240px] truncate">
                      {scan.fileName}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-500">
                      {scan.sha256.slice(0, 14)}...
                    </td>
                    <td className="px-4 py-3.5 font-mono tabular-nums text-slate-600">
                      {new Date(formatTimestamp(scan.createdAt)).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3.5">
                      <RiskIndicatorText
                        level={scan.riskLevel}
                        score={scan.riskScore}
                        showScore
                      />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/results/${scan.scanId}`)}
                          aria-label={`Inspect ${scan.fileName}`}
                          className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === scan.scanId}
                          onClick={() => handleDelete(scan)}
                          aria-label={`Delete scan ${scan.fileName}`}
                          className="inline-flex items-center gap-1 font-semibold text-red-700 hover:underline disabled:opacity-50"
                        >
                          {deletingId === scan.scanId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function ReportsPage({
  scans,
  onNavigate,
}: {
  scans: ScanRecord[];
  onNavigate: (route: string) => void;
}) {
  const { user } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const completed = scans.filter((s) => s.status === 'completed');

  const handleDownload = async (scan: ScanRecord) => {
    if (!user) return;
    setBusyId(scan.scanId);
    setError(null);
    try {
      const res = await getAnalysisResultForScan(user.uid, scan.scanId);
      if (!res) throw new Error('Detailed analysis record missing for this scan.');
      const payload = hydrateFullAnalysisFromFirestore(scan, res);
      await downloadForensicPdfReport(scan.scanId, payload);
      logAuditEvent(user.uid, 'REPORT_DOWNLOADED', scan.scanId, scan.fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate PDF report.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-blue-700">
          AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
          Forensic PDF Reports
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Download structured forensic reports containing SHA-256 hashes, risk scores, OCR
          summaries, visual evidence overlays, and academic disclaimers.
        </p>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {completed.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">
            No completed reports available yet. Complete a document scan first.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 font-semibold">Document Name</th>
                  <th className="px-4 py-3 font-semibold">Scan ID</th>
                  <th className="px-4 py-3 font-semibold">Risk Assessment</th>
                  <th className="px-6 py-3 font-semibold text-right">PDF Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {completed.map((scan) => (
                  <tr key={scan.scanId} className="hover:bg-slate-50">
                    <td className="px-6 py-3.5 font-semibold text-slate-900">{scan.fileName}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-500">{scan.scanId}</td>
                    <td className="px-4 py-3.5">
                      <RiskIndicatorText
                        level={scan.riskLevel}
                        score={scan.riskScore}
                        showScore
                      />
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <div className="inline-flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/results/${scan.scanId}`)}
                          className="font-semibold text-slate-700 hover:text-slate-900"
                        >
                          Inspect
                        </button>
                        <button
                          type="button"
                          disabled={busyId === scan.scanId}
                          onClick={() => handleDownload(scan)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60"
                        >
                          {busyId === scan.scanId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>Download PDF</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
