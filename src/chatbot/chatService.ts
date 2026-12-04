import { GoogleGenAI } from '@google/genai';
import type { FullAnalysisPayload } from '../types/forensics';
import {
  buildDocuSenseSystemPrompt,
  buildMinimumScanContext,
} from './promptTemplates';
import { retrieveKnowledgeChunks } from './ragService';

export interface DocuSenseRequest {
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
}

export interface DocuSenseResponse {
  reply: string;
  citations: string[];
  mode: 'general' | 'scan-aware';
  modelUsed: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please configure it in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function generateDocuSenseReply(
  req: DocuSenseRequest
): Promise<DocuSenseResponse> {
  const ai = getGeminiClient();
  const ragChunks = retrieveKnowledgeChunks(req.message, 3);
  const mode: 'general' | 'scan-aware' = req.selectedScan ? 'scan-aware' : 'general';

  const scanContext = req.selectedScan
    ? buildMinimumScanContext(req.selectedScan, Boolean(req.consentShareOcrText))
    : null;

  const systemInstruction = buildDocuSenseSystemPrompt({
    mode,
    ragChunks,
    scanContext,
    recentScansSummary: req.recentScans,
  });

  const conversationTurns = req.history.slice(-10).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content.slice(0, 4000) }],
  }));

  conversationTurns.push({
    role: 'user',
    parts: [{ text: req.message.slice(0, 4000) }],
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: conversationTurns,
    config: {
      systemInstruction,
    },
  });

  const replyText = (response.text || '').trim();
  if (!replyText) {
    throw new Error('DocuSense AI returned an empty response.');
  }

  const citations = ragChunks.map((c) => c.topic);
  if (scanContext) {
    citations.unshift(`Scan ${scanContext.scanId} (${scanContext.riskLevel}, ${scanContext.riskScore}/100)`);
  }

  return {
    reply: replyText,
    citations,
    mode,
    modelUsed: 'gemini-4-hydrogen',
  };
}
