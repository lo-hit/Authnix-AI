import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AnalysisResultRecord,
  AuditLogRecord,
  ChatMessage,
  Conversation,
  FullAnalysisPayload,
  ScanRecord,
} from '../types/forensics';

function randomId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function createScanRecord(params: {
  scanId: string;
  userId: string;
  fileName: string;
  fileType: 'pdf' | 'jpg' | 'jpeg' | 'png';
  fileSize: number;
  sha256: string;
}): Promise<void> {
  const path = `scans/${params.scanId}`;
  try {
    await setDoc(doc(db, 'scans', params.scanId), {
      scanId: params.scanId,
      userId: params.userId,
      fileName: params.fileName.slice(0, 255),
      fileType: params.fileType,
      fileSize: params.fileSize,
      sha256: params.sha256,
      status: 'queued',
      progress: 5,
      riskScore: 0,
      riskLevel: 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function completeScanAndSaveResult(
  userId: string,
  payload: FullAnalysisPayload
): Promise<void> {
  const scanPath = `scans/${payload.scanId}`;
  try {
    await updateDoc(doc(db, 'scans', payload.scanId), {
      status: 'completed',
      progress: 100,
      riskScore: Math.max(0, Math.min(100, Math.round(payload.riskScore))),
      riskLevel: payload.riskLevel,
      pageCount: Math.max(1, Math.min(50, payload.pageCount)),
      originalPreviewUrl: (payload.artifacts.originalUrl || '').slice(0, 512),
      elaPreviewUrl: (payload.artifacts.elaUrl || '').slice(0, 512),
      annotatedPreviewUrl: (payload.artifacts.annotatedUrl || '').slice(0, 512),
      updatedAt: serverTimestamp(),
      completedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, scanPath);
  }

  const resultPath = `analysisResults/${payload.resultId}`;
  try {
    await setDoc(doc(db, 'analysisResults', payload.resultId), {
      resultId: payload.resultId,
      userId,
      scanId: payload.scanId,
      ocrText: (payload.ocrText || '').slice(0, 95000),
      ocrConfidence: Math.max(0, Math.min(100, Number(payload.ocrConfidence || 0))),
      extractedEntitiesSummary: JSON.stringify(payload.entities).slice(0, 7900),
      indicatorsSummary: JSON.stringify(payload.indicators).slice(0, 15900),
      regionsSummary: JSON.stringify(payload.regions).slice(0, 15900),
      pageResultsSummary: JSON.stringify(payload.pageResults).slice(0, 15900),
      metadataSummary: JSON.stringify({
        metadata: payload.metadata,
        deepLearning: payload.deepLearning,
        ocrEngineNote: payload.ocrEngineNote,
        evidenceSufficiency: payload.evidenceSufficiency,
      }).slice(0, 7900),
      modelVersion: payload.modelVersion.slice(0, 120),
      reportPath: `/api/v1/scans/${payload.scanId}/report`.slice(0, 512),
      limitations: payload.limitations.slice(0, 1990),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, resultPath);
  }
}

export async function markScanFailed(scanId: string, errorMessage: string): Promise<void> {
  const path = `scans/${scanId}`;
  try {
    await updateDoc(doc(db, 'scans', scanId), {
      status: 'failed',
      progress: 0,
      riskLevel: 'Inconclusive',
      errorMessage: errorMessage.slice(0, 490),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteScanAndResult(scanId: string): Promise<void> {
  try {
    const resQuery = query(
      collection(db, 'analysisResults'),
      where('scanId', '==', scanId),
      limit(5)
    );
    const snap = await getDocs(resQuery);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
    await deleteDoc(doc(db, 'scans', scanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `scans/${scanId}`);
  }
}

export function subscribeUserScans(
  userId: string,
  onData: (scans: ScanRecord[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'scans'),
    where('userId', '==', userId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ScanRecord);
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'scans');
    }
  );
}

export function subscribeAllScansAdmin(onData: (scans: ScanRecord[]) => void): Unsubscribe {
  const q = query(collection(db, 'scans'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ScanRecord);
      items.sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'scans');
    }
  );
}

export function subscribeAllUsersAdmin(
  onData: (users: { uid: string; name: string; email: string; role: string; organization?: string; createdAt?: unknown }[]) => void
): Unsubscribe {
  const q = query(collection(db, 'users'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as { uid: string; name: string; email: string; role: string; organization?: string; createdAt?: unknown }));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }
  );
}

export function subscribeAuditLogs(
  userId: string,
  isAdmin: boolean,
  onData: (logs: AuditLogRecord[]) => void
): Unsubscribe {
  const q = isAdmin
    ? query(collection(db, 'auditLogs'), limit(150))
    : query(collection(db, 'auditLogs'), where('userId', '==', userId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as AuditLogRecord);
      items.sort((a, b) => toMillis(b.timestamp) - toMillis(a.timestamp));
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'auditLogs');
    }
  );
}

export async function getAnalysisResultForScan(
  userId: string,
  scanId: string
): Promise<AnalysisResultRecord | null> {
  try {
    const q = query(
      collection(db, 'analysisResults'),
      where('userId', '==', userId),
      where('scanId', '==', scanId),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data() as AnalysisResultRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'analysisResults');
  }
}

export function hydrateFullAnalysisFromFirestore(
  scan: ScanRecord,
  res: AnalysisResultRecord
): FullAnalysisPayload {
  const safeParse = <T,>(str: string | undefined, fallback: T): T => {
    if (!str) return fallback;
    try {
      return JSON.parse(str) as T;
    } catch {
      return fallback;
    }
  };

  const metaWrap = safeParse<{
    metadata?: FullAnalysisPayload['metadata'];
    deepLearning?: FullAnalysisPayload['deepLearning'];
    ocrEngineNote?: string;
    evidenceSufficiency?: 'sufficient' | 'limited' | 'insufficient';
  }>(res.metadataSummary, {});

  return {
    scanId: scan.scanId,
    resultId: res.resultId,
    fileName: scan.fileName,
    fileType: scan.fileType,
    fileSize: scan.fileSize,
    sha256: scan.sha256,
    status: scan.status,
    progress: scan.progress ?? 100,
    currentStage: scan.status === 'completed' ? 'Completed' : scan.status,
    stages: [],
    riskScore: scan.riskScore,
    riskLevel: scan.riskLevel,
    evidenceSufficiency: metaWrap.evidenceSufficiency || 'sufficient',
    pageCount: scan.pageCount || 1,
    ocrText: res.ocrText || '',
    ocrConfidence: res.ocrConfidence || 0,
    ocrEngineNote: metaWrap.ocrEngineNote || 'Loaded from stored analysis record.',
    entities: safeParse(res.extractedEntitiesSummary, {
      names: [],
      dates: [],
      registrationIds: [],
      numericValues: [],
      organizations: [],
    }),
    indicators: safeParse(res.indicatorsSummary, []),
    regions: safeParse(res.regionsSummary, []),
    pageResults: safeParse(res.pageResultsSummary, []),
    metadata: metaWrap.metadata || {
      fileType: scan.fileType,
      softwareTraces: [],
      exifFields: {},
      hasEditingSoftwareTrace: false,
    },
    deepLearning: metaWrap.deepLearning || {
      checkpointLoaded: false,
      architecture: 'ResNet50-UNet Tamper Localizer (PyTorch)',
      statusMessage: 'No trained PyTorch checkpoint mounted.',
      predictionAvailable: false,
      classificationLabel: 'Unavailable (Checkpoint Not Loaded)',
      confidence: null,
    },
    modelVersion: res.modelVersion,
    limitations: res.limitations,
    disclaimer:
      'Automated document forensics indicators are preliminary decision-support signals only and do not constitute legal proof or official certification.',
    artifacts: {
      originalUrl: scan.originalPreviewUrl,
      elaUrl: scan.elaPreviewUrl,
      annotatedUrl: scan.annotatedPreviewUrl,
    },
    createdAt: formatTimestamp(scan.createdAt),
    completedAt: scan.completedAt ? formatTimestamp(scan.completedAt) : undefined,
    errorMessage: scan.errorMessage,
  };
}

export async function logAuditEvent(
  userId: string,
  action: string,
  targetId?: string,
  details?: string
): Promise<void> {
  const logId = randomId('log');
  try {
    const payload: Record<string, unknown> = {
      logId,
      userId,
      action: action.slice(0, 120),
      timestamp: serverTimestamp(),
    };
    if (targetId) payload.targetId = targetId.slice(0, 128);
    if (details) payload.details = details.slice(0, 500);
    await setDoc(doc(db, 'auditLogs', logId), payload);
  } catch {
    // Non-blocking audit logging; permission errors still logged if needed
  }
}

// --- DocuSense AI Conversations ---
export function subscribeConversations(
  userId: string,
  onData: (conversations: Conversation[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', userId, 'conversations'),
    where('userId', '==', userId),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const raw = d.data();
        return {
          conversationId: raw.conversationId,
          userId: raw.userId,
          title: raw.title,
          relatedScanIds: raw.relatedScanIds || [],
          createdAt: formatTimestamp(raw.createdAt),
          updatedAt: formatTimestamp(raw.updatedAt),
        } as Conversation;
      });
      items.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, `users/${userId}/conversations`);
    }
  );
}

