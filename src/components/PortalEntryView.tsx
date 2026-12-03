import { useEffect, useRef, useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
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
  Menu,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, googleProvider } from '../lib/firebase';
import {
  acceptTeacherInviteAndCreateProfile,
  claimStudentInviteCode,
  registerLearnerAccount,
  submitLearnerLinkRequest,
} from '../lib/platformService';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  NAVY_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
} from '../lib/uiTokens';
import { VISUAL_ASSETS } from '../lib/visualAssets';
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

const FEATURED_TRACKS = [
  {
    title: 'Programming & Software',
    division: 'Technology & Digital Skills',
    description:
      'Computer fundamentals, Scratch, Python, JavaScript, Web Development, and structured coding projects.',
    asset: VISUAL_ASSETS.programmingLab,
    accent: 'text-[#6D28D9] dark:text-[#C4B5FD]',
  },
  {
    title: 'Cybersecurity & Networking',
    division: 'Technology & Digital Skills',
    description:
      'Cybersecurity fundamentals, ethical defense concepts, networking essentials, and IT technical support.',
    asset: VISUAL_ASSETS.cybersecurityOps,
    accent: 'text-[#F97316] dark:text-[#FDBA74]',
  },
  {
    title: 'Graphics & Digital Media',
    division: 'Technology & Digital Skills',
    description:
      'Visual layout, brand systems, digital illustration, and multimedia creative workflows.',
    asset: VISUAL_ASSETS.graphicsDesign,
    accent: 'text-[#6D28D9] dark:text-[#C4B5FD]',
  },
  {
    title: 'Mathematics & STEM Core',
    division: 'Academic Subjects',
    description:
      'Curriculum-mapped Primary, Junior Secondary, and Senior Secondary schemes aligned to global standards.',
    asset: VISUAL_ASSETS.mathematicsStudy,
    accent: 'text-[#F97316] dark:text-[#FDBA74]',
  },
];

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  const effectiveBrandName =
    platformSettings.platformName &&
    platformSettings.platformName !== 'YoungAndCode'
      ? platformSettings.platformName
      : 'ZetaHub Acad';

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleNavigateHome = (e?: React.MouseEvent) => {
    e?.preventDefault();
    setMobileMenuOpen(false);
    onChangeMode('public');
    if (typeof window !== 'undefined') {
      if (window.location.hash && window.location.hash !== '#/') {
        window.history.replaceState(null, '', '#/');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleScrollToSection = (
    e: React.MouseEvent<HTMLAnchorElement>,
    sectionId: 'portals' | 'programs'
  ) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      if (window.location.hash !== `#${sectionId}`) {
        window.history.replaceState(null, '', `#${sectionId}`);
      }
      document.getElementById(sectionId)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  const handleGoogleSignIn = async (targetMode: EntryMode) => {
    setError(null);
    setUnauthorizedHost(null);
    setCopiedHost(false);
    setMobileMenuOpen(false);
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
      if (typeof window !== 'undefined' && window.scrollY > 120) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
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
        className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-sm text-rose-700 dark:text-rose-200 space-y-2.5"
      >
        <div className="flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <p className="font-medium">{error}</p>
        </div>
        {unauthorizedHost && (
          <div className="text-xs text-rose-800 dark:text-rose-200 space-y-2 pt-1 border-t border-rose-200/70 dark:border-rose-900/50">
            <p>
              Add this domain under{' '}
              <span className="font-semibold">
                Firebase Console → Authentication → Settings → Authorized domains
              </span>
              :
            </p>
            <div className="flex items-center gap-2 bg-white/85 dark:bg-[#0F1526] border border-rose-200 dark:border-rose-800/70 rounded-lg px-2.5 py-1.5">
              <code className="flex-1 text-[11px] font-mono break-all select-all text-[#172033] dark:text-slate-100">
                {unauthorizedHost}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyHost()}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200 hover:bg-rose-200 dark:hover:bg-rose-900/80 shrink-0 transition-colors"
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
    );
  };

  // --- Signed-in edge states ---
  if (firebaseUser && platformUser?.status === PlatformAccountStatus.SUSPENDED) {
    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-md w-full p-8 text-center space-y-4`}>
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#172033] dark:text-white">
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
            className={`w-full ${SECONDARY_BTN_CLASS}`}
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
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-lg w-full overflow-hidden`}>
          <div className="px-7 py-5 bg-gradient-to-r from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <UserCheck className="w-5 h-5 text-[#FDBA74]" />
              </div>
              <div>
                <h1 className="text-lg font-bold">Teacher Invitation Ready</h1>
                <p className="text-xs text-[#DDD6FE]">{effectiveBrandName}</p>
              </div>
            </div>
            <ThemeToggle variant="compact" />
          </div>
          <div className="p-7 space-y-5">
            {renderDomainErrorBox()}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Welcome, <span className="font-semibold text-[#172033] dark:text-white">{pendingTeacherInvite.displayName}</span>.
              Your email (<span className="font-mono text-xs">{firebaseUser.email}</span>) has been
              authorized for the Teacher Administration Portal.
            </p>
            <div className={`${LAVENDER_PANEL_CLASS} p-4 space-y-2 text-xs text-slate-700 dark:text-slate-200`}>
              <p className="font-semibold text-[#4C1D95] dark:text-[#DDD6FE]">Assigned Capabilities</p>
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
                className={`flex-1 ${PRIMARY_BTN_CLASS}`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {submittingOnboarding ? 'Activating...' : 'Activate Teacher Workspace'}
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className={SECONDARY_BTN_CLASS}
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
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-md w-full p-8 space-y-5`}>
          <div className="flex items-center justify-between">
            <div className="w-11 h-11 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/15 text-[#F97316] dark:text-[#FDBA74] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <ThemeToggle variant="compact" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-[#172033] dark:text-white">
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
              className={`w-full ${PRIMARY_BTN_CLASS}`}
            >
              <GraduationCap className="w-4 h-4" />
              Continue to Student &amp; Parent Portal
            </button>
            <button
              type="button"
              onClick={() => void onSignOut()}
              className={`w-full ${SECONDARY_BTN_CLASS}`}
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
    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-4 sm:p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-xl w-full overflow-hidden`}>
          <div className="px-7 py-5 bg-gradient-to-r from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
                <GraduationCap className="w-5 h-5 text-[#FDBA74]" />
              </div>
              <div>
                <h1 className="text-lg font-bold">Complete Learner Portal Setup</h1>
                <p className="text-xs text-[#DDD6FE]">{firebaseUser.email}</p>
              </div>
            </div>
            <ThemeToggle variant="compact" />
          </div>

          <form onSubmit={handleCompleteLearnerRegistration} className="p-7 space-y-5">
            {renderDomainErrorBox()}

            <div>
              <label className="block text-sm font-semibold text-[#172033] dark:text-slate-200 mb-2">
                I am signing in as a *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLearnerRole(PlatformRole.STUDENT)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    learnerRole === PlatformRole.STUDENT
                      ? 'bg-[#F3E8FF]/80 dark:bg-[#6D28D9]/20 border-[#6D28D9] dark:border-[#A78BFA] ring-1 ring-[#6D28D9]/30'
                      : 'bg-[#F8F7FC] dark:bg-[#0F1526] border-[#172033]/10 dark:border-white/10'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#172033] dark:text-white">Student</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    View schedules, submit homework &amp; read approved reports
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setLearnerRole(PlatformRole.PARENT)}
                  className={`p-3.5 rounded-xl border text-left transition-all ${
                    learnerRole === PlatformRole.PARENT
                      ? 'bg-[#FFF7ED] dark:bg-[#F97316]/15 border-[#F97316] dark:border-[#FB923C] ring-1 ring-[#F97316]/30'
                      : 'bg-[#F8F7FC] dark:bg-[#0F1526] border-[#172033]/10 dark:border-white/10'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#172033] dark:text-white">
                    Parent / Guardian
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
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

            <div className={`${LAVENDER_PANEL_CLASS} p-4 space-y-3`}>
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
                <p className="text-xs font-semibold text-[#172033] dark:text-white">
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
                className={`flex-1 ${ACCENT_BTN_CLASS}`}
              >
                {submittingOnboarding ? 'Creating account...' : 'Enter Learner Portal'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className={SECONDARY_BTN_CLASS}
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
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] relative overflow-hidden flex flex-col items-center justify-center p-6 transition-colors">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-28 w-96 h-96 rounded-full bg-[#6D28D9]/15 dark:bg-[#6D28D9]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -right-28 w-96 h-96 rounded-full bg-[#F97316]/12 dark:bg-[#F97316]/10 blur-3xl"
        />

        <div className="w-full max-w-md flex items-center justify-between mb-4 relative z-10">
          <button
            type="button"
            onClick={() => onChangeMode('public')}
            className="min-h-[40px] px-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#6D28D9] dark:hover:text-white transition-colors"
          >
            ← Back to {effectiveBrandName} Home
          </button>
          <ThemeToggle variant="compact" />
        </div>

        <div className={`relative z-10 w-full max-w-md ${ELEVATED_CARD_CLASS} overflow-hidden`}>
          <div className="px-8 py-6 bg-gradient-to-br from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white">
            <ZetaHubLogo
              size="lg"
              variant="inverse"
              subtitle="Teacher Administration Portal"
              customBrandName={platformSettings.platformName}
            />
          </div>

          <div className="p-8">
            <h2 className="text-2xl font-bold text-[#172033] dark:text-white tracking-tight mb-2">
              Instructor &amp; Admin Sign-In
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
              Access student management, lesson plans, live activity capture, AI reports,
              homework grading, monthly progress reports, and platform administration.
            </p>

            <div className="grid grid-cols-2 gap-2.5 mb-6 text-xs">
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/15 text-[#4C1D95] dark:text-[#DDD6FE]">
                <Users className="w-4 h-4 shrink-0" />
                <span className="font-semibold">Student Roster</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/15 text-[#C2410C] dark:text-[#FDBA74]">
                <CalendarClock className="w-4 h-4 shrink-0" />
                <span className="font-semibold">Lesson Plans</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F8F7FC] dark:bg-[#171E35] text-[#172033] dark:text-slate-200 border border-[#6D28D9]/10 dark:border-white/10">
                <ClipboardCheck className="w-4 h-4 shrink-0 text-[#6D28D9] dark:text-[#C4B5FD]" />
                <span className="font-semibold">Class Capture</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F8F7FC] dark:bg-[#171E35] text-[#172033] dark:text-slate-200 border border-[#F97316]/15 dark:border-white/10">
                <Sparkles className="w-4 h-4 shrink-0 text-[#F97316] dark:text-[#FB923C]" />
                <span className="font-semibold">AI &amp; Monthly</span>
              </div>
            </div>

            {renderDomainErrorBox()}

            <button
              type="button"
              onClick={() => void handleGoogleSignIn('teacher')}
              disabled={signingIn}
              className={`w-full ${PRIMARY_BTN_CLASS} py-3`}
            >
              <Lock className="w-4 h-4" />
              {signingIn ? 'Signing in...' : 'Sign in to Teacher Portal with Google'}
            </button>

            <div className="mt-5 pt-4 border-t border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">Are you a student or parent?</span>
              <button
                type="button"
                onClick={() => onChangeMode('learner')}
                className="font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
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
    <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] text-[#172033] dark:text-slate-100 flex flex-col transition-colors">
      {platformSettings.globalBanner?.trim() && (
        <div className="bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#F97316] text-white text-xs sm:text-sm font-medium px-4 py-2 text-center">
          {platformSettings.globalBanner}
        </div>
      )}

      {/* Clean Single-Row Top Navigation */}
      <header
        ref={headerRef}
        className="sticky top-0 z-40 bg-white/92 dark:bg-[#0B0F1C]/92 backdrop-blur-md border-b border-[#6D28D9]/10 dark:border-white/10"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-4">
          <a
            href="#/"
            onClick={handleNavigateHome}
            aria-label="ZetaHub Acad Home"
            className="min-w-0 rounded-xl transition-opacity hover:opacity-90"
          >
            <ZetaHubLogo
              size="md"
              subtitle="Mathematics & Technology Education"
              customBrandName={platformSettings.platformName}
            />
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600 dark:text-slate-300"
          >
            <a
              href="#portals"
              onClick={(e) => handleScrollToSection(e, 'portals')}
              className="py-2 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] transition-colors whitespace-nowrap shrink-0"
            >
              Portals
            </a>
            <a
              href="#programs"
              onClick={(e) => handleScrollToSection(e, 'programs')}
              className="py-2 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] transition-colors whitespace-nowrap shrink-0"
            >
              Programs
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle variant="compact" />
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onChangeMode('teacher');
              }}
              className="hidden sm:inline-flex items-center justify-center min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#172033] dark:text-slate-100 bg-[#F3E8FF]/70 dark:bg-[#171E35] hover:bg-[#F3E8FF] dark:hover:bg-[#6D28D9]/25 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              Teacher Login
            </button>
            <button
              type="button"
              onClick={() => void handleGoogleSignIn('learner')}
              disabled={signingIn}
              className="min-h-[40px] px-3.5 py-2 sm:px-4 text-xs sm:text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl shadow-sm shadow-[#6D28D9]/25 transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {signingIn ? 'Connecting...' : 'Learner Portal'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="public-mobile-nav"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden min-w-[44px] min-h-[44px] p-2 rounded-xl border border-[#6D28D9]/15 dark:border-white/15 bg-[#F8F7FC] dark:bg-[#171E35] text-[#172033] dark:text-slate-200 flex items-center justify-center transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <nav
            id="public-mobile-nav"
            aria-label="Mobile navigation"
            className="md:hidden border-t border-[#6D28D9]/10 dark:border-white/10 bg-white dark:bg-[#14192B] px-4 py-3.5 space-y-2.5 shadow-xl"
          >
            <div className="grid grid-cols-2 gap-2">
              <a
                href="#portals"
                onClick={(e) => handleScrollToSection(e, 'portals')}
                className="min-h-[44px] flex items-center justify-center px-3 py-2.5 text-sm font-semibold text-[#172033] dark:text-slate-200 bg-[#F8F7FC] dark:bg-[#1B223A] hover:bg-[#F3E8FF] rounded-xl transition-colors"
              >
                Portals
              </a>
              <a
                href="#programs"
                onClick={(e) => handleScrollToSection(e, 'programs')}
                className="min-h-[44px] flex items-center justify-center px-3 py-2.5 text-sm font-semibold text-[#172033] dark:text-slate-200 bg-[#F8F7FC] dark:bg-[#1B223A] hover:bg-[#F3E8FF] rounded-xl transition-colors"
              >
                Programs
              </a>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onChangeMode('teacher');
                }}
                className="min-h-[44px] px-3 py-2.5 text-sm font-semibold text-[#172033] dark:text-slate-200 border border-[#6D28D9]/20 dark:border-white/15 hover:bg-[#F3E8FF]/60 rounded-xl transition-colors text-center"
              >
                Teacher Login
              </button>
              <button
                type="button"
                onClick={() => void handleGoogleSignIn('learner')}
                disabled={signingIn}
                className="min-h-[44px] px-3 py-2.5 text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors text-center disabled:opacity-60"
              >
                {signingIn ? 'Connecting...' : 'Learner Portal'}
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Main Public Showcase */}
      <main className="relative z-0 flex-1">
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
              <span className="text-xs font-semibold tracking-[0.14em] uppercase text-[#FDBA74]">
                Academic Management
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.85rem] xl:text-[3.1rem] font-bold tracking-tight text-white leading-[1.08] text-balance">
              One Platform.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#F3E8FF] to-[#FDBA74]">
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
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-3 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] active:bg-[#C2410C] rounded-xl shadow-lg shadow-black/30 transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 whitespace-nowrap shrink-0 disabled:opacity-60 disabled:hover:translate-y-0"
              >
                <span>{signingIn ? 'Opening Sign-In...' : 'Get Started'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  document.getElementById('portals')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-3 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/25 backdrop-blur-md rounded-xl transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 whitespace-nowrap shrink-0"
              >
                <Compass className="w-4 h-4 text-[#FDBA74]" />
                <span>Explore Platform</span>
              </button>
            </div>

            <p className="text-xs text-slate-300 pt-1">
              Teaching staff or platform administrator?{' '}
              <button
                type="button"
                onClick={() => onChangeMode('teacher')}
                className="font-semibold text-[#FDBA74] hover:text-white underline-offset-4 hover:underline transition-colors"
              >
                Sign in to Teacher Portal →
              </button>
            </p>
          </div>
        </HeroCinematicSlideshow>

        {/* Dedicated Portals Section with Real Photography */}
        <section
          id="portals"
          className="scroll-mt-16 py-14 sm:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6D28D9] dark:text-[#C4B5FD]">
                Role-Scoped Access
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172033] dark:text-white">
                Two dedicated experiences, one synchronized platform
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Public & Learner Portal Card */}
              <div className={`${ELEVATED_CARD_CLASS} overflow-hidden flex flex-col`}>
                <div className={`relative h-48 sm:h-56 overflow-hidden bg-gradient-to-br ${VISUAL_ASSETS.mentorshipSession.fallbackGradient}`}>
                  <img
                    src={VISUAL_ASSETS.mentorshipSession.src}
                    alt={VISUAL_ASSETS.mentorshipSession.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/85 via-[#172033]/25 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
                        Students &amp; Parents
                      </p>
                      <h3 className="text-xl font-bold text-white mt-0.5">
                        Public &amp; Learner Portal
                      </h3>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md text-white flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Personalized workspace for upcoming class schedules, enrolled schemes of work,
                    interactive homework submissions, learning resources, and approved monthly academic reports.
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={() => void handleGoogleSignIn('learner')}
                      disabled={signingIn}
                      className={ACCENT_BTN_CLASS}
                    >
                      <span>Enter Learner Portal</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Teacher Administration Portal Card */}
              <div className={`${NAVY_PANEL_CLASS} overflow-hidden flex flex-col`}>
                <div className={`relative h-48 sm:h-56 overflow-hidden bg-gradient-to-br ${VISUAL_ASSETS.educatorAnalytics.fallbackGradient}`}>
                  <img
                    src={VISUAL_ASSETS.educatorAnalytics.src}
                    alt={VISUAL_ASSETS.educatorAnalytics.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#172033] via-[#172033]/35 to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#DDD6FE]">
                        Instructors &amp; Owner
                      </p>
                      <h3 className="text-xl font-bold text-white mt-0.5">
                        Teacher Administration Portal
                      </h3>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#6D28D9]/80 text-white flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Authorized workspace for student management, curriculum templates, lesson planning,
                    live Miro activity capture, AI-assisted class documentation, and institution governance.
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={() => onChangeMode('teacher')}
                      className={PRIMARY_BTN_CLASS}
                    >
                      <span>Go to Teacher Sign-In</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Featured Course Tracks & Academic Pillars */}
        <section
          id="programs"
          className="scroll-mt-16 border-t border-[#6D28D9]/10 dark:border-white/10 bg-white/75 dark:bg-[#111629]/80 py-14 sm:py-16"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#F97316]">
                  Course Catalogue &amp; Schemes of Work
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172033] dark:text-white">
                  Structured Technology and Academic learning tracks
                </h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md">
                Enrollment automatically matches each student with level-appropriate schemes of work,
                topics, projects, and assessment milestones.
              </p>
            </div>

            {/* 4 Visual Category Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {FEATURED_TRACKS.map((track) => (
                <article
                  key={track.title}
                  className={`${CARD_CLASS} overflow-hidden flex flex-col group`}
                >
                  <div className={`relative h-40 overflow-hidden bg-gradient-to-br ${track.asset.fallbackGradient}`}>
                    <img
                      src={track.asset.src}
                      alt={track.asset.alt}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105 motion-reduce:transform-none"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col gap-2">
                    <p className={`text-[11px] font-semibold uppercase tracking-[0.1em] ${track.accent}`}>
                      {track.division}
                    </p>
                    <h3 className="text-base font-bold text-[#172033] dark:text-white">
                      {track.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {track.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            {/* 3 Workflow Pillars */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
              <div className={`${LAVENDER_PANEL_CLASS} p-6 space-y-2.5`}>
                <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#172033] text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shadow-xs">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#172033] dark:text-white">
                  Live Schedule &amp; Homework Flow
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Upcoming lessons, objectives, worksheets, and interactive assignment submissions
                  stay synchronized between student and instructor.
                </p>
              </div>
              <div className={`${CARD_CLASS} p-6 space-y-2.5`}>
                <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/15 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center">
                  <FileBarChart2 className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#172033] dark:text-white">
                  Approved Progress Reports
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Parents and learners view and download official PDF Monthly Academic Progress
                  Reports and instructor-approved class summaries.
                </p>
              </div>
              <div className={`${CARD_CLASS} p-6 space-y-2.5`}>
                <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#4C1D95] dark:text-[#DDD6FE] flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#172033] dark:text-white">
                  Private Family Access Control
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Every learner and parent only sees records belonging to their linked student
                  account or authorized children via verified security rules.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="bg-[#172033] text-slate-300 border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <ZetaHubLogo
              size="sm"
              variant="inverse"
              subtitle="Academic & Technology Management"
              customBrandName={platformSettings.platformName}
            />
            <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn('learner')}
                className="hover:text-white transition-colors inline-flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#F97316]" />
                Learner Portal
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('teacher')}
                className="hover:text-white transition-colors inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#C4B5FD]" />
                Teacher Portal
              </button>
              <span>{platformSettings.supportEmail}</span>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
