import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { MAX_FILE_SIZE_BYTES } from '../forensics/validation';
import {
  pollScanStatus,
  retryScanJob,
  uploadDocumentForAnalysis,
} from '../services/apiClient';
import {
  completeScanAndSaveResult,
  createScanRecord,
  logAuditEvent,
  markScanFailed,
} from '../services/firestoreService';
import type { FullAnalysisPayload, PipelineStageState } from '../types/forensics';

interface UploadPageProps {
  onCompleteScan: (payload: FullAnalysisPayload) => void;
}

const ACCEPTED_EXTENSIONS = ['pdf', 'jpg', 'jpeg', 'png'];

export function UploadPage({ onCompleteScan }: UploadPageProps) {
  const { user, isVerified } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [phase, setPhase] = useState<'select' | 'uploading' | 'processing' | 'failed'>('select');
  const [uploadPct, setUploadPct] = useState(0);
  const [scanId, setScanId] = useState<string | null>(null);
  const [sha256, setSha256] = useState<string | null>(null);
  const [pipelineProgress, setPipelineProgress] = useState(0);
  const [currentStage, setCurrentStage] = useState('Queued');
  const [stages, setStages] = useState<PipelineStageState[]>([]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectFile = (file: File | undefined) => {
    setError(null);
    if (!file) return;

    const ext = file.name.toLowerCase().split('.').pop() || '';
    if (!ACCEPTED_EXTENSIONS.includes(ext)) {
      setError('Unsupported file extension. Please upload a PDF, JPG, JPEG, or PNG document.');
      return;
    }
    if (file.size === 0) {
      setError('The selected file is empty.');
      return;
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setError('File exceeds the 10 MB maximum upload limit.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (ext !== 'pdf') {
      setPreviewUrl(URL.createObjectURL(file));
    } else {
      setPreviewUrl(null);
    }
    setSelectedFile(file);
    setPhase('select');
  };

  const handleStartAnalysis = async () => {
    if (!selectedFile || !user) return;
    setError(null);
    setPhase('uploading');
    setUploadPct(0);

    const { promise, cancel } = uploadDocumentForAnalysis(selectedFile, (pct) => {
      setUploadPct(pct);
    });
    cancelRef.current = cancel;

    try {
      const init = await promise;
      cancelRef.current = null;
      setScanId(init.scanId);
      setSha256(init.sha256);

      if (isVerified) {
        await createScanRecord({
          scanId: init.scanId,
          userId: user.uid,
          fileName: init.fileName,
          fileType: init.fileType,
          fileSize: init.fileSize,
          sha256: init.sha256,
        });
        logAuditEvent(user.uid, 'SCAN_UPLOADED', init.scanId, init.fileName);
      }

      setPhase('processing');
      setPipelineProgress(10);
      pollJob(init.scanId);
    } catch (err) {
      cancelRef.current = null;
      setError(err instanceof Error ? err.message : 'Upload failed.');
      setPhase('select');
    }
  };

  const pollJob = (targetScanId: string) => {
    const interval = setInterval(async () => {
      try {
        const statusRes = await pollScanStatus(targetScanId);
        setPipelineProgress(statusRes.progress);
        setCurrentStage(statusRes.currentStage);
        setStages(statusRes.stages || []);

        if (statusRes.status === 'completed' && statusRes.result) {
          clearInterval(interval);
          if (user && isVerified) {
            await completeScanAndSaveResult(user.uid, statusRes.result);
            logAuditEvent(
              user.uid,
              'SCAN_COMPLETED',
              targetScanId,
              `${statusRes.result.riskLevel} (${statusRes.result.riskScore}/100)`
            );
          }
          onCompleteScan(statusRes.result);
        } else if (statusRes.status === 'failed') {
          clearInterval(interval);
          const msg = statusRes.error || 'Forensic pipeline failed.';
          setError(msg);
          setPhase('failed');
          if (user && isVerified) {
            await markScanFailed(targetScanId, msg);
          }
        }
      } catch (err) {
        clearInterval(interval);
        setError(err instanceof Error ? err.message : 'Lost connection while polling scan job.');
        setPhase('failed');
      }
    }, 800);
  };

  const handleCancelUpload = () => {
    if (cancelRef.current) {
      cancelRef.current();
      cancelRef.current = null;
    }
    setPhase('select');
    setUploadPct(0);
  };

  const handleRetry = async () => {
    if (!scanId) return;
    setError(null);
    try {
      await retryScanJob(scanId);
      setPhase('processing');
      pollJob(scanId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to retry scan.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <p className="text-xs font-semibold text-blue-700">
          AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
          Document Upload & Forensic Analysis
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Upload an academic certificate, marks card, invoice, receipt, or official PDF (max 10 MB)
          for SHA-256 verification, OCR extraction, and tampering-risk assessment.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {phase === 'select' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {/* Drag and Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleSelectFile(e.dataTransfer.files?.[0]);
            }}
            className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
              dragActive
                ? 'border-blue-600 bg-blue-50/50'
                : 'border-slate-300 bg-slate-50 hover:border-slate-400'
            }`}
          >
            <FileUp className="w-8 h-8 text-blue-700 mx-auto mb-3" />
            <h2 className="font-display text-base font-bold text-slate-900">
              Drag and drop your document here
            </h2>
            <p className="text-xs text-slate-600 mt-1 mb-4">
              Supported formats: PDF, JPG, JPEG, PNG · Maximum size 10 MB
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(e) => handleSelectFile(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-4 py-2 text-xs font-semibold text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Browse Files
            </button>
          </div>

          {/* Selected File Preview */}
          {selectedFile && (
            <div className="border border-slate-200 rounded-xl p-5 bg-slate-50 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-blue-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {selectedFile.name}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      {(selectedFile.size / 1024).toFixed(1)} KB ·{' '}
                      {selectedFile.type || 'document'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    setPreviewUrl(null);
                  }}
                  aria-label="Remove selected file"
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {previewUrl && (
                <div className="bg-slate-950 rounded-lg p-3 flex justify-center">
                  <img
                    src={previewUrl}
                    alt="Selected document preview"
                    className="max-h-72 w-auto object-contain rounded"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleStartAnalysis}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-blue-700 rounded-lg transition-colors"
                >
                  Start Forensic Analysis
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {phase === 'uploading' && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <div className="flex items-center justify-between text-sm font-bold text-slate-900">
            <span>Uploading document securely...</span>
            <span className="font-mono tabular-nums">{uploadPct}%</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all"
              style={{ width: `${uploadPct}%` }}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCancelUpload}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-100"
            >
              Cancel Upload
            </button>
          </div>
        </div>
      )}

      {(phase === 'processing' || phase === 'failed') && (
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {phase === 'failed'
                  ? 'Analysis Interrupted'
                  : 'AUTHENIX AI Forensic Pipeline Running'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono">
                Scan ID: {scanId} · SHA-256: {sha256?.slice(0, 24)}...
              </p>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-blue-700">
              {pipelineProgress}%
            </span>
          </div>

          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${phase === 'failed' ? 'bg-red-600' : 'bg-blue-600'}`}
              style={{ width: `${pipelineProgress}%` }}
            />
          </div>

          <div className="text-xs font-medium text-slate-700">Current Stage: {currentStage}</div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {stages.map((st) => (
              <div
                key={st.stage}
                className="p-3 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {st.status === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : st.status === 'running' ? (
                    <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                  ) : st.status === 'failed' ? (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border border-slate-300 shrink-0" />
                  )}
                  <span className="font-medium text-slate-800 truncate">
                    0{st.stage}. {st.name}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-500 uppercase shrink-0">
                  {st.status}
                </span>
              </div>
            ))}
          </div>

          {phase === 'failed' && (
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPhase('select')}
                className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-100"
              >
                Upload Another File
              </button>
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-700"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry Analysis</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
