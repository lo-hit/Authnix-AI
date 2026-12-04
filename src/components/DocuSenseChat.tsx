import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  FileText,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  DOCUSENSE_SUGGESTED_QUESTIONS,
  DOCUSENSE_WELCOME_MESSAGE,
} from '../chatbot/promptTemplates';
import { useAuth } from '../contexts/AuthContext';
import { sendDocuSenseMessage } from '../services/apiClient';
import {
  addConversationMessage,
  createConversation,
  deleteConversationRecord,
  getAnalysisResultForScan,
  hydrateFullAnalysisFromFirestore,
  logAuditEvent,
  subscribeConversations,
  subscribeMessages,
} from '../services/firestoreService';
import type {
  ChatMessage,
  Conversation,
  FullAnalysisPayload,
  ScanRecord,
} from '../types/forensics';

interface DocuSenseChatProps {
  scans: ScanRecord[];
  activeScanContext?: FullAnalysisPayload | null;
  selectedScanId?: string | null;
  onSelectScanId?: (scanId: string | null) => void;
  compact?: boolean;
}

export function DocuSenseChat({
  scans,
  activeScanContext,
  selectedScanId,
  onSelectScanId,
  compact = false,
}: DocuSenseChatProps) {
  const { user, isVerified } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consentShareOcr, setConsentShareOcr] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [resolvedScanPayload, setResolvedScanPayload] = useState<FullAnalysisPayload | null>(
    activeScanContext || null
  );

  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (activeScanContext) {
      setResolvedScanPayload(activeScanContext);
    }
  }, [activeScanContext]);

  useEffect(() => {
    if (!user || !selectedScanId) {
      if (!activeScanContext) setResolvedScanPayload(null);
      return;
    }
    if (activeScanContext?.scanId === selectedScanId) {
      setResolvedScanPayload(activeScanContext);
      return;
    }
    const matchingScan = scans.find((s) => s.scanId === selectedScanId);
    if (!matchingScan) return;
    getAnalysisResultForScan(user.uid, selectedScanId)
      .then((res) => {
        if (res) {
          setResolvedScanPayload(hydrateFullAnalysisFromFirestore(matchingScan, res));
        }
      })
      .catch(() => {
        // Keep minimal scan context if detailed result fetch fails
      });
  }, [user, selectedScanId, scans, activeScanContext]);

  useEffect(() => {
    if (!user || !isVerified) return;
    const unsub = subscribeConversations(user.uid, (list) => {
      setConversations(list);
      if (!activeConvId && list.length > 0) {
        setActiveConvId(list[0].conversationId);
      }
    });
    return () => unsub();
  }, [user, isVerified]);

  useEffect(() => {
    if (!user || !isVerified || !activeConvId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeMessages(user.uid, activeConvId, (msgs) => {
      setMessages(msgs);
    });
    return () => unsub();
  }, [user, isVerified, activeConvId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setError(null);
  };

  const handleDeleteConversation = async (convId: string) => {
    if (!user) return;
    try {
      await deleteConversationRecord(user.uid, convId);
      if (activeConvId === convId) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete conversation.');
    }
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleSend = async (promptText?: string) => {
    const queryText = (promptText ?? input).trim();
    if (!queryText || !user || sending) return;

    setError(null);
    setInput('');
    setSending(true);

    try {
      let convId = activeConvId;
      if (isVerified && !convId) {
        convId = await createConversation(
          user.uid,
          queryText.slice(0, 60),
          resolvedScanPayload ? [resolvedScanPayload.scanId] : []
        );
        setActiveConvId(convId);
      }

      const localUserMsg: ChatMessage = {
        messageId: `local_${Date.now()}`,
        userId: user.uid,
        role: 'user',
        content: queryText,
        relatedScanId: resolvedScanPayload?.scanId,
        timestamp: new Date().toISOString(),
      };

      if (isVerified && convId) {
        await addConversationMessage({
          userId: user.uid,
          conversationId: convId,
          role: 'user',
          content: queryText,
          relatedScanId: resolvedScanPayload?.scanId,
        });
      } else {
        setMessages((prev) => [...prev, localUserMsg]);
      }

      const historyPayload = messages.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const recentScansSummary = scans.slice(0, 8).map((s) => ({
        scanId: s.scanId,
        fileName: s.fileName,
        riskScore: s.riskScore,
        riskLevel: s.riskLevel,
        createdAt: typeof s.createdAt === 'string' ? s.createdAt : 'recent',
      }));

      const response = await sendDocuSenseMessage({
        message: queryText,
        history: historyPayload,
        selectedScan: resolvedScanPayload || null,
        recentScans: recentScansSummary,
        consentShareOcrText: consentShareOcr,
      });

      if (isVerified && convId) {
        await addConversationMessage({
          userId: user.uid,
          conversationId: convId,
          role: 'assistant',
          content: response.reply,
          relatedScanId: resolvedScanPayload?.scanId,
        });
        logAuditEvent(
          user.uid,
          'DOCUSENSE_CHAT_QUERY',
          resolvedScanPayload?.scanId || convId,
          `Mode: ${response.mode}`
        );
      } else {
        setMessages((prev) => [
          ...prev,
          {
            messageId: `local_ai_${Date.now()}`,
            userId: user.uid,
            role: 'assistant',
            content: response.reply,
            relatedScanId: resolvedScanPayload?.scanId,
            citations: response.citations,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to get a response from DocuSense AI.');
    } finally {
      setSending(false);
    }
  };

  const completedScans = scans.filter((s) => s.status === 'completed');

  return (
    <div
      className={`flex ${compact ? 'flex-col h-full' : 'flex-col lg:flex-row h-[calc(100vh-11rem)]'} bg-white border border-slate-200 rounded-xl overflow-hidden`}
    >
      {/* Conversation History Sidebar (Full Page Mode) */}
      {!compact && (
        <aside className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50 flex flex-col shrink-0">
          <div className="p-4 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Conversations</span>
            <button
              type="button"
              onClick={handleNewChat}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>New Chat</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1 max-h-40 lg:max-h-none">
            {conversations.length === 0 ? (
              <p className="p-3 text-xs text-slate-500">
                Your saved DocuSense AI threads will appear here.
              </p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.conversationId}
                  className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs ${
                    activeConvId === conv.conversationId
                      ? 'bg-white border border-slate-200 text-slate-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveConvId(conv.conversationId)}
                    className="flex-1 text-left truncate"
                  >
                    {conv.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteConversation(conv.conversationId)}
                    aria-label={`Delete conversation ${conv.title}`}
                    className="opacity-70 hover:opacity-100 text-slate-400 hover:text-red-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>
      )}

      {/* Main Chat Viewport */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Context Control Bar */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Bot className="w-4 h-4 text-blue-700 shrink-0" />
            <div className="text-xs">
              <span className="font-bold text-slate-900">DocuSense AI</span>
              <span className="text-slate-400 mx-1.5">·</span>
              <span className="text-slate-600">
                {resolvedScanPayload
                  ? `AUTHENIX AI Scan-Aware (${resolvedScanPayload.fileName})`
                  : 'AUTHENIX AI General Assistant'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onSelectScanId && (
              <select
                aria-label="Select scan context for DocuSense AI"
                value={selectedScanId || ''}
                onChange={(e) => onSelectScanId(e.target.value || null)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 max-w-[200px]"
              >
                <option value="">General Mode (No Scan)</option>
                {completedScans.map((s) => (
                  <option key={s.scanId} value={s.scanId}>
                    {s.fileName} ({s.riskScore}/100)
                  </option>
                ))}
              </select>
            )}

            {compact && (
              <button
                type="button"
                onClick={handleNewChat}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
              >
                New Chat
              </button>
            )}
          </div>
        </div>

        {/* Consent Banner when Scan Selected */}
        {resolvedScanPayload && (
          <div className="px-4 py-2 bg-blue-50 border-b border-blue-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-blue-900">
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>
                Context: <strong>{resolvedScanPayload.fileName}</strong> · Score{' '}
                <span className="font-mono tabular-nums">{resolvedScanPayload.riskScore}/100</span>
              </span>
            </div>
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={consentShareOcr}
                onChange={(e) => setConsentShareOcr(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>Share OCR text excerpt with AI</span>
            </label>
          </div>
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Welcome Card */}
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="max-w-2xl bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm text-slate-800 leading-relaxed">
              <p>{DOCUSENSE_WELCOME_MESSAGE}</p>
              {messages.length === 0 && (
                <div className="mt-4 pt-3 border-t border-slate-200">
                  <p className="text-xs font-semibold text-slate-600 mb-2">
                    Suggested questions:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {DOCUSENSE_SUGGESTED_QUESTIONS.slice(0, compact ? 5 : 10).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSend(q)}
                        className="text-left text-xs px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-blue-400 hover:text-blue-700 transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {messages.map((msg) => (
            <div
              key={msg.messageId}
              className={`flex items-start gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4" />
                </div>
              )}

              <div
                className={`max-w-2xl rounded-xl p-4 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                <div className="whitespace-pre-wrap break-words">{msg.content}</div>
                <div className="mt-2 pt-2 border-t border-slate-200/20 flex items-center justify-between gap-4 text-[11px] opacity-75">
                  <span className="font-mono tabular-nums">
                    {new Date(msg.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {msg.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => handleCopy(msg.messageId, msg.content)}
                      className="inline-flex items-center gap-1 hover:text-blue-700"
                    >
                      {copiedId === msg.messageId ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
              <span>DocuSense AI is analyzing evidence and preparing an explanation...</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800"
            >
              {error}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Disclaimer & Composer */}
        <div className="border-t border-slate-200 p-3 bg-white">
          <p className="text-[11px] text-slate-500 flex items-center gap-1.5 mb-2">
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              Preliminary automated analysis only; does not constitute legal certification.
            </span>
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              aria-label="Ask DocuSense AI a question"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about risk scores, ELA, OCR, or verification steps..."
              className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send message to DocuSense AI"
              className="px-4 py-2 bg-slate-900 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
