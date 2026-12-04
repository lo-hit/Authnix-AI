import { useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Eye,
  FileSearch,
  Lock,
  ScanLine,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AuthorizedImage } from '../components/AuthorizedImage';
import { AuthenixLogo } from '../components/AuthenixLogo';
import { RiskIndicatorText } from '../components/RiskIndicatorText';
import { fetchSampleBenchmark } from '../services/apiClient';
import type { FullAnalysisPayload } from '../types/forensics';

interface LandingPageProps {
  isAuthenticated: boolean;
  onNavigate: (route: string) => void;
}

export function LandingPage({ isAuthenticated, onNavigate }: LandingPageProps) {
  const sampleSectionRef = useRef<HTMLElement>(null);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [sampleData, setSampleData] = useState<FullAnalysisPayload | null>(null);
  const [sampleView, setSampleView] = useState<'annotated' | 'ela' | 'original'>('annotated');

  const handleTryAnalysis = async () => {
    setSampleOpen(true);
    setTimeout(() => {
      sampleSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    if (sampleData) return;
    setSampleLoading(true);
    setSampleError(null);
    try {
      const data = await fetchSampleBenchmark();
      setSampleData(data);
    } catch (err) {
      setSampleError(err instanceof Error ? err.message : 'Unable to load sample benchmark.');
    } finally {
      setSampleLoading(false);
    }
  };

  const primaryAction = () => {
    onNavigate(isAuthenticated ? '/dashboard' : '/login');
  };

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            aria-label="AUTHENIX AI home"
            className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded"
          >
            <AuthenixLogo variant="light" size="md" />
          </a>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#platform"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Platform
            </a>
            <a
              href="#technology"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Technology
            </a>
            <a
              href="#docusense"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              DocuSense AI
            </a>
            <a
              href="#security"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={primaryAction}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              {isAuthenticated ? 'Open Dashboard' : 'Get Started'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="bg-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-6 py-16 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wide text-cyan-300 mb-3">
              AI-Based Document Forgery and Tampering Detection System
            </p>
            <h1 className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.1] text-balance mb-5">
              Trust Every Document. Detect Every Alteration.
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl mb-8">
              AUTHENIX AI combines computer-vision pixel forensics, structural PDF inspection,
              OCR text extraction, and explainable risk scoring with DocuSense AI to surface
              potential tampering indicators across certificates, marks cards, invoices, and official
              records.
            </p>

            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={primaryAction}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{isAuthenticated ? 'Go to Workspace' : 'Get Started'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleTryAnalysis}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-100 bg-slate-900 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSearch className="w-4 h-4 text-cyan-400" />
                <span>Try Document Analysis</span>
              </button>
            </div>

            <div className="mt-10 pt-6 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
              <div>
                <div className="font-mono tabular-nums text-lg font-semibold text-white whitespace-nowrap">
                  8 Stages
                </div>
                <div className="text-slate-400 mt-0.5">Forensic analysis pipeline</div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-lg font-semibold text-white whitespace-nowrap">
                  SHA-256
                </div>
                <div className="text-slate-400 mt-0.5">Cryptographic file integrity</div>
              </div>
              <div>
                <div className="font-mono tabular-nums text-lg font-semibold text-white whitespace-nowrap">
                  PDF & Image
                </div>
                <div className="text-slate-400 mt-0.5">ELA, noise, font & OCR checks</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative w-full rounded-xl overflow-hidden border border-slate-800 bg-slate-900">
              <img
                src="/src/assets/images/hero_document_forensics_1796393843985.jpg"
                alt="Precision optical scanner inspecting an academic certificate on a dark navy forensic surface"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover min-h-[320px] lg:min-h-[440px]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Benchmark Inspection Drawer */}
      {sampleOpen && (
        <section
          ref={sampleSectionRef}
          aria-label="Sample benchmark forensic inspection"
          className="bg-slate-50 border-b border-slate-200 py-10 scroll-mt-16"
        >
          <div className="max-w-7xl mx-auto px-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div>
                  <p className="text-xs font-medium text-blue-700 mb-1">
                    Interactive Benchmark Sample · Live CV Engine Output
                  </p>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Synthetic Certificate Tampering Fixture Inspection
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSampleOpen(false)}
                  aria-label="Close benchmark sample preview"
                  className="p-2 text-slate-500 hover:text-slate-900 rounded-lg border border-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {sampleLoading && (
                <p className="py-12 text-center text-sm text-slate-600">
                  Running Error Level Analysis and noise-floor inspection on benchmark fixture...
                </p>
              )}

              {sampleError && (
                <p className="py-8 text-center text-sm text-red-700">{sampleError}</p>
              )}

              {sampleData && !sampleLoading && (
                <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-7">
                    <div className="flex items-center justify-between gap-4 mb-3">
                      <span className="text-xs font-medium text-slate-600">
                        Visual Forensics Layer
                      </span>
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        {(['annotated', 'ela', 'original'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setSampleView(mode)}
                            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                              sampleView === mode
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {mode === 'annotated'
                              ? 'Annotated Regions'
                              : mode === 'ela'
                                ? 'ELA Heatmap'
                                : 'Original'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-950 p-3 flex items-center justify-center">
                      <AuthorizedImage
                        src={
                          sampleView === 'ela'
                            ? sampleData.artifacts.elaUrl
                            : sampleView === 'annotated'
                              ? sampleData.artifacts.annotatedUrl
                              : sampleData.artifacts.originalUrl
                        }
                        alt={`Benchmark sample ${sampleView} forensic view`}
                        className="max-h-[340px] w-auto object-contain rounded"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-5 flex flex-col justify-between space-y-5">
                    <div>
                      <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                        <span className="text-xs font-medium text-slate-500">
                          Risk Classification
                        </span>
                        <RiskIndicatorText
                          level={sampleData.riskLevel}
                          score={sampleData.riskScore}
                          showScore
                        />
                      </div>

                      <div className="mt-3 text-xs text-slate-600 space-y-1">
                        <div>
                          <span className="font-medium text-slate-800">SHA-256: </span>
                          <span className="font-mono break-all">{sampleData.sha256.slice(0, 32)}...</span>
                        </div>
                        <div>
                          <span className="font-medium text-slate-800">Detected Regions: </span>
                          <span className="font-mono tabular-nums">{sampleData.regions.length}</span>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        {sampleData.indicators.slice(0, 4).map((ind) => (
                          <div
                            key={ind.id}
                            className="p-3 rounded-lg bg-slate-50 border border-slate-200"
                          >
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                              <span>{ind.category}</span>
                              <span className="font-mono tabular-nums">{ind.score}/100</span>
                            </div>
                            <p className="text-xs text-slate-600 mt-1">{ind.summary}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-4">
                      <p className="text-[11px] text-slate-500 leading-snug">
                        Preliminary indicators only. Sign in to analyze your own PDF or image
                        documents.
                      </p>
                      <button
                        type="button"
                        onClick={primaryAction}
                        className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
                      >
                        Analyze Your Document
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Platform Features & How It Works */}
      <section id="platform" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold text-blue-700 mb-2">
              Workflow & Capabilities
            </p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance">
              How the AI-Based Document Forgery and Tampering Detection System Works
            </h2>
            <p className="text-base text-slate-600 mt-3 leading-relaxed">
              Every uploaded certificate, marks card, invoice, or official PDF passes through a
              transparent, multi-stage forensic pipeline designed to separate verifiable evidence
              from visual guesswork.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="p-6 rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:border-slate-300">
              <div className="text-xs font-mono font-semibold text-blue-700 mb-3">01. Validation</div>
              <h3 className="font-display text-lg font-bold text-slate-900 mb-2">
                Signature & Hash Audit
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Verifies true PDF, JPG, JPEG, and PNG magic-byte headers, enforces 10 MB upload
                bounds, and records a cryptographic SHA-256 digest.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:border-slate-300">
              <div className="text-xs font-mono font-semibold text-blue-700 mb-3">02. Extraction</div>
              <h3 className="font-display text-lg font-bold text-slate-900 mb-2">
                OCR & PDF Geometry
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Extracts machine-readable text, candidate names, dates, registration IDs, and
                numeric marks while inspecting PDF font baselines and incremental revisions.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:border-slate-300">
              <div className="text-xs font-mono font-semibold text-blue-700 mb-3">03. Forensics</div>
              <h3 className="font-display text-lg font-bold text-slate-900 mb-2">
                CV Anomaly Detection
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Computes Error Level Analysis heatmaps, Laplacian high-frequency noise variance,
                copy-move clone matching, and metadata software signatures.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-slate-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:border-slate-300">
              <div className="text-xs font-mono font-semibold text-blue-700 mb-3">04. Explanation</div>
              <h3 className="font-display text-lg font-bold text-slate-900 mb-2">
                Risk Score & Reports
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Aggregates weighted indicators into Low (0–29), Medium (30–59), High (60–100), or
                Inconclusive assessments with downloadable PDF reports.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* AI Technology Section */}
      <section id="technology" className="py-20 bg-slate-50 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
              <img
                src="/src/assets/images/forensics_ela_visualization_1796393845357.jpg"
                alt="Isometric layered digital document forensics visualization"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div>
              <p className="text-xs font-semibold text-blue-700 mb-2">
                Explainable Computer Vision & Deep Learning Architecture
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Multi-Layer Signals Without Black-Box Guesswork
              </h2>
            </div>

            <p className="text-base text-slate-600 leading-relaxed">
              Automated forensics works best when every risk point traces back to measurable image
              or document evidence. AUTHENIX AI pairs live statistical computer-vision routines
              with a dedicated PyTorch training and evaluation pipeline for DocTamper, CASIA, and
              IMD2020 datasets.
            </p>

            <ul className="space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <ScanLine className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                <span>
                  <strong className="text-slate-900">Suspicious-Region Bounding Boxes:</strong>{' '}
                  Compare original documents side-by-side with Error Level Analysis heatmaps and
                  annotated anomaly regions.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Eye className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                <span>
                  <strong className="text-slate-900">Honest Model Transparency:</strong> When no
                  trained PyTorch checkpoint is mounted, the platform explicitly reports deep
                  learning inference as unavailable instead of inventing predictions.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-700 mt-0.5 shrink-0" />
                <span>
                  <strong className="text-slate-900">Preliminary Evidence Standard:</strong> Clearly
                  distinguishes technical manipulation indicators from legal proof of forgery.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* DocuSense AI Section */}
      <section id="docusense" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 order-2 lg:order-1">
            <div>
              <p className="text-xs font-semibold text-cyan-700 mb-2">
                Integrated RAG Intelligence
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900 text-balance">
                Meet DocuSense AI — Your Grounded Verification Assistant
              </h2>
            </div>

            <p className="text-base text-slate-600 leading-relaxed">
              Forensic metrics can be dense. DocuSense AI bridges technical indicators and
              actionable human review using Retrieval-Augmented Generation grounded strictly in your
              authorized scan evidence and verification documentation.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 mb-1">
                  <Bot className="w-4 h-4 text-blue-700" />
                  <span>General Assistant Mode</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Explains Error Level Analysis, OCR confidence, noise variance, and institutional
                  verification steps.
                </p>
              </div>
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 mb-1">
                  <FileSearch className="w-4 h-4 text-cyan-700" />
                  <span>Scan-Aware Mode</span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Cites exact risk scores, bounding-box coordinates, and indicator summaries from
                  your selected scan.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 order-1 lg:order-2">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/docusense_ai_workspace_1796393846478.jpg"
                alt="Document verification analyst reviewing inspection findings at a modern workstation"
                referrerPolicy="no-referrer"
                className="w-full h-auto object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Security & Privacy Section */}
      <section id="security" className="py-20 bg-slate-950 text-white">
        <div className="max-w-7xl mx-auto px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold text-cyan-300 mb-2">Security & Governance</p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-white text-balance">
                Private by Architecture. Strict User Ownership.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed mt-4">
                Every API call, visual artifact, PDF report, and DocuSense AI conversation is
                strictly bound to your verified Firebase UID.
              </p>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="p-5 rounded-xl bg-slate-900 border border-slate-800">
                <Lock className="w-5 h-5 text-cyan-400 mb-3" />
                <h3 className="font-display text-base font-bold text-white mb-1">
                  Verified Firebase ID Tokens
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Backend routes verify Firebase ID tokens cryptographically and never trust
                  client-supplied user IDs or roles.
                </p>
              </div>
              <div className="p-5 rounded-xl bg-slate-900 border border-slate-800">
                <ShieldCheck className="w-5 h-5 text-blue-400 mb-3" />
                <h3 className="font-display text-base font-bold text-white mb-1">
                  Consent-Gated AI Context
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Full documents are never forwarded to external LLMs by default; OCR excerpts
                  require explicit user consent.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet Academic Footer */}
      <footer className="bg-white border-t border-slate-200 py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-slate-600">
          <div>
            <AuthenixLogo variant="light" size="sm" />
            <div className="font-display font-semibold text-slate-900 text-sm mt-2">
              AUTHENIX AI — AI-Based Document Forgery and Tampering Detection System
            </div>
            <p className="mt-1 text-slate-500">
              Trust Every Document. Detect Every Alteration. · Academic AI & Data Science Project ·
              Automated indicators are preliminary and do not constitute legal certification.
            </p>
          </div>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onNavigate('/about')}
              className="hover:text-slate-900 transition-colors"
            >
              About Project
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="hover:text-slate-900 transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/register')}
              className="hover:text-slate-900 transition-colors"
            >
              Register
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
