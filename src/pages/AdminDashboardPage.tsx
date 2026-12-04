import { useEffect, useState } from 'react';
import { Activity, Cpu, Database, ShieldAlert, Users } from 'lucide-react';
import { RiskIndicatorText } from '../components/RiskIndicatorText';
import { useAuth } from '../contexts/AuthContext';
import { fetchAdminOverview } from '../services/apiClient';
import {
  formatTimestamp,
  subscribeAllScansAdmin,
  subscribeAllUsersAdmin,
  subscribeAuditLogs,
} from '../services/firestoreService';
import type { AuditLogRecord, ScanRecord } from '../types/forensics';

export function AdminDashboardPage() {
  const { user, isAdmin } = useAuth();
  const [allScans, setAllScans] = useState<ScanRecord[]>([]);
  const [allUsers, setAllUsers] = useState<
    { uid: string; name: string; email: string; role: string; organization?: string }[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [serverOverview, setServerOverview] = useState<{
    systemHealth: string;
    engineVersion: string;
    deepLearningStatus: {
      checkpointLoaded: boolean;
      supportedDatasets: string[];
      trainingScriptPath: string;
    };
    sessionJobs: {
      total: number;
      queued: number;
      processing: number;
      completed: number;
      failed: number;
    };
    recentFailedJobs: { scanId: string; fileName: string; error: string; createdAt: string }[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !isAdmin) return;
    const u1 = subscribeAllScansAdmin(setAllScans);
    const u2 = subscribeAllUsersAdmin(setAllUsers);
    const u3 = subscribeAuditLogs(user.uid, true, setAuditLogs);

    fetchAdminOverview()
      .then(setServerOverview)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to fetch server health.'));

    return () => {
      u1();
      u2();
      u3();
    };
  }, [user, isAdmin]);

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center">
        <ShieldAlert className="w-8 h-8 text-red-600 mx-auto mb-3" />
        <h1 className="font-display text-lg font-bold text-slate-900">
          Administrator Access Required
        </h1>
        <p className="text-xs text-slate-600 mt-2">
          This route is restricted to verified platform administrators.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold text-blue-700">
          AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
          Administrator Console & System Health
        </h1>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Users className="w-4 h-4 text-blue-700" />
            <span>Registered Users</span>
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
            {allUsers.length}
          </div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Database className="w-4 h-4 text-blue-700" />
            <span>Documents Processed</span>
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
            {allScans.length}
          </div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Activity className="w-4 h-4 text-emerald-700" />
            <span>System Health</span>
          </div>
          <div className="text-base font-bold text-emerald-700 mt-2 capitalize">
            {serverOverview?.systemHealth || 'Checking...'}
          </div>
        </div>
        <div className="p-5 bg-white border border-slate-200 rounded-xl">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Cpu className="w-4 h-4 text-slate-700" />
            <span>Failed Jobs (Session)</span>
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-2">
            {serverOverview?.sessionJobs.failed ?? 0}
          </div>
        </div>
      </div>

      {/* Model & Dataset Status */}
      {serverOverview && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs space-y-2">
          <h2 className="font-display text-base font-bold text-slate-900">
            Engine, Model & Dataset Status
          </h2>
          <div className="text-slate-700">
            <strong>Active Engine:</strong>{' '}
            <span className="font-mono">{serverOverview.engineVersion}</span>
          </div>
          <div className="text-slate-700">
            <strong>PyTorch Checkpoint Loaded:</strong>{' '}
            {serverOverview.deepLearningStatus.checkpointLoaded
              ? 'Yes'
              : 'No (Training pipeline ready at ml-training/train.py)'}
          </div>
          <div className="text-slate-700">
            <strong>Supported Benchmark Datasets:</strong>{' '}
            {serverOverview.deepLearningStatus.supportedDatasets.join(', ')}
          </div>
        </div>
      )}

      {/* Users & Recent Global Scans */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 font-display text-base font-bold text-slate-900">
            Registered Users ({allUsers.length})
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Name</th>
                  <th className="px-4 py-2.5 font-semibold">Email</th>
                  <th className="px-4 py-2.5 font-semibold">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {allUsers.map((u) => (
                  <tr key={u.uid}>
                    <td className="px-5 py-2.5 font-medium text-slate-900">{u.name}</td>
                    <td className="px-4 py-2.5 text-slate-600 font-mono">{u.email}</td>
                    <td className="px-4 py-2.5 font-mono uppercase text-slate-700">{u.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 font-display text-base font-bold text-slate-900">
            Recent Platform Scans
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">Document</th>
                  <th className="px-4 py-2.5 font-semibold">Assessment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {allScans.slice(0, 12).map((s) => (
                  <tr key={s.scanId}>
                    <td className="px-5 py-2.5 font-medium text-slate-900 truncate max-w-[200px]">
                      {s.fileName}
                    </td>
                    <td className="px-4 py-2.5">
                      <RiskIndicatorText level={s.riskLevel} score={s.riskScore} showScore />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 font-display text-base font-bold text-slate-900">
          Security & Action Audit Logs
        </div>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-5 py-2.5 font-semibold">Action</th>
                <th className="px-4 py-2.5 font-semibold">User UID</th>
                <th className="px-4 py-2.5 font-semibold">Details</th>
                <th className="px-5 py-2.5 font-semibold">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {auditLogs.slice(0, 25).map((log) => (
                <tr key={log.logId}>
                  <td className="px-5 py-2.5 font-mono font-semibold text-slate-900">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-500">
                    {log.userId.slice(0, 12)}...
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{log.details || log.targetId || '-'}</td>
                  <td className="px-5 py-2.5 font-mono tabular-nums text-slate-500">
                    {new Date(formatTimestamp(log.timestamp)).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
