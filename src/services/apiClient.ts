import { auth } from '../firebase';
import type { FullAnalysisPayload, PipelineStageState, ScanStatus } from '../types/forensics';

async function getBearerHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('Authentication required.');
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export interface UploadInitResponse {
  scanId: string;
  fileName: string;
  fileType: 'pdf' | 'jpg' | 'jpeg' | 'png';
  fileSize: number;
  sha256: string;
  status: ScanStatus;
  progress: number;
}

export function uploadDocumentForAnalysis(
  file: File,
  onUploadProgress: (pct: number) => void
): { promise: Promise<UploadInitResponse>; cancel: () => void } {
  const xhr = new XMLHttpRequest();

  const promise = new Promise<UploadInitResponse>(async (resolve, reject) => {
    try {
      const headers = await getBearerHeader();
      const formData = new FormData();
      formData.append('document', file);

      xhr.open('POST', '/api/v1/scans/analyze', true);
      xhr.setRequestHeader('Authorization', headers.Authorization);

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          onUploadProgress(Math.round((evt.loaded / evt.total) * 100));
        }
      };

      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data as UploadInitResponse);
          } else {
            reject(new Error(data.error || `Upload failed with status ${xhr.status}`));
          }
        } catch {
          reject(new Error('Invalid server response during document upload.'));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during document upload.'));
      xhr.onabort = () => reject(new Error('Document upload cancelled by user.'));

      xhr.send(formData);
    } catch (err) {
      reject(err);
    }
  });

  return {
    promise,
    cancel: () => xhr.abort(),
  };
}

export async function pollScanStatus(scanId: string): Promise<{
  scanId: string;
  status: ScanStatus;
  progress: number;
  currentStage: string;
  stages: PipelineStageState[];
  error?: string;
  result?: FullAnalysisPayload;
}> {
  const headers = await getBearerHeader();
  const res = await fetch(`/api/v1/scans/${encodeURIComponent(scanId)}/status`, {
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to poll scan status.');
  return data;
}

export async function retryScanJob(scanId: string): Promise<void> {
  const headers = await getBearerHeader();
  const res = await fetch(`/api/v1/scans/${encodeURIComponent(scanId)}/retry`, {
    method: 'POST',
    headers,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to retry scan job.');
}

export async function fetchAuthorizedImageBlobUrl(apiPath: string): Promise<string> {
  if (apiPath.startsWith('/api/v1/sample-demo')) {
    return apiPath;
  }
  const headers = await getBearerHeader();
  const res = await fetch(apiPath, { headers });
  if (!res.ok) {
    throw new Error('Unable to load protected document artifact.');
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function downloadForensicPdfReport(
  scanId: string,
  analysis: FullAnalysisPayload
): Promise<void> {
  const headers = await getBearerHeader();
  const res = await fetch(`/api/v1/scans/${encodeURIComponent(scanId)}/report`, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ analysis }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to generate PDF report.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `AUTHENIX_Report_${scanId}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function deleteServerScanArtifacts(scanId: string): Promise<void> {
  const headers = await getBearerHeader();
  await fetch(`/api/v1/scans/${encodeURIComponent(scanId)}/artifacts`, {
    method: 'DELETE',
    headers,
  });
}

export async function sendDocuSenseMessage(payload: {
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  selectedScan?: Partial<FullAnalysisPayload> | null;
  recentScans?: {
    scanId: string;
    fileName: string;
    riskScore: number;
    riskLevel: string;
    createdAt: string;
  }[];
  consentShareOcrText?: boolean;
}): Promise<{ reply: string; citations: string[]; mode: 'general' | 'scan-aware'; modelUsed: string }> {
  const headers = await getBearerHeader();
  const res = await fetch('/api/v1/chat/message', {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'DocuSense AI failed to respond.');
  return data;
}

export async function fetchAdminOverview() {
  const headers = await getBearerHeader();
  const res = await fetch('/api/v1/admin/overview', { headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load admin overview.');
  return data;
}

export async function fetchSampleBenchmark(): Promise<FullAnalysisPayload> {
  const res = await fetch('/api/v1/sample-demo');
  if (!res.ok) throw new Error('Failed to load sample benchmark.');
  return res.json();
}
