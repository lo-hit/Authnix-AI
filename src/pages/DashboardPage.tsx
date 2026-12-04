import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Bot, FileUp, FileText, Search } from 'lucide-react';
import { RiskIndicatorText } from '../components/RiskIndicatorText';
import { toMillis } from '../services/firestoreService';
import type { ScanRecord } from '../types/forensics';

interface DashboardPageProps {
  scans: ScanRecord[];
  onNavigate: (route: string) => void;
  onOpenChatWithQuestion: (q?: string) => void;
}

export function DashboardPage({
  scans,
  onNavigate,
  onOpenChatWithQuestion,
}: DashboardPageProps) {
  const [quickPrompt, setQuickPrompt] = useState('');

  const metrics = useMemo(() => {
    const total = scans.length;
    const completed = scans.filter((s) => s.status === 'completed').length;
    const low = scans.filter((s) => s.riskLevel === 'Low Risk').length;
    const medium = scans.filter((s) => s.riskLevel === 'Medium Risk').length;
    const high = scans.filter((s) => s.riskLevel === 'High Risk').length;
    return { total, completed, low, medium, high };
  }, [scans]);

  const riskChartData = useMemo(
    () => [
      { name: 'Low Risk', count: metrics.low, fill: '#16A34A' },
      { name: 'Medium Risk', count: metrics.medium, fill: '#D97706' },
      { name: 'High Risk', count: metrics.high, fill: '#DC2626' },
    ],
    [metrics]
  );

  const monthlyData = useMemo(() => {
    const buckets = new Map<string, number>();
    for (const s of scans) {
      const ms = toMillis(s.createdAt) || Date.now();
      const d = new Date(ms);
      const label = d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
      buckets.set(label, (buckets.get(label) || 0) + 1);
    }
    return Array.from(buckets.entries())
      .map(([month, count]) => ({ month, count }))
      .slice(-6);
  }, [scans]);

  const recentScans = scans.slice(0, 6);
  const completedReports = scans.filter((s) => s.status === 'completed').slice(0, 4);

  return (
    <div className="space-y-8">
      {/* Page Title & Primary Action */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700">
            AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
            Forensic Overview Dashboard
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/upload')}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <FileUp className="w-4 h-4" />
            <span>Upload Document</span>
          </button>
        </div>
      </div>

      {/* KPI Strip (Calculated strictly from authenticated user Firestore data) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-slate-500">Total Scanned</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
            {metrics.total}
          </div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-slate-500">Completed Scans</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
            {metrics.completed}
          </div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-emerald-700">Low Risk</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
            {metrics.low}
          </div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-amber-700">Medium Risk</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
            {metrics.medium}
          </div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="text-xs font-medium text-red-700">High Risk</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
            {metrics.high}
          </div>
        </div>
      </div>

      {/* Quick Actions Row: Quick Upload + Quick DocuSense AI */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 bg-white border border-slate-200 rounded-xl flex flex-col justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Quick Document Inspection
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Analyze certificates, marks cards, invoices, or official PDFs for manipulation
              indicators.
            </p>
          </div>
          <div className="flex items-center justify-between gap-4 pt-2">
            <span className="text-xs text-slate-500">PDF, JPG, JPEG, PNG · Max 10 MB</span>
            <button
              type="button"
              onClick={() => onNavigate('/upload')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-600 rounded-lg transition-colors whitespace-nowrap"
            >
              <span>Select File</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onOpenChatWithQuestion(quickPrompt);
            setQuickPrompt('');
          }}
          className="p-6 bg-slate-950 text-white border border-slate-900 rounded-xl flex flex-col justify-between gap-4"
        >
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-cyan-400" />
            <h2 className="font-display text-base font-bold">Quick Access: DocuSense AI</h2>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Quick question for DocuSense AI"
              value={quickPrompt}
              onChange={(e) => setQuickPrompt(e.target.value)}
              placeholder="Ask about Error Level Analysis, OCR, or your recent scans..."
              className="flex-1 px-3 py-2 text-xs bg-slate-900 border border-slate-700 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-colors whitespace-nowrap"
            >
              Ask AI
            </button>
          </div>
        </form>
      </div>

      {/* Charts Section */}
      {scans.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-6 bg-white border border-slate-200 rounded-xl">
            <h2 className="font-display text-base font-bold text-slate-900 mb-4">
              Risk Distribution
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={riskChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {riskChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-6 bg-white border border-slate-200 rounded-xl">
            <h2 className="font-display text-base font-bold text-slate-900 mb-4">
              Monthly Scanning Statistics
            </h2>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Recent Document Scans & Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">
              Recent Document Scans
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/history')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              View All
            </button>
          </div>

          {recentScans.length === 0 ? (
            <div className="p-12 text-center">
              <Search className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-900">No document scans yet</h3>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Upload a PDF, JPG, or PNG document to compute its SHA-256 hash, extract OCR text,
                and run computer-vision forensics.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/upload')}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-700"
              >
                Upload First Document
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Document</th>
                    <th className="px-4 py-3 font-semibold">Format</th>
                    <th className="px-4 py-3 font-semibold">Assessment</th>
                    <th className="px-6 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {recentScans.map((scan) => (
                    <tr key={scan.scanId} className="hover:bg-slate-50">
                      <td className="px-6 py-3 font-medium text-slate-900 max-w-[220px] truncate">
                        {scan.fileName}
                      </td>
                      <td className="px-4 py-3 font-mono uppercase text-slate-600">
                        {scan.fileType}
                      </td>
                      <td className="px-4 py-3">
                        <RiskIndicatorText
                          level={scan.riskLevel}
                          score={scan.riskScore}
                          showScore
                        />
                      </td>
                      <td className="px-6 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/results/${scan.scanId}`)}
                          className="font-semibold text-blue-700 hover:underline whitespace-nowrap"
                        >
                          Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">Recent Reports</h2>
            <button
              type="button"
              onClick={() => onNavigate('/reports')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              All Reports
            </button>
          </div>
          <div className="p-4 space-y-2.5">
            {completedReports.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                Completed scans generate downloadable PDF forensic reports here.
              </p>
            ) : (
              completedReports.map((scan) => (
                <button
                  key={scan.scanId}
                  type="button"
                  onClick={() => onNavigate(`/results/${scan.scanId}`)}
                  className="w-full p-3 rounded-lg border border-slate-200 hover:border-blue-400 text-left flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {scan.fileName}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {scan.riskLevel} · {scan.riskScore}/100
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
