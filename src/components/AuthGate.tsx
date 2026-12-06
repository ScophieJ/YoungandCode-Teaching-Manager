import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  BookOpen,
  CalendarClock,
  Check,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, googleProvider } from '../lib/firebase';
import { ThemeToggle } from './ThemeToggle';

export function AuthGate() {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  const handleSignIn = async () => {
    setError(null);
    setUnauthorizedHost(null);
    setCopiedHost(false);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in popup was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked') {
        setError('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedHost(host);
        setError(
          'This app domain is not yet allowlisted in Firebase Authentication.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyHost = async () => {
    if (!unauthorizedHost || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(unauthorizedHost);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted iframes; hostname remains selectable text
    }
  };

  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${encodeURIComponent(
    firebaseConfig.projectId
  )}/authentication/settings`;

  return (
    <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] relative overflow-hidden flex flex-col items-center justify-center p-3.5 sm:p-6 transition-colors">
      {/* Subtle decorative ambient gradients */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -left-28 w-96 h-96 rounded-full bg-[#6D28D9]/15 dark:bg-[#6D28D9]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -right-28 w-96 h-96 rounded-full bg-[#F97316]/12 dark:bg-[#F97316]/10 blur-3xl"
      />

      <div className="w-full max-w-md flex justify-end mb-3 sm:mb-0 sm:absolute sm:top-5 sm:right-5 sm:w-auto z-10">
        <ThemeToggle variant="compact" />
      </div>

      <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#14192B] border border-[#6D28D9]/12 dark:border-white/10 rounded-2xl shadow-xl shadow-[#6D28D9]/10 dark:shadow-black/40 overflow-hidden">
        <div className="px-5 py-4 sm:px-8 sm:py-6 bg-gradient-to-br from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/15 backdrop-blur-xs border border-white/20 text-white flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-white">
                ZetaHub <sup className="text-[11px] font-semibold text-[#FDBA74]">acad</sup>
              </h1>
              <p className="text-xs font-medium text-[#DDD6FE]">
                Academic &amp; Technology Management
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-8">
          <h2 className="text-xl sm:text-2xl font-bold text-[#172033] dark:text-white tracking-tight mb-2">
            Private Teacher Workspace
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-5 sm:mb-6">
            Sign in to manage students, structured lesson plans, class documentation,
            AI-assisted reports, and homework.
          </p>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 mb-5 sm:mb-6 text-xs">
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/15 text-[#4C1D95] dark:text-[#DDD6FE] border border-[#6D28D9]/15 dark:border-[#A78BFA]/20">
              <Users className="w-4 h-4 shrink-0" />
              <span className="font-medium">Student Profiles</span>
            </div>
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/12 text-[#C2410C] dark:text-[#FDBA74] border border-[#F97316]/20 dark:border-[#FB923C]/25">
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span className="font-medium">Lesson Planning</span>
            </div>
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/20">
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span className="font-medium">Class Records</span>
            </div>
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F3E8FF]/50 dark:bg-[#6D28D9]/10 text-[#6D28D9] dark:text-[#C4B5FD] border border-[#6D28D9]/15 dark:border-[#A78BFA]/20">
              <Sparkles className="w-4 h-4 shrink-0" />
              <span className="font-medium">AI Class Reports</span>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 space-y-2.5"
            >
              <p className="font-medium">{error}</p>
              {unauthorizedHost && (
                <div className="text-xs text-red-800 dark:text-red-200 space-y-2 pt-1 border-t border-red-200/70 dark:border-red-900/50">
                  <p>
                    Add this domain under{' '}
                    <span className="font-semibold">
                      Firebase Console → Authentication → Settings → Authorized domains
                    </span>
                    :
                  </p>
                  <div className="flex items-center gap-2 bg-white/80 dark:bg-[#0F1526] border border-red-200 dark:border-red-800/70 rounded-lg px-2.5 py-1.5">
                    <code className="flex-1 text-[11px] font-mono break-all select-all text-slate-800 dark:text-slate-100">
                      {unauthorizedHost}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyHost()}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200 hover:bg-red-200 dark:hover:bg-red-900/80 shrink-0 transition-colors"
                    >
                      {copiedHost ? (
                        <>
                          <Check className="w-3 h-3" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                  <a
                    href={firebaseAuthSettingsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                  >
                    Open Firebase Authorized Domains
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={signingIn}
            className="w-full min-h-[44px] flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] active:bg-[#4C1D95] rounded-xl shadow-sm shadow-[#6D28D9]/25 transition-all disabled:opacity-60"
          >
            <Lock className="w-4 h-4" />
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>

          <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800 flex items-start gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0 mt-0.5" />
            <span>
              Authenticated records are stored privately under your account in Cloud Firestore.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
