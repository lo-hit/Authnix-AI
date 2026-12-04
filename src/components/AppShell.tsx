import React, { useState } from 'react';
import {
  Bot,
  FileBarChart2,
  FileUp,
  History,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { FullAnalysisPayload, ScanRecord } from '../types/forensics';
import { AuthenixLogo } from './AuthenixLogo';
import { DocuSenseChat } from './DocuSenseChat';

interface AppShellProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
  scans: ScanRecord[];
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  chatScanContext: FullAnalysisPayload | null;
  chatSelectedScanId: string | null;
  onSelectChatScanId: (id: string | null) => void;
  children: React.ReactNode;
}

export function AppShell({
  currentRoute,
  onNavigate,
  scans,
  chatOpen,
  setChatOpen,
  chatScanContext,
  chatSelectedScanId,
  onSelectChatScanId,
  children,
}: AppShellProps) {
  const { user, profile, isAdmin, isVerified, resendVerification, refreshSession, logout } =
    useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState<string | null>(null);

  const navItems = [
    { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { path: '/upload', label: 'Upload & Analyze', icon: FileUp },
    { path: '/history', label: 'Scan History', icon: History },
    { path: '/reports', label: 'Reports', icon: FileBarChart2 },
    { path: '/assistant', label: 'DocuSense AI', icon: Bot },
    { path: '/about', label: 'About Project', icon: Info },
    { path: '/settings', label: 'Settings', icon: Settings },
  ];

  if (isAdmin) {
    navItems.push({ path: '/admin', label: 'Admin Console', icon: ShieldCheck });
  }

  const handleNav = (path: string) => {
    setMobileNavOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-slate-950 text-slate-200 flex-col justify-between shrink-0 border-r border-slate-900">
        <div>
          <div className="px-5 py-5 border-b border-slate-800">
            <button
              type="button"
              onClick={() => handleNav('/')}
              aria-label="Go to AUTHENIX AI landing page"
              className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 rounded"
            >
              <AuthenixLogo variant="dark" size="md" showProjectTitle />
            </button>
          </div>

          <nav aria-label="Workspace navigation" className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                currentRoute === item.path ||
                (item.path === '/history' && currentRoute.startsWith('/results/'));
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => handleNav(item.path)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="text-xs">
            <div className="font-semibold text-white truncate">
              {profile?.name || user?.displayName || 'Authenticated User'}
            </div>
            <div className="text-slate-400 truncate">{user?.email}</div>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('/');
            }}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-300 bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-slate-950 text-slate-200 flex flex-col justify-between p-4 z-10">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                <AuthenixLogo variant="dark" size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => handleNav(item.path)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        currentRoute === item.path
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-300 hover:bg-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                onNavigate('/');
              }}
              className="flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-300 bg-slate-900 rounded-lg"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500 truncate">
                AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/upload')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              New Document Scan
            </button>
          </div>
        </header>

        {!isVerified && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div>
              <strong>Email Verification Required:</strong> Please verify{' '}
              <span className="font-mono">{user?.email}</span> to enable cloud Firestore scan
              history persistence.
              {verifyFeedback && <span className="ml-2 text-emerald-700">{verifyFeedback}</span>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await resendVerification();
                  setVerifyFeedback('Verification email sent.');
                }}
                className="px-3 py-1 bg-white border border-amber-300 rounded-md font-semibold hover:bg-amber-100"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={refreshSession}
                className="inline-flex items-center gap-1 px-3 py-1 bg-slate-900 text-white rounded-md font-semibold hover:bg-slate-800"
              >
                <RefreshCw className="w-3 h-3" />
                <span>I Verified</span>
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-6 max-w-7xl w-full mx-auto">{children}</main>

        <footer className="border-t border-slate-200 bg-white px-6 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
          <span>AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System</span>
          <span>Trust Every Document. Detect Every Alteration. · Preliminary analysis only</span>
        </footer>
      </div>

      {/* Floating DocuSense AI Button & Expandable Panel */}
      {currentRoute !== '/assistant' && (
        <>
          {!chatOpen && (
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              aria-label="Open DocuSense AI assistant"
              className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-950 text-white shadow-lg border border-slate-800 hover:bg-blue-700 transition-colors text-xs font-semibold"
            >
              <Bot className="w-4 h-4 text-cyan-400" />
              <span>Ask DocuSense AI</span>
            </button>
          )}

          {chatOpen && (
            <div
              role="dialog"
              aria-label="DocuSense AI Assistant Panel"
              className="fixed bottom-4 right-4 z-50 w-[94vw] sm:w-[440px] h-[580px] max-h-[82vh] shadow-2xl rounded-xl overflow-hidden bg-white border border-slate-300 flex flex-col"
            >
              <div className="px-4 py-2.5 bg-slate-950 text-white flex items-center justify-between shrink-0">
                <span className="text-xs font-bold">DocuSense AI Assistant</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setChatOpen(false);
                      onNavigate('/assistant');
                    }}
                    className="text-[11px] text-cyan-300 hover:text-white"
                  >
                    Expand Full Page
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatOpen(false)}
                    aria-label="Close DocuSense AI panel"
                    className="p-1 text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0">
                <DocuSenseChat
                  scans={scans}
                  activeScanContext={chatScanContext}
                  selectedScanId={chatSelectedScanId}
                  onSelectScanId={onSelectChatScanId}
                  compact
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
