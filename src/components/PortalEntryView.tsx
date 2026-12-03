import { useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Copy,
  ExternalLink,
  FileBarChart2,
  GraduationCap,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, googleProvider } from '../lib/firebase';
import {
  acceptTeacherInviteAndCreateProfile,
  claimStudentInviteCode,
  registerLearnerAccount,
  submitLearnerLinkRequest,
} from '../lib/platformService';
import { CARD_CLASS, INPUT_CLASS } from '../lib/uiTokens';
import {
  PlatformAccountStatus,
  PlatformRole,
  type PlatformSettings,
  type PlatformUser,
  type TeacherInvite,
} from '../types/teaching';
import { HeroCinematicSlideshow } from './HeroCinematicSlideshow';
import { ThemeToggle } from './ThemeToggle';
import { ZetaHubLogo } from './ZetaHubLogo';

export type EntryMode = 'public' | 'learner' | 'teacher';

interface PortalEntryViewProps {
  mode: EntryMode;
  onChangeMode: (mode: EntryMode) => void;
  firebaseUser: User | null;
  platformUser: PlatformUser | null;
  pendingTeacherInvite: TeacherInvite | null;
  platformSettings: PlatformSettings;
  onAuthResolved: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function PortalEntryView({
  mode,
  onChangeMode,
  firebaseUser,
  platformUser,
  pendingTeacherInvite,
  platformSettings,
  onAuthResolved,
  onSignOut,
}: PortalEntryViewProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  // Learner registration onboarding state
  const [learnerRole, setLearnerRole] = useState<PlatformRole.STUDENT | PlatformRole.PARENT>(
    PlatformRole.PARENT
  );
  const [displayName, setDisplayName] = useState(
    firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || ''
  );
  const [gradeOrRelation, setGradeOrRelation] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [requestedStudentName, setRequestedStudentName] = useState('');
  const [submittingOnboarding, setSubmittingOnboarding] = useState(false);

  const effectiveBrandName =
    platformSettings.platformName &&
    platformSettings.platformName !== 'YoungAndCode'
      ? platformSettings.platformName
      : 'ZetaHub Acad';

  const handleGoogleSignIn = async (targetMode: EntryMode) => {
    setError(null);
    setUnauthorizedHost(null);
    setCopiedHost(false);
    onChangeMode(targetMode);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in popup was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked') {
        setError('Sign-in popup was blocked by your browser. Allow popups and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedHost(host);
        setError('This app domain is not yet allowlisted in Firebase Authentication.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyHost = async () => {
    if (!unauthorizedHost || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(unauthorizedHost);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // Clipboard may be restricted inside iframes
    }
  };

  const handleAcceptTeacherInvite = async () => {
    if (!firebaseUser || !pendingTeacherInvite) return;
    setError(null);
    setSubmittingOnboarding(true);
    try {
      await acceptTeacherInviteAndCreateProfile(firebaseUser, pendingTeacherInvite);
      await onAuthResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate teacher account.');
    } finally {
      setSubmittingOnboarding(false);
    }
  };

  const handleCompleteLearnerRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);

    if (
      platformSettings.registrationMode === 'invite_only' &&
      !inviteCode.trim()
    ) {
      setError(
        'Open learner registration is currently invite-only. Enter a student access code provided by your instructor.'
      );
      return;
    }

    setSubmittingOnboarding(true);
    try {
      const effectiveName =
        displayName.trim() ||
        firebaseUser.displayName ||
        firebaseUser.email?.split('@')[0] ||
        'Learner';

      await registerLearnerAccount(
        firebaseUser,
        learnerRole,
        effectiveName,
        gradeOrRelation.trim() || undefined
      );

      if (inviteCode.trim()) {
        await claimStudentInviteCode(firebaseUser, inviteCode.trim(), learnerRole);
      } else if (requestedStudentName.trim()) {
        await submitLearnerLinkRequest(
          firebaseUser,
          learnerRole,
          requestedStudentName.trim()
        );
      }

      onChangeMode('learner');
      await onAuthResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration.');
    } finally {
      setSubmittingOnboarding(false);
    }
  };

  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${encodeURIComponent(
    firebaseConfig.projectId
  )}/authentication/settings`;

  const renderDomainErrorBox = () => {
    if (!error) return null;
    return (
      <div
        role="alert"
        className="mb-5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 space-y-2.5"
      >
        <div className="flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="font-medium">{error}</p>
        </div>
        {unauthorizedHost && (
          <div className="text-xs text-red-800 dark:text-red-200 space-y-2 pt-1 border-t border-red-200/70 dark:border-red-900/50">
            <p>
              Add this domain under{' '}
              <span className="font-semibold">
                Firebase Console → Authentication → Settings → Authorized domains
              </span>
              :
            </p>
            <div className="flex items-center gap-2 bg-white/80 dark:bg-[#0E1629] border border-red-200 dark:border-red-800/70 rounded-lg px-2.5 py-1.5">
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
              className="inline-flex items-center gap-1.5 font-semibold text-blue-700 dark:text-blue-300 hover:underline"
            >
              Open Firebase Authorized Domains
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    );
  };

  // --- Signed-in edge states (Suspended / Pending Teacher Invite / Unauthorized Teacher / Learner Onboarding) ---
  if (firebaseUser && platformUser?.status === PlatformAccountStatus.SUSPENDED) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0A1020] flex items-center justify-center p-6">
        <div className={`${CARD_CLASS} max-w-md w-full p-8 text-center space-y-4`}>
          <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Account Suspended
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Access for <span className="font-semibold">{firebaseUser.email}</span> is currently
            paused by the platform owner. Contact{' '}
            <span className="font-semibold">{platformSettings.supportEmail}</span> for assistance.
          </p>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (firebaseUser && !platformUser && pendingTeacherInvite) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0A1020] flex items-center justify-center p-6">
        <div className={`${CARD_CLASS} max-w-lg w-full overflow-hidden`}>
          <div className="px-7 py-5 bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#4338CA] text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold">Teacher Invitation Ready</h1>
                <p className="text-xs text-blue-200">{effectiveBrandName}</p>
              </div>
            </div>
            <ThemeToggle variant="compact" />
          </div>
          <div className="p-7 space-y-5">
            {renderDomainErrorBox()}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Welcome, <span className="font-semibold text-slate-900 dark:text-white">{pendingTeacherInvite.displayName}</span>.
              Your email (<span className="font-mono text-xs">{firebaseUser.email}</span>) has been
              authorized for the Teacher Administration Portal.
            </p>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-slate-900 dark:text-white">Assigned Capabilities</p>
              <div className="grid grid-cols-2 gap-1.5">
                <span>Students: {pendingTeacherInvite.permissions.canManageStudents ? 'Enabled' : 'Restricted'}</span>
                <span>Lesson Plans: {pendingTeacherInvite.permissions.canManageLessonPlans ? 'Enabled' : 'Restricted'}</span>
                <span>Class Records: {pendingTeacherInvite.permissions.canManageClassReports ? 'Enabled' : 'Restricted'}</span>
                <span>AI Reports: {pendingTeacherInvite.permissions.canUseAiReports ? 'Enabled' : 'Restricted'}</span>
                <span>Homework: {pendingTeacherInvite.permissions.canManageHomework ? 'Enabled' : 'Restricted'}</span>
                <span>Monthly Reports: {pendingTeacherInvite.permissions.canManageMonthlyReports ? 'Enabled' : 'Restricted'}</span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => void handleAcceptTeacherInvite()}
                disabled={submittingOnboarding}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl disabled:opacity-60 transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submittingOnboarding ? 'Activating...' : 'Activate Teacher Workspace'}
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && !platformUser && mode === 'teacher') {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0A1020] flex items-center justify-center p-6">
        <div className={`${CARD_CLASS} max-w-md w-full p-8 space-y-5`}>
          <div className="flex items-center justify-between">
            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <ThemeToggle variant="compact" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Teacher Authorization Required
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <span className="font-semibold">{firebaseUser.email}</span> does not have an active
              teacher invitation yet. Ask the platform owner to add your email in the Owner Console,
              or continue as a student or parent in the Learner Portal.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => onChangeMode('learner')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 rounded-xl transition-all"
            >
              <GraduationCap className="w-4 h-4" />
              Continue to Student &amp; Parent Portal
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && !platformUser) {
    // Learner Registration & Student Linking Onboarding
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0A1020] flex items-center justify-center p-4 sm:p-6">
        <div className={`${CARD_CLASS} max-w-xl w-full overflow-hidden`}>
          <div className="px-7 py-5 bg-gradient-to-r from-sky-600 via-blue-600 to-emerald-600 text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold">Complete Learner Portal Setup</h1>
                <p className="text-xs text-sky-100">{firebaseUser.email}</p>
              </div>
            </div>
            <ThemeToggle variant="compact" />
          </div>

          <form onSubmit={handleCompleteLearnerRegistration} className="p-7 space-y-5">
            {renderDomainErrorBox()}

            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">
                I am signing in as a *
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLearnerRole(PlatformRole.STUDENT)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    learnerRole === PlatformRole.STUDENT
                      ? 'bg-sky-50 dark:bg-sky-500/15 border-sky-400 dark:border-sky-500/60 ring-1 ring-sky-400/50'
                      : 'bg-slate-50/70 dark:bg-[#0E1629] border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">Student</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    View schedules, submit homework &amp; read approved reports
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setLearnerRole(PlatformRole.PARENT)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    learnerRole === PlatformRole.PARENT
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 dark:border-emerald-500/60 ring-1 ring-emerald-400/50'
                      : 'bg-slate-50/70 dark:bg-[#0E1629] border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Parent / Guardian
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Monitor authorized children&apos;s progress &amp; attendance
                  </p>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Your Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Full name"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {learnerRole === PlatformRole.PARENT ? 'Relationship (optional)' : 'Grade Level (optional)'}
                </label>
                <input
                  type="text"
                  value={gradeOrRelation}
                  onChange={(e) => setGradeOrRelation(e.target.value)}
                  placeholder={learnerRole === PlatformRole.PARENT ? 'e.g., Mother / Guardian' : 'e.g., Grade 6'}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Link to a Student Profile {platformSettings.registrationMode === 'invite_only' ? '(Required)' : '(Optional)'}
                </p>
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                  Student Access Code (from your instructor)
                </label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="e.g., YC-TAHIR-4829"
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
              </div>
              {platformSettings.registrationMode !== 'invite_only' && !inviteCode.trim() && (
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                    Or request approval by entering student&apos;s full name
                  </label>
                  <input
                    type="text"
                    value={requestedStudentName}
                    onChange={(e) => setRequestedStudentName(e.target.value)}
                    placeholder="e.g., Tahir Salawu"
                    className={INPUT_CLASS}
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="submit"
                disabled={submittingOnboarding}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 rounded-xl shadow-sm disabled:opacity-60 transition-all"
              >
                {submittingOnboarding ? 'Creating account...' : 'Enter Learner Portal'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                Sign Out
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // --- Focused Teacher Login Gate ---
  if (mode === 'teacher') {
    return (
      <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0A1020] relative overflow-hidden flex flex-col items-center justify-center p-6 transition-colors">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-28 w-96 h-96 rounded-full bg-blue-500/15 dark:bg-blue-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -right-28 w-96 h-96 rounded-full bg-violet-500/15 dark:bg-violet-500/10 blur-3xl"
        />

        <div className="w-full max-w-md flex items-center justify-between mb-4 relative z-10">
          <button
            type="button"
            onClick={() => onChangeMode('public')}
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            ← Back to {effectiveBrandName} Home
          </button>
          <ThemeToggle variant="compact" />
        </div>

        <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#131D33] border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
          <div className="px-8 py-6 bg-gradient-to-br from-[#0F172A] via-[#1E3A8A] to-[#4338CA] text-white">
            <ZetaHubLogo
              size="lg"
              variant="inverse"
              subtitle="Teacher Administration Portal"
              customBrandName={platformSettings.platformName}
            />
          </div>

          <div className="p-8">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mb-2">
              Instructor &amp; Admin Sign-In
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
              Access student management, lesson plans, live activity capture, AI reports,
              homework grading, monthly progress reports, and platform administration.
            </p>

            <div className="grid grid-cols-2 gap-2.5 mb-6 text-xs">
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-500/10 text-blue-800 dark:text-blue-300 border border-blue-100 dark:border-blue-500/20">
                <Users className="w-4 h-4 shrink-0" />
                <span className="font-medium">Student Roster</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-violet-50/80 dark:bg-violet-500/10 text-violet-800 dark:text-violet-300 border border-violet-100 dark:border-violet-500/20">
                <CalendarClock className="w-4 h-4 shrink-0" />
                <span className="font-medium">Lesson Plans</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-teal-50/80 dark:bg-teal-500/10 text-teal-800 dark:text-teal-300 border border-teal-100 dark:border-teal-500/20">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span className="font-medium">Class Capture</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-orange-50/80 dark:bg-orange-500/10 text-orange-800 dark:text-orange-300 border border-orange-100 dark:border-orange-500/20">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span className="font-medium">AI &amp; Monthly</span>
              </div>
            </div>

            {renderDomainErrorBox()}

            <button
              type="button"
              onClick={() => void handleGoogleSignIn('teacher')}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 rounded-xl shadow-sm transition-all disabled:opacity-60"
            >
              <Lock className="w-4 h-4" />
              {signingIn ? 'Signing in...' : 'Sign in to Teacher Portal with Google'}
            </button>

            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Are you a student or parent?</span>
              <button
                type="button"
                onClick={() => onChangeMode('learner')}
                className="font-semibold text-sky-600 dark:text-sky-400 hover:underline"
              >
                Open Learner Portal →
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Public Branded Landing & Learner Entry ---
  return (
    <div className="min-h-screen bg-[#F6F8FC] dark:bg-[#0A1020] text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* Global Banner if configured */}
      {platformSettings.globalBanner?.trim() && (
        <div className="bg-gradient-to-r from-sky-600 to-indigo-600 text-white text-xs sm:text-sm font-medium px-4 py-2 text-center">
          {platformSettings.globalBanner}
        </div>
      )}

      {/* Clean Single-Row Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-[#0F172A]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <ZetaHubLogo
            size="md"
            subtitle="Mathematics & Technology Education"
            customBrandName={platformSettings.platformName}
          />

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#portals"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Portals
            </a>
            <a
              href="#programs"
              className="hover:text-slate-900 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Programs
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle variant="compact" />
            <button
              type="button"
              onClick={() => onChangeMode('teacher')}
              className="px-2.5 py-1.5 sm:px-3 sm:py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Teacher</span>
              <span className="hidden sm:inline">Teacher Login</span>
            </button>
            <button
              type="button"
              onClick={() => void handleGoogleSignIn('learner')}
              disabled={signingIn}
              className="px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-xs sm:text-sm font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-600 to-emerald-600 hover:from-blue-700 hover:via-sky-700 hover:to-emerald-700 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {signingIn ? (
                'Connecting...'
              ) : (
                <>
                  <span className="sm:hidden">Learner</span>
                  <span className="hidden sm:inline">Learner Portal</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Public Showcase */}
      <main className="flex-1">
        {/* Cinematic Product Presentation Hero Section */}
        <HeroCinematicSlideshow>
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <ZetaHubLogo
                size="sm"
                variant="inverse"
                showIcon={false}
                customBrandName={platformSettings.platformName}
              />
              <span className="text-xs font-medium tracking-[0.12em] uppercase text-slate-300/90">
                Academic Management
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] xl:text-[3.05rem] font-bold tracking-tight text-white leading-[1.08] text-balance">
              One Platform.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-sky-200 to-emerald-200">
                Smarter Academic Management.
              </span>
            </h1>

            <p className="text-base sm:text-[17px] text-slate-200/95 leading-relaxed">
              Manage learning, track student progress, coordinate teaching and bring your entire
              academic workflow together with ZetaHub Acad.
            </p>

            {renderDomainErrorBox()}

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn('learner')}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 text-sm font-semibold text-slate-950 bg-white hover:bg-sky-50 rounded-xl shadow-lg shadow-black/25 transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 whitespace-nowrap shrink-0 disabled:opacity-60 disabled:hover:translate-y-0"
              >
                <span>{signingIn ? 'Opening Sign-In...' : 'Get Started'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  document.getElementById('portals')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 text-sm font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/25 backdrop-blur-md rounded-xl transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 whitespace-nowrap shrink-0"
              >
                <Compass className="w-4 h-4 text-sky-300" />
                <span>Explore Platform</span>
              </button>
            </div>

            <p className="text-xs text-slate-300 pt-1">
              Teaching staff or platform administrator?{' '}
              <button
                type="button"
                onClick={() => onChangeMode('teacher')}
                className="font-semibold text-sky-300 hover:text-white underline-offset-4 hover:underline transition-colors"
              >
                Sign in to Teacher Portal →
              </button>
            </p>
          </div>
        </HeroCinematicSlideshow>

        {/* Dedicated Portals Section */}
        <section
          id="portals"
          className="border-t border-slate-200/80 dark:border-slate-800/90 py-12 sm:py-14"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-6">
            <div className="max-w-2xl space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
                Role-Scoped Access
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Two dedicated experiences, one synchronized platform
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className={`${CARD_CLASS} p-6 space-y-3`}>
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                    <GraduationCap className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Students &amp; Parents
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Public &amp; Learner Portal
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Personalized dashboard for class schedules, homework submissions, learning
                  resources, milestones, and approved progress reports.
                </p>
                <button
                  type="button"
                  onClick={() => void handleGoogleSignIn('learner')}
                  disabled={signingIn}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 dark:text-sky-300 hover:underline pt-1"
                >
                  Enter Learner Portal
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className={`${CARD_CLASS} p-6 space-y-3`}>
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    Instructors &amp; Owner
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Teacher Administration Portal
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Authorized workspace for lesson planning, live Miro &amp; classroom activity
                  capture, AI class reports, monthly evaluations, and platform governance.
                </p>
                <button
                  type="button"
                  onClick={() => onChangeMode('teacher')}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:underline pt-1"
                >
                  Go to Teacher Sign-In
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Curriculum & Portal Highlights */}
        <section
          id="programs"
          className="border-t border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-[#0F172A]/60 py-12"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className={`${CARD_CLASS} p-6 space-y-2.5`}>
                <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Live Schedule &amp; Homework Flow
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Upcoming lessons, objectives, worksheets, and interactive assignment submissions
                  stay synchronized between student and instructor.
                </p>
              </div>
              <div className={`${CARD_CLASS} p-6 space-y-2.5`}>
                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <FileBarChart2 className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Approved Progress Reports
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Parents and learners view and download official PDF Monthly Academic Progress
                  Reports and instructor-approved class summaries.
                </p>
              </div>
              <div className={`${CARD_CLASS} p-6 space-y-2.5`}>
                <div className="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Private Family Access Control
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Every learner and parent only sees records belonging to their linked student
                  account or authorized children via verified Firestore rules.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
