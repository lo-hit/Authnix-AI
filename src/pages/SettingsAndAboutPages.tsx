import React, { useState } from 'react';
import { CheckCircle2, Loader2, UserCheck } from 'lucide-react';
import { AuthenixLogo } from '../components/AuthenixLogo';
import { useAuth } from '../contexts/AuthContext';

export function SettingsPage() {
  const { user, profile, isAdmin, isVerified, updateUserProfile, sendPasswordReset } = useAuth();
  const [name, setName] = useState(profile?.name || user?.displayName || '');
  const [organization, setOrganization] = useState(profile?.organization || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Display name cannot be empty.');
      return;
    }
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await updateUserProfile({ name, organization });
      setFeedback('Profile settings updated in Firestore.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <p className="text-xs font-semibold text-blue-700">
          AUTHENIX AI · AI-Based Document Forgery and Tampering Detection System
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
          User Profile & Account Settings
        </h1>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <h2 className="font-display text-base font-bold text-slate-900">Profile Details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-semibold text-slate-700 mb-1">
              Full Name
            </label>
            <input
              id="set-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <div>
            <label htmlFor="set-org" className="block text-xs font-semibold text-slate-700 mb-1">
              Institution / Organization
            </label>
            <input
              id="set-org"
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="Academic / Verification Unit"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-700" />
            <span>
              Email: <strong className="text-slate-900">{user?.email}</strong> ·{' '}
              {isVerified ? 'Verified' : 'Unverified'} · Role:{' '}
              <strong className="text-slate-900">{isAdmin ? 'Admin' : 'Standard User'}</strong>
            </span>
          </div>
          <button
            type="submit"
            disabled={saving || !isVerified}
            className="px-4 py-2 bg-slate-900 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Save Profile</span>
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs text-slate-600">
        <h2 className="font-display text-base font-bold text-slate-900">
          Security & Data Retention Policy
        </h2>
        <p className="leading-relaxed">
          Uploaded documents and forensic overlays on AUTHENIX AI are scoped strictly to your
          Firebase UID. You may delete individual scans from Scan History or delete DocuSense AI
          conversations at any time.
        </p>
        {user?.email && (
          <button
            type="button"
            onClick={async () => {
              await sendPasswordReset(user.email!);
              setFeedback(`Password reset link sent to ${user.email}.`);
            }}
            className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold text-slate-800 hover:bg-slate-50"
          >
            Send Password Reset Email
          </button>
        )}
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="max-w-4xl space-y-6">
      <div className="bg-slate-950 text-white rounded-xl p-8 border border-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <AuthenixLogo variant="dark" size="md" />
          <span className="text-cyan-300 text-xs font-semibold">
            Official Academic Project Documentation
          </span>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">
          AI-Based Document Forgery and Tampering Detection System
        </h1>
        <p className="text-xs font-medium text-cyan-300 mt-2">
          Trust Every Document. Detect Every Alteration.
        </p>
        <p className="text-sm text-slate-300 mt-3 leading-relaxed">
          AUTHENIX AI is an Artificial Intelligence and Data Science project engineered to
          analyze digital documents (educational certificates, marks cards, invoices, receipts, and
          PDFs), extract structured OCR text, surface visual and structural manipulation signals,
          localize suspicious regions, compute transparent tampering-risk scores, and assist human
          reviewers through DocuSense AI.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs text-slate-600">
          <h2 className="font-display text-base font-bold text-slate-900">
            Core Project Objectives
          </h2>
          <ul className="space-y-2 list-disc pl-4">
            <li>AI-based document forgery and tampering detection across images and PDFs.</li>
            <li>Optical Character Recognition (OCR) text extraction and entity identification.</li>
            <li>Identification and bounding-box highlighting of suspicious document regions.</li>
            <li>Explainable tampering-risk assessment: Low (0–29), Medium (30–59), High (60–100).</li>
            <li>Interactive DocuSense AI RAG assistant grounded strictly in authorized scan data.</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs text-slate-600">
          <h2 className="font-display text-base font-bold text-slate-900">
            Scientific Honesty & Limitations
          </h2>
          <p className="leading-relaxed">
            Automated computer-vision checks (Error Level Analysis, Laplacian noise variance,
            copy-move matching, and PDF incremental-revision tracking) detect technical anomalies
            rather than legal intent.
          </p>
          <p className="leading-relaxed">
            Deep learning training scripts supporting DocTamper, CASIA v2.0, and IMD2020 are
            included in <code className="font-mono">ml-training/</code>. Unless trained model weights
            are explicitly loaded, the live engine omits neural predictions rather than fabricating
            confidence numbers.
          </p>
        </div>
      </div>
    </div>
  );
}
