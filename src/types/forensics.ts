export type SupportedFileType = 'pdf' | 'jpg' | 'jpeg' | 'png';

export type ScanStatus = 'queued' | 'processing' | 'completed' | 'failed';

export type RiskLevel = 'Low Risk' | 'Medium Risk' | 'High Risk' | 'Inconclusive' | 'Pending';

export interface ForensicIndicator {
  id: string;
  category:
    | 'Error Level Analysis'
    | 'Noise Inconsistency'
    | 'Copy-Move Detection'
    | 'Resampling & Edges'
    | 'Metadata Inspection'
    | 'PDF Structure & Fonts'
    | 'Deep Learning Classifier';
  name: string;
  status: 'normal' | 'suspicious' | 'elevated' | 'unavailable';
  score: number; // 0-100 contribution
  weight: number;
  confidence: number; // 0-100
  summary: string;
  details: string;
}

export interface SuspiciousRegion {
  id: string;
  page: number;
  x: number; // pixel or PDF point
  y: number;
  width: number;
  height: number;
  normX: number; // 0-1 normalized
  normY: number;
  normWidth: number;
  normHeight: number;
  severity: 'low' | 'medium' | 'high';
  indicatorType: string;
  reason: string;
  confidence: number;
}

export interface ExtractedEntities {
  names: string[];
  dates: string[];
  registrationIds: string[];
  numericValues: string[];
  organizations: string[];
}

export interface PageResult {
  pageNumber: number;
  width: number;
  height: number;
  textPreview: string;
  wordCount: number;
  fontsDetected: string[];
  anomaliesCount: number;
  pageRiskScore: number;
}

export interface MetadataSummary {
  fileType: SupportedFileType;
  dimensions?: { width: number; height: number };
  softwareTraces: string[];
  exifFields: Record<string, string>;
  pdfCreator?: string;
  pdfProducer?: string;
  pdfCreationDate?: string;
  pdfModDate?: string;
  pdfIncrementalUpdates?: number;
  hasEditingSoftwareTrace: boolean;
}

export interface DeepLearningStatus {
  checkpointLoaded: boolean;
  architecture: string;
  statusMessage: string;
  predictionAvailable: boolean;
  classificationLabel: string;
  confidence: number | null;
}

export interface PipelineStageState {
  stage: number;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'skipped' | 'failed';
  durationMs?: number;
  note?: string;
}

export interface FullAnalysisPayload {
  scanId: string;
  resultId: string;
  fileName: string;
  fileType: SupportedFileType;
  fileSize: number;
  sha256: string;
  status: ScanStatus;
  progress: number;
  currentStage: string;
  stages: PipelineStageState[];
  riskScore: number;
  riskLevel: RiskLevel;
  evidenceSufficiency: 'sufficient' | 'limited' | 'insufficient';
  pageCount: number;
  ocrText: string;
  ocrConfidence: number;
  ocrEngineNote: string;
  entities: ExtractedEntities;
  indicators: ForensicIndicator[];
  regions: SuspiciousRegion[];
  pageResults: PageResult[];
  metadata: MetadataSummary;
  deepLearning: DeepLearningStatus;
  modelVersion: string;
  limitations: string;
  disclaimer: string;
  artifacts: {
    originalUrl?: string;
    elaUrl?: string;
    annotatedUrl?: string;
  };
  createdAt: string;
  completedAt?: string;
  errorMessage?: string;
}

export interface ScanRecord {
  scanId: string;
  userId: string;
  fileName: string;
  fileType: SupportedFileType;
  fileSize: number;
  sha256: string;
  status: ScanStatus;
  progress?: number;
  riskScore: number;
  riskLevel: RiskLevel;
  pageCount?: number;
  originalPreviewUrl?: string;
  elaPreviewUrl?: string;
  annotatedPreviewUrl?: string;
  errorMessage?: string;
  createdAt: unknown;
  updatedAt: unknown;
  completedAt?: unknown;
}

export interface AnalysisResultRecord {
  resultId: string;
  userId: string;
  scanId: string;
  ocrText: string;
  ocrConfidence: number;
  extractedEntitiesSummary?: string;
  indicatorsSummary?: string;
  regionsSummary?: string;
  pageResultsSummary?: string;
  metadataSummary?: string;
  modelVersion: string;
  reportPath?: string;
  limitations: string;
  createdAt: unknown;
}

export interface ChatMessage {
  messageId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  relatedScanId?: string;
  citations?: string[];
  timestamp: string;
}

export interface Conversation {
  conversationId: string;
  userId: string;
  title: string;
  relatedScanIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  logId: string;
  userId: string;
  action: string;
  targetId?: string;
  details?: string;
  timestamp: unknown;
}