export async function createConversation(
  userId: string,
  title: string,
  relatedScanIds: string[] = []
): Promise<string> {
  const conversationId = randomId('conv');
  const path = `users/${userId}/conversations/${conversationId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'conversations', conversationId), {
      conversationId,
      userId,
      title: title.slice(0, 155),
      relatedScanIds: relatedScanIds.slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return conversationId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeMessages(
  userId: string,
  conversationId: string,
  onData: (messages: ChatMessage[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'users', userId, 'conversations', conversationId, 'messages'),
    where('userId', '==', userId),
    orderBy('timestamp', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const raw = d.data();
        return {
          messageId: raw.messageId,
          userId: raw.userId,
          role: raw.role,
          content: raw.content,
          relatedScanId: raw.relatedScanId,
          timestamp: formatTimestamp(raw.timestamp),
        } as ChatMessage;
      });
      onData(items);
    },
    (err) => {
      handleFirestoreError(
        err,
        OperationType.LIST,
        `users/${userId}/conversations/${conversationId}/messages`
      );
    }
  );
}

export async function addConversationMessage(params: {
  userId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  relatedScanId?: string;
}): Promise<void> {
  const messageId = randomId('msg');
  const path = `users/${params.userId}/conversations/${params.conversationId}/messages/${messageId}`;
  try {
    const payload: Record<string, unknown> = {
      messageId,
      userId: params.userId,
      role: params.role,
      content: params.content.slice(0, 19900),
      timestamp: serverTimestamp(),
    };
    if (params.relatedScanId) {
      payload.relatedScanId = params.relatedScanId.slice(0, 128);
    }
    await setDoc(
      doc(
        db,
        'users',
        params.userId,
        'conversations',
        params.conversationId,
        'messages',
        messageId
      ),
      payload
    );
    await updateDoc(
      doc(db, 'users', params.userId, 'conversations', params.conversationId),
      {
        updatedAt: serverTimestamp(),
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteConversationRecord(
  userId: string,
  conversationId: string
): Promise<void> {
  const path = `users/${userId}/conversations/${conversationId}`;
  try {
    const msgs = await getDocs(
      query(
        collection(db, 'users', userId, 'conversations', conversationId, 'messages'),
        where('userId', '==', userId),
        limit(100)
      )
    );
    for (const m of msgs.docs) {
      await deleteDoc(m.ref);
    }
    await deleteDoc(doc(db, 'users', userId, 'conversations', conversationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') return new Date(ts).getTime() || 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}
