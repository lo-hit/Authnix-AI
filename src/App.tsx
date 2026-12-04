import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { AuthenixLogo } from './components/AuthenixLogo';
import { DocuSenseChat } from './components/DocuSenseChat';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AnalysisResultsPage } from './pages/AnalysisResultsPage';
import { AuthPages } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { ReportsPage, ScanHistoryPage } from './pages/HistoryAndReportsPages';
import { LandingPage } from './pages/LandingPage';
import { AboutPage, SettingsPage } from './pages/SettingsAndAboutPages';
import { UploadPage } from './pages/UploadPage';
import { subscribeUserScans } from './services/firestoreService';
import type { FullAnalysisPayload, ScanRecord } from './types/forensics';

function RouterRoot() {
  const { user, loading, isVerified } = useAuth();
  const [route, setRoute] = useState<string>(() => window.location.pathname || '/');
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [latestCompleted, setLatestCompleted] = useState<FullAnalysisPayload | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatScanContext, setChatScanContext] = useState<FullAnalysisPayload | null>(null);
  const [chatSelectedScanId, setChatSelectedScanId] = useState<string | null>(null);

  const navigate = (nextRoute: string) => {
    if (nextRoute !== route) {
      window.history.pushState({}, '', nextRoute);
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const onPop = () => setRoute(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!user || !isVerified) {
      setScans([]);
      return;
    }
    const unsub = subscribeUserScans(user.uid, setScans);
    return () => unsub();
  }, [user, isVerified]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
        <AuthenixLogo variant="dark" size="lg" className="mb-5" />
        <Loader2 className="w-6 h-6 animate-spin text-cyan-400 mb-3" />
        <p className="text-xs font-medium text-slate-300">Initializing AUTHENIX AI...</p>
        <p className="text-[11px] text-slate-500 mt-1">
          Trust Every Document. Detect Every Alteration.
        </p>
      </div>
    );
  }

  // Public Routes
  if (route === '/') {
    return <LandingPage isAuthenticated={Boolean(user)} onNavigate={navigate} />;
  }
  if (route === '/login') {
    if (user) {
      navigate('/dashboard');
      return null;
    }
    return <AuthPages mode="login" onNavigate={navigate} />;
  }
  if (route === '/register') {
    if (user) {
      navigate('/dashboard');
      return null;
    }
    return <AuthPages mode="register" onNavigate={navigate} />;
  }
  if (route === '/forgot-password') {
    return <AuthPages mode="forgot-password" onNavigate={navigate} />;
  }

  // Allow public About Project viewing if unauthenticated
  if (!user && route === '/about') {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            ← Back to AUTHENIX AI
          </button>
          <AboutPage />
        </div>
      </div>
    );
  }

  // Protected Route Guard
  if (!user) {
    return <AuthPages mode="login" onNavigate={navigate} />;
  }

  const handleCompleteScan = (payload: FullAnalysisPayload) => {
    setLatestCompleted(payload);
    navigate(`/results/${payload.scanId}`);
  };

  const handleAskDocuSense = (payload: FullAnalysisPayload) => {
    setChatScanContext(payload);
    setChatSelectedScanId(payload.scanId);
    setChatOpen(true);
  };

  const renderWorkspacePage = () => {
    if (route === '/upload') {
      return <UploadPage onCompleteScan={handleCompleteScan} />;
    }
    if (route.startsWith('/results/')) {
      const scanId = route.replace('/results/', '').split('?')[0];
      return (
        <AnalysisResultsPage
          scanId={scanId}
          scans={scans}
          inMemoryPayload={latestCompleted}
          onBack={() => navigate('/history')}
          onAskDocuSense={handleAskDocuSense}
        />
      );
    }
    if (route === '/history') {
      return <ScanHistoryPage scans={scans} onNavigate={navigate} />;
    }
    if (route === '/reports') {
      return <ReportsPage scans={scans} onNavigate={navigate} />;
    }
    if (route === '/assistant') {
      return (
        <div className="space-y-4">
          <div>
            <p className="text-xs font-semibold text-blue-700">
              AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System
            </p>
            <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
              DocuSense AI Assistant
            </h1>
          </div>
          <DocuSenseChat
            scans={scans}
            activeScanContext={chatScanContext}
            selectedScanId={chatSelectedScanId}
            onSelectScanId={(id) => {
              setChatSelectedScanId(id);
              if (!id) setChatScanContext(null);
            }}
          />
        </div>
      );
    }
    if (route === '/settings') {
      return <SettingsPage />;
    }
    if (route === '/about') {
      return <AboutPage />;
    }
    if (route === '/admin') {
      return <AdminDashboardPage />;
    }

    return (
      <DashboardPage
        scans={scans}
        onNavigate={navigate}
        onOpenChatWithQuestion={() => setChatOpen(true)}
      />
    );
  };

  return (
    <AppShell
      currentRoute={route}
      onNavigate={navigate}
      scans={scans}
      chatOpen={chatOpen}
      setChatOpen={setChatOpen}
      chatScanContext={chatScanContext}
      chatSelectedScanId={chatSelectedScanId}
      onSelectChatScanId={(id) => {
        setChatSelectedScanId(id);
        if (!id) setChatScanContext(null);
      }}
    >
      {renderWorkspacePage()}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RouterRoot />
      </AuthProvider>
    </ErrorBoundary>
  );
}
