import { useEffect, useRef, useState } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  FileBarChart2,
  GraduationCap,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Menu,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  auth,
  createUserWithEmailAndPassword,
  googleProvider,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from '../lib/firebase';
import {
  acceptTeacherInviteAndCreateProfile,
  claimLearnerAccessCodeApi,
  registerLearnerAccount,
  submitLearnerLinkRequest,
  submitTeacherApplication,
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
  NONE_ADMIN_SCOPES,
  PlatformAccountStatus,
  PlatformRole,
  Subject,
  type AdminScopes,
  type PlatformSettings,
  type PlatformUser,
  type TeacherApplication,
  type TeacherInvite,
} from '../types/teaching';
import { HeroCinematicSlideshow } from './HeroCinematicSlideshow';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeToggle } from './ThemeToggle';
import { ZetaHubLogo } from './ZetaHubLogo';

export type EntryMode = 'public' | 'learner' | 'teacher' | 'apply-teacher' | 'admin' | 'owner';

export const PENDING_ACCESS_CODE_KEY = 'zetahub_pending_access_code';
export const PENDING_ACCESS_CODE_MSG_KEY = 'zetahub_pending_access_code_msg';

interface PortalEntryViewProps {
  mode: EntryMode;
  onChangeMode: (mode: EntryMode) => void;
  firebaseUser: User | null;
  platformUser: PlatformUser | null;
  pendingTeacherInvite: TeacherInvite | null;
  teacherApplication?: TeacherApplication | null;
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
  teacherApplication = null,
  platformSettings,
  onAuthResolved,
  onSignOut,
}: PortalEntryViewProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [providerSetupNeeded, setProviderSetupNeeded] = useState(false);
  const [copiedHost, setCopiedHost] = useState(false);

  // Email / Password auth state
  const [authSubMode, setAuthSubMode] = useState<'register' | 'signin' | 'reset'>('register');
  const [authFullName, setAuthFullName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [verifyCooldown, setVerifyCooldown] = useState(0);
  const [checkingVerify, setCheckingVerify] = useState(false);

  // Learner registration onboarding state
  const [learnerRole, setLearnerRole] = useState<PlatformRole.STUDENT | PlatformRole.PARENT>(
    PlatformRole.PARENT
  );
  const [displayName, setDisplayName] = useState(
    firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || ''
  );
  const [gradeOrRelation, setGradeOrRelation] = useState('');
  const [inviteCode, setInviteCode] = useState(() => {
    try {
      return typeof window !== 'undefined'
        ? sessionStorage.getItem(PENDING_ACCESS_CODE_KEY) || ''
        : '';
    } catch {
      return '';
    }
  });
  const [showPublicCodeBox, setShowPublicCodeBox] = useState(false);
  const [publicCodeInput, setPublicCodeInput] = useState('');
  const [requestedStudentName, setRequestedStudentName] = useState('');
  const [submittingOnboarding, setSubmittingOnboarding] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  // Teacher application form state
  const [appName, setAppName] = useState(
    firebaseUser?.displayName || firebaseUser?.email?.split('@')[0] || ''
  );
  const [appPhone, setAppPhone] = useState('');
  const [appSubjects, setAppSubjects] = useState<Subject[]>([Subject.TECHNOLOGY]);
  const [appQualifications, setAppQualifications] = useState('');
  const [appExperience, setAppExperience] = useState('');
  const [appPreferredGrades, setAppPreferredGrades] = useState('');
  const [submittingApplication, setSubmittingApplication] = useState(false);
  const [reapplyingTeacher, setReapplyingTeacher] = useState(false);

  const effectiveBrandName =
    platformSettings.platformName &&
    platformSettings.platformName !== 'YoungAndCode'
      ? platformSettings.platformName
      : 'ZetaHub Acad';

  useEffect(() => {
    if (firebaseUser) {
      if (!displayName) {
        setDisplayName(firebaseUser.displayName || firebaseUser.email?.split('@')[0] || '');
      }
      if (!appName) {
        setAppName(firebaseUser.displayName || firebaseUser.email?.split('@')[0] || '');
      }
    }
  }, [firebaseUser, displayName, appName]);

  useEffect(() => {
    if (verifyCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setVerifyCooldown((c) => (c <= 1 ? 0 : c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verifyCooldown]);

  useEffect(() => {
    setError(null);
    setInfoNotice(null);
    setProviderSetupNeeded(false);
    if (mode === 'teacher' || mode === 'admin' || mode === 'owner') {
      setAuthSubMode('signin');
    } else if (mode === 'learner' || mode === 'apply-teacher') {
      setAuthSubMode('register');
    }
  }, [mode]);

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

  const applyAuthError = (err: unknown, fallback: string) => {
    const code = (err as { code?: string })?.code ?? '';
    setUnauthorizedHost(null);
    setProviderSetupNeeded(false);

    if (code === 'auth/popup-closed-by-user') {
      setError('Sign-in popup was closed before completing authentication.');
    } else if (code === 'auth/popup-blocked') {
      setError('Sign-in popup was blocked by your browser. Allow popups and try again.');
    } else if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      setUnauthorizedHost(host);
      setError('This app domain is not yet allowlisted in Firebase Authentication.');
    } else if (code === 'auth/operation-not-allowed') {
      setProviderSetupNeeded(true);
      setError(
        'Email/Password sign-in is not yet enabled in Firebase Authentication. Enable it in Firebase Console or continue with Google.'
      );
    } else if (code === 'auth/email-already-in-use') {
      setError('An account with this email already exists. Switch to Sign In or reset your password.');
    } else if (code === 'auth/weak-password') {
      setError('Please choose a stronger password (at least 6 characters).');
    } else if (code === 'auth/invalid-email') {
      setError('Please enter a valid email address.');
    } else if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      setError('Incorrect email or password. Please check your credentials or use Forgot Password.');
    } else if (code === 'auth/too-many-requests') {
      setError('Too many sign-in attempts. Please wait a few moments before trying again.');
    } else {
      setError(err instanceof Error ? err.message : fallback);
    }
  };

  const handleGoogleSignIn = async (targetMode: EntryMode) => {
    setError(null);
    setInfoNotice(null);
    setUnauthorizedHost(null);
    setProviderSetupNeeded(false);
    setCopiedHost(false);
    setMobileMenuOpen(false);
    onChangeMode(targetMode);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      applyAuthError(err, 'Unable to sign in with Google.');
      if (typeof window !== 'undefined' && window.scrollY > 120) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent, targetMode: EntryMode) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    const trimmedName = authFullName.trim();
    const trimmedEmail = authEmail.trim().toLowerCase();
    if (!trimmedName) {
      setError('Please enter your full name.');
      return;
    }
    if (!trimmedEmail || !authPassword) {
      setError('Email and password are required.');
      return;
    }
    if (authPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    const trimmedCode = inviteCode.trim().toUpperCase();
    if (trimmedCode) {
      try {
        sessionStorage.setItem(PENDING_ACCESS_CODE_KEY, trimmedCode);
      } catch {
        // Ignore storage errors
      }
    }

    setSigningIn(true);
    onChangeMode(targetMode);
    try {
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, authPassword);
      await updateProfile(cred.user, { displayName: trimmedName }).catch(() => undefined);
      setDisplayName(trimmedName);
      setAppName(trimmedName);
      await sendEmailVerification(cred.user).catch(() => undefined);
      setVerifyCooldown(60);
    } catch (err) {
      applyAuthError(err, 'Unable to create your account.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent, targetMode: EntryMode) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    const trimmedEmail = authEmail.trim().toLowerCase();
    if (!trimmedEmail || !authPassword) {
      setError('Enter both your email and password.');
      return;
    }

    const trimmedCode = inviteCode.trim().toUpperCase();
    if (trimmedCode && targetMode === 'learner') {
      try {
        sessionStorage.setItem(PENDING_ACCESS_CODE_KEY, trimmedCode);
      } catch {
        // Ignore storage errors
      }
    }

    setSigningIn(true);
    onChangeMode(targetMode);
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, authPassword);
    } catch (err) {
      applyAuthError(err, 'Unable to sign in.');
    } finally {
      setSigningIn(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);
    const trimmedEmail = authEmail.trim().toLowerCase();
    if (!trimmedEmail) {
      setError('Enter your email address to receive a password reset link.');
      return;
    }
    setSigningIn(true);
    try {
      await sendPasswordResetEmail(auth, trimmedEmail);
      setInfoNotice(
        `Password reset email sent to ${trimmedEmail}. Check your inbox (and spam folder) and follow the link.`
      );
      setAuthSubMode('signin');
    } catch (err) {
      applyAuthError(err, 'Unable to send password reset email.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!firebaseUser) return;
    setError(null);
    setInfoNotice(null);
    setCheckingVerify(true);
    try {
      await reload(firebaseUser);
      if (auth.currentUser) {
        await auth.currentUser.getIdToken(true);
      }
      if (auth.currentUser?.emailVerified) {
        await onAuthResolved();
      } else {
        setError(
          'Your email address is not verified yet. Open the verification link sent to your inbox, then click Continue again.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to refresh verification status.');
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleResendVerification = async () => {
    if (!firebaseUser || verifyCooldown > 0) return;
    setError(null);
    setInfoNotice(null);
    try {
      await sendEmailVerification(firebaseUser);
      setVerifyCooldown(60);
      setInfoNotice(`Verification email resent to ${firebaseUser.email}.`);
    } catch (err) {
      applyAuthError(err, 'Unable to resend verification email.');
    }
  };

  const handleSubmitTeacherApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    setInfoNotice(null);
    setSubmittingApplication(true);
    try {
      await submitTeacherApplication({
        user: firebaseUser,
        displayName: appName,
        phone: appPhone,
        subjects: appSubjects,
        qualifications: appQualifications,
        experienceSummary: appExperience,
        preferredGrades: appPreferredGrades,
      });
      setReapplyingTeacher(false);
      setInfoNotice('Your teacher application has been submitted for review.');
      await onAuthResolved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit teacher application.');
    } finally {
      setSubmittingApplication(false);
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

    const trimmedCode = inviteCode.trim().toUpperCase();
    if (platformSettings.registrationMode === 'invite_only' && !trimmedCode) {
      setError(
        'Open learner registration is currently invite-only. Enter a learner access code provided by your administrator.'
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

      // Clear pre-auth pending code before registering so App.tsx auto-claim does not double-fire
      try {
        sessionStorage.removeItem(PENDING_ACCESS_CODE_KEY);
      } catch {
        // Ignore storage errors
      }

      await registerLearnerAccount(
        firebaseUser,
        learnerRole,
        effectiveName,
        gradeOrRelation.trim() || undefined
      );

      if (trimmedCode) {
        try {
          const claimed = await claimLearnerAccessCodeApi(firebaseUser, trimmedCode);
          try {
            sessionStorage.setItem(
              PENDING_ACCESS_CODE_MSG_KEY,
              JSON.stringify({
                type: 'success',
                text: `Linked to ${claimed.studentName} using access code ${claimed.maskedCode}.`,
              })
            );
          } catch {
            // Ignore storage errors
          }
        } catch (claimErr) {
          const msg =
            claimErr instanceof Error
              ? claimErr.message
              : 'Account created, but the learner access code could not be claimed.';
          try {
            sessionStorage.setItem(
              PENDING_ACCESS_CODE_MSG_KEY,
              JSON.stringify({ type: 'error', text: msg })
            );
          } catch {
            // Ignore storage errors
          }
          setError(msg);
        }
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

  const handleSignInWithAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = publicCodeInput.trim().toUpperCase();
    if (!cleaned) {
      setError('Enter your ZetaHub Acad learner access code (e.g., ZHA-XXXX-XXXX-XXXX) to continue.');
      return;
    }
    try {
      sessionStorage.setItem(PENDING_ACCESS_CODE_KEY, cleaned);
    } catch {
      // Ignore storage errors
    }
    setInviteCode(cleaned);
    onChangeMode('learner');
  };

  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${encodeURIComponent(
    firebaseConfig.projectId
  )}/authentication/settings`;
  const firebaseAuthProvidersUrl = `https://console.firebase.google.com/project/${encodeURIComponent(
    firebaseConfig.projectId
  )}/authentication/providers`;

  const renderDomainErrorBox = () => {
    if (!error && !infoNotice) return null;
    return (
      <div className="mb-5 space-y-2.5">
        {infoNotice && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-200 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="font-medium">{infoNotice}</p>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-sm text-rose-700 dark:text-rose-200 space-y-2.5"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="font-medium">{error}</p>
            </div>
            {providerSetupNeeded && (
              <div className="text-xs text-rose-800 dark:text-rose-200 space-y-1.5 pt-1 border-t border-rose-200/70 dark:border-rose-900/50">
                <p>
                  Enable <span className="font-semibold">Email/Password</span> under{' '}
                  <span className="font-semibold">
                    Firebase Console → Authentication → Sign-in method
                  </span>
                  :
                </p>
                <a
                  href={firebaseAuthProvidersUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                >
                  Open Firebase Sign-in Providers
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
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
        )}
      </div>
    );
  };

  // --- Signed-in edge states ---
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-3.5 sm:p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-md w-full overflow-hidden`}>
          <div className="px-5 py-4 sm:px-7 sm:py-5 bg-gradient-to-r from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5 text-[#FDBA74]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold">Verify Your Email Address</h1>
                <p className="text-xs text-[#DDD6FE] truncate">{effectiveBrandName}</p>
              </div>
            </div>
            <ThemeToggle variant="compact" />
          </div>

          <div className="p-5 sm:p-7 space-y-5">
            {renderDomainErrorBox()}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              We sent a verification link to{' '}
              <span className="font-semibold text-[#172033] dark:text-white">
                {firebaseUser.email}
              </span>
              . Click the link in your email to verify your address before unlocking your{' '}
              {effectiveBrandName} account.
            </p>
            <div className={`${LAVENDER_PANEL_CLASS} p-3.5 text-xs text-slate-600 dark:text-slate-300`}>
              Tip: Check your spam or promotions folder if you don&apos;t see the email within a minute.
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => void handleCheckVerification()}
                disabled={checkingVerify}
                className={`w-full ${PRIMARY_BTN_CLASS}`}
              >
                <RefreshCw className={`w-4 h-4 ${checkingVerify ? 'animate-spin' : ''}`} />
                {checkingVerify ? 'Checking Verification...' : "I've Verified — Continue"}
              </button>
              <button
                type="button"
                onClick={() => void handleResendVerification()}
                disabled={verifyCooldown > 0}
                className={`w-full ${SECONDARY_BTN_CLASS}`}
              >
                <Mail className="w-4 h-4" />
                {verifyCooldown > 0
                  ? `Resend Email in ${verifyCooldown}s`
                  : 'Resend Verification Email'}
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors"
              >
                Sign Out &amp; Use Another Email
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && platformUser?.status === PlatformAccountStatus.SUSPENDED) {
    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-3.5 sm:p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-md w-full p-5 sm:p-8 text-center space-y-4`}>
          <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-[#172033] dark:text-white">
            Account Suspended
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Access for <span className="font-semibold break-all">{firebaseUser.email}</span> is currently
            paused by the platform owner. Contact{' '}
            <span className="font-semibold break-all">{platformSettings.supportEmail}</span> for assistance.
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
    const isInvitedAdmin = pendingTeacherInvite.inviteRole === PlatformRole.ADMIN;
    const scopes: AdminScopes = pendingTeacherInvite.adminScopes ?? NONE_ADMIN_SCOPES;
    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-3.5 sm:p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-lg w-full overflow-hidden`}>
          <div className="px-5 py-4 sm:px-7 sm:py-5 bg-gradient-to-r from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5 text-[#FDBA74]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold">
                  {isInvitedAdmin ? 'Administrator Invitation Ready' : 'Teacher Invitation Ready'}
                </h1>
                <p className="text-xs text-[#DDD6FE] truncate">{effectiveBrandName}</p>
              </div>
            </div>
            <ThemeToggle variant="compact" />
          </div>
          <div className="p-5 sm:p-7 space-y-5">
            {renderDomainErrorBox()}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Welcome, <span className="font-semibold text-[#172033] dark:text-white">{pendingTeacherInvite.displayName}</span>.
              Your email (<span className="font-mono text-xs break-all">{firebaseUser.email}</span>) has been
              authorized for the{' '}
              {isInvitedAdmin ? 'ZetaHub Acad Administration Portal' : 'Teacher Administration Portal'}.
            </p>
            <div className={`${LAVENDER_PANEL_CLASS} p-4 space-y-2 text-xs text-slate-700 dark:text-slate-200`}>
              <p className="font-semibold text-[#4C1D95] dark:text-[#DDD6FE]">
                {isInvitedAdmin ? 'Assigned Administrative Scopes' : 'Assigned Capabilities'}
              </p>
              {isInvitedAdmin ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <span>Access Codes: {scopes.canManageAccessCodes ? 'Granted' : 'Restricted'}</span>
                  <span>Students: {scopes.canManageStudents ? 'Granted' : 'Restricted'}</span>
                  <span>Courses: {scopes.canManageCourses ? 'Granted' : 'Restricted'}</span>
                  <span>Link Requests: {scopes.canManageLinkRequests ? 'Granted' : 'Restricted'}</span>
                  <span>Pricing: {scopes.canManagePricing ? 'Granted' : 'Restricted'}</span>
                  <span>Payments: {scopes.canManagePayments ? 'Granted' : 'Restricted'}</span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  <span>Students: {pendingTeacherInvite.permissions.canManageStudents ? 'Enabled' : 'Restricted'}</span>
                  <span>Lesson Plans: {pendingTeacherInvite.permissions.canManageLessonPlans ? 'Enabled' : 'Restricted'}</span>
                  <span>Class Records: {pendingTeacherInvite.permissions.canManageClassReports ? 'Enabled' : 'Restricted'}</span>
                  <span>AI Reports: {pendingTeacherInvite.permissions.canUseAiReports ? 'Enabled' : 'Restricted'}</span>
                  <span>Homework: {pendingTeacherInvite.permissions.canManageHomework ? 'Enabled' : 'Restricted'}</span>
                  <span>Monthly Reports: {pendingTeacherInvite.permissions.canManageMonthlyReports ? 'Enabled' : 'Restricted'}</span>
                </div>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => void handleAcceptTeacherInvite()}
                disabled={submittingOnboarding}
                className={`flex-1 ${PRIMARY_BTN_CLASS}`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {submittingOnboarding
                  ? 'Activating...'
                  : isInvitedAdmin
                    ? 'Activate Admin Workspace'
                    : 'Activate Teacher Workspace'}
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

  // --- Signed-in Teacher Application Portal (Verified, No Active Staff Profile Yet) ---
  if (firebaseUser && !platformUser && mode === 'apply-teacher') {
    const showPending = teacherApplication?.status === 'pending' && !reapplyingTeacher;
    const showApproved = teacherApplication?.status === 'approved' && !reapplyingTeacher;
    const showRejected = teacherApplication?.status === 'rejected' && !reapplyingTeacher;

    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-3.5 sm:p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-xl w-full overflow-hidden`}>
          <div className="px-5 py-4 sm:px-7 sm:py-5 bg-gradient-to-r from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <Briefcase className="w-5 h-5 text-[#FDBA74]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold">Instructor Application Portal</h1>
                <p className="text-xs text-[#DDD6FE] truncate">{firebaseUser.email}</p>
              </div>
            </div>
            <ThemeToggle variant="compact" />
          </div>

          <div className="p-5 sm:p-7 space-y-5">
            {renderDomainErrorBox()}

            {showPending && teacherApplication && (
              <div className="space-y-4">
                <div className={`${LAVENDER_PANEL_CLASS} p-5 space-y-2.5`}>
                  <div className="flex items-center gap-2 text-[#6D28D9] dark:text-[#C4B5FD]">
                    <Clock className="w-5 h-5 shrink-0" />
                    <h2 className="text-base font-bold text-[#172033] dark:text-white">
                      Teacher Application Pending Review
                    </h2>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Thank you, <span className="font-semibold">{teacherApplication.displayName}</span>.
                    Your application has been sent to the Platform Owner and authorized Administrators.
                    Once approved, your Teacher workspace invitation will unlock here automatically.
                  </p>
                  <div className="text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-[#6D28D9]/15 dark:border-white/10 space-y-1">
                    <p>
                      <span className="font-semibold">Subjects:</span>{' '}
                      {teacherApplication.subjects.join(', ')}
                    </p>
                    <p>
                      <span className="font-semibold">Qualifications:</span>{' '}
                      {teacherApplication.qualifications}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => void onAuthResolved()}
                    className={`flex-1 ${PRIMARY_BTN_CLASS}`}
                  >
                    <RefreshCw className="w-4 h-4" />
                    Refresh Application Status
                  </button>
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className={SECONDARY_BTN_CLASS}
                  >
                    <LogOut className="w-4 h-4" />
                    Sign Out
                  </button>
                </div>
              </div>
            )}

            {showApproved && (
              <div className="space-y-4">
                <div className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-5 h-5" />
                    <h2 className="text-base font-bold">Application Approved!</h2>
                  </div>
                  <p className="text-sm text-emerald-800 dark:text-emerald-200">
                    Your teacher invitation has been created. Refresh your session to activate your Teacher Portal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onAuthResolved()}
                  className={`w-full ${PRIMARY_BTN_CLASS}`}
                >
                  <RefreshCw className="w-4 h-4" />
                  Continue to Teacher Activation
                </button>
              </div>
            )}

            {showRejected && teacherApplication && (
              <div className="space-y-4">
                <div className="p-5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 space-y-2">
                  <h2 className="text-base font-bold text-rose-800 dark:text-rose-200">
                    Previous Application Declined
                  </h2>
                  <p className="text-sm text-rose-700 dark:text-rose-300">
                    {teacherApplication.reviewNote ||
                      'Your instructor application was declined by an administrator.'}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => setReapplyingTeacher(true)}
                    className={`flex-1 ${PRIMARY_BTN_CLASS}`}
                  >
                    Submit Updated Application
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
            )}

            {!showPending && !showApproved && !showRejected && (
              <form onSubmit={handleSubmitTeacherApplication} className="space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Apply to teach on {effectiveBrandName}. Teacher accounts remain protected and are activated only after Owner or authorized Admin review.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={appName}
                      onChange={(e) => setAppName(e.target.value)}
                      placeholder="Your full name"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Phone Number (optional)
                    </label>
                    <input
                      type="tel"
                      value={appPhone}
                      onChange={(e) => setAppPhone(e.target.value)}
                      placeholder="+234..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Teaching Subject Division(s) *
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {[Subject.MATHEMATICS, Subject.TECHNOLOGY].map((subj) => {
                      const checked = appSubjects.includes(subj);
                      return (
                        <label
                          key={subj}
                          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 border-[#6D28D9] text-[#4C1D95] dark:text-[#DDD6FE]'
                              : 'bg-[#F8F7FC] dark:bg-[#0F1526] border-[#172033]/10 dark:border-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAppSubjects((prev) =>
                                prev.includes(subj)
                                  ? prev.length > 1
                                    ? prev.filter((s) => s !== subj)
                                    : prev
                                  : [...prev, subj]
                              )
                            }
                            className="rounded border-slate-300 text-[#6D28D9]"
                          />
                          <span>{subj}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Qualifications &amp; Certifications *
                    </label>
                    <input
                      type="text"
                      required
                      value={appQualifications}
                      onChange={(e) => setAppQualifications(e.target.value)}
                      placeholder="e.g., B.Sc Computer Science, TRCN"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Preferred Grades / Skill Levels
                    </label>
                    <input
                      type="text"
                      value={appPreferredGrades}
                      onChange={(e) => setAppPreferredGrades(e.target.value)}
                      placeholder="e.g., Primary 4-6, Python Beginners"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Teaching Experience Summary *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={appExperience}
                    onChange={(e) => setAppExperience(e.target.value)}
                    placeholder="Briefly describe your teaching background, tools, and age groups taught..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={submittingApplication}
                    className={`flex-1 ${ACCENT_BTN_CLASS}`}
                  >
                    {submittingApplication ? 'Submitting...' : 'Submit Teacher Application'}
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
            )}
          </div>
        </div>
      </div>
    );
  }

  if (
    firebaseUser &&
    !platformUser &&
    (mode === 'teacher' || mode === 'admin' || mode === 'owner')
  ) {
    if (mode === 'teacher' && teacherApplication?.status === 'pending') {
      return (
        <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-6">
          <div className={`${ELEVATED_CARD_CLASS} max-w-md w-full p-8 space-y-5`}>
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <ThemeToggle variant="compact" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-[#172033] dark:text-white">
                Teacher Application Pending Review
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Your application for <span className="font-semibold">{firebaseUser.email}</span> is
                currently under review. Teacher Portal access unlocks once an administrator approves your application.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => onChangeMode('apply-teacher')}
                className={`w-full ${PRIMARY_BTN_CLASS}`}
              >
                <Briefcase className="w-4 h-4" />
                View Application Status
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

    const gateHeading =
      mode === 'owner'
        ? 'Platform Owner Authorization Required'
        : mode === 'admin'
          ? 'Administrator Authorization Required'
          : 'Teacher Authorization Required';
    const gateMessage =
      mode === 'owner'
        ? 'does not hold Platform Owner privileges. Only authorized Owner accounts can open the Owner Governance Console.'
        : mode === 'admin'
          ? 'does not have an active Administrator invitation yet. Ask the Platform Owner to invite your email with Admin scopes.'
          : 'does not have an active teacher invitation yet. Apply as an instructor for review, or continue as a student or parent in the Learner Portal.';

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
              {gateHeading}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              <span className="font-semibold">{firebaseUser.email}</span> {gateMessage}
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            {mode === 'teacher' && (
              <button
                type="button"
                onClick={() => onChangeMode('apply-teacher')}
                className={`w-full ${ACCENT_BTN_CLASS}`}
              >
                <Briefcase className="w-4 h-4" />
                Apply as an Instructor
              </button>
            )}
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
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-3.5 sm:p-6">
        <div className={`${ELEVATED_CARD_CLASS} max-w-xl w-full overflow-hidden`}>
          <div className="px-5 py-4 sm:px-7 sm:py-5 bg-gradient-to-r from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5 text-[#FDBA74]" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg font-bold">Complete Learner Portal Setup</h1>
                <p className="text-xs text-[#DDD6FE] truncate">{firebaseUser.email}</p>
              </div>
            </div>
            <ThemeToggle variant="compact" />
          </div>

          <form onSubmit={handleCompleteLearnerRegistration} className="p-5 sm:p-7 space-y-5">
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
                    Add children, enrol in programmes &amp; track progress immediately
                  </p>
                </button>
              </div>
            </div>

            {learnerRole === PlatformRole.PARENT && (
              <div className="p-3.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-800 dark:text-emerald-200">
                Parents unlock the Parent Dashboard immediately after setup—no Owner approval or payment required to browse courses or add new child profiles.
              </div>
            )}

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
                  Link to an Existing Student Profile {platformSettings.registrationMode === 'invite_only' ? '(Required)' : '(Optional)'}
                </p>
              </div>
              <div>
                <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                  Learner Access Code (from your administrator or parent)
                </label>
                <input
                  type="text"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="e.g., ZHA-XXXX-XXXX-XXXX"
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
              </div>
              {platformSettings.registrationMode !== 'invite_only' && !inviteCode.trim() && (
                <div>
                  <label className="block text-xs text-slate-600 dark:text-slate-300 mb-1">
                    Or request staff verification for an existing student (leave blank to add a new child inside your dashboard)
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

  // --- Focused Parent / Student Self-Registration & Teacher Application Sign-In ---
  if (!firebaseUser && (mode === 'learner' || mode === 'apply-teacher')) {
    const isTeacherApply = mode === 'apply-teacher';
    const portalSubtitle = isTeacherApply
      ? 'Instructor Application'
      : 'Parent & Student Portal';
    const heading = isTeacherApply
      ? authSubMode === 'register'
        ? 'Apply to Teach at ZetaHub Acad'
        : authSubMode === 'reset'
          ? 'Reset Your Password'
          : 'Applicant Sign-In'
      : authSubMode === 'register'
        ? 'Create Your Parent or Student Account'
        : authSubMode === 'reset'
          ? 'Reset Your Password'
          : 'Sign In to Learner Portal';

    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] relative overflow-hidden flex flex-col items-center justify-center p-3.5 sm:p-6 transition-colors">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-28 w-96 h-96 rounded-full bg-[#6D28D9]/15 dark:bg-[#6D28D9]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -right-28 w-96 h-96 rounded-full bg-[#F97316]/12 dark:bg-[#F97316]/10 blur-3xl"
        />

        <div className="w-full max-w-md flex items-center justify-between mb-3.5 relative z-10 gap-2">
          <button
            type="button"
            onClick={() => onChangeMode('public')}
            className="min-h-[44px] px-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#6D28D9] dark:hover:text-white transition-colors"
          >
            ← Back to {effectiveBrandName} Home
          </button>
          <ThemeToggle variant="compact" />
        </div>

        <div className={`relative z-10 w-full max-w-md ${ELEVATED_CARD_CLASS} overflow-hidden`}>
          <div className="px-5 py-4 sm:px-7 sm:py-5 bg-gradient-to-br from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white">
            <ZetaHubLogo
              size="lg"
              variant="inverse"
              subtitle={portalSubtitle}
              customBrandName={platformSettings.platformName}
            />
          </div>

          <div className="p-5 sm:p-7 space-y-5">
            <div className="space-y-1">
              <h1 className="text-xl font-bold text-[#172033] dark:text-white tracking-tight">
                {heading}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {isTeacherApply
                  ? 'Verify your email first, then submit your teaching qualifications for administrator review.'
                  : 'Parents access the dashboard immediately after email verification. Students can claim a parent or school access code.'}
              </p>
            </div>

            {authSubMode !== 'reset' && (
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F8F7FC] dark:bg-[#0F1526] border border-[#6D28D9]/12 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setAuthSubMode('register');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                    authSubMode === 'register'
                      ? 'bg-[#6D28D9] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#172033] dark:hover:text-white'
                  }`}
                >
                  {isTeacherApply ? 'New Applicant' : 'Register'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setAuthSubMode('signin');
                  }}
                  className={`py-2 text-xs font-semibold rounded-lg transition-all ${
                    authSubMode === 'signin'
                      ? 'bg-[#6D28D9] text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#172033] dark:hover:text-white'
                  }`}
                >
                  Sign In
                </button>
              </div>
            )}

            {renderDomainErrorBox()}

            {authSubMode === 'register' && (
              <form
                onSubmit={(e) => void handleEmailRegister(e, mode)}
                className="space-y-3.5"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    placeholder="e.g., Amina Bello"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Password * (min 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Create a secure password"
                    className={INPUT_CLASS}
                  />
                </div>
                {!isTeacherApply && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Learner Access Code (optional)
                    </label>
                    <input
                      type="text"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                      placeholder="ZHA-XXXX-XXXX-XXXX"
                      className={`${INPUT_CLASS} font-mono uppercase`}
                    />
                  </div>
                )}
                <button
                  type="submit"
                  disabled={signingIn}
                  className={`w-full ${ACCENT_BTN_CLASS} py-2.5`}
                >
                  <span>
                    {signingIn
                      ? 'Creating Account...'
                      : isTeacherApply
                        ? 'Create Applicant Account'
                        : 'Create Account & Verify Email'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            )}

            {authSubMode === 'signin' && (
              <form
                onSubmit={(e) => void handleEmailSignIn(e, mode)}
                className="space-y-3.5"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Password *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setAuthSubMode('reset');
                      }}
                      className="text-[11px] font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={INPUT_CLASS}
                  />
                </div>
                <button
                  type="submit"
                  disabled={signingIn}
                  className={`w-full ${PRIMARY_BTN_CLASS} py-2.5`}
                >
                  <Lock className="w-4 h-4" />
                  <span>{signingIn ? 'Signing in...' : 'Sign In with Email'}</span>
                </button>
              </form>
            )}

            {authSubMode === 'reset' && (
              <form onSubmit={(e) => void handlePasswordReset(e)} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Account Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="you@example.com"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={signingIn}
                    className={`flex-1 ${PRIMARY_BTN_CLASS}`}
                  >
                    <Mail className="w-4 h-4" />
                    {signingIn ? 'Sending...' : 'Send Reset Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthSubMode('signin')}
                    className={SECONDARY_BTN_CLASS}
                  >
                    Back
                  </button>
                </div>
              </form>
            )}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
              <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Or
              </span>
              <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleSignIn(mode)}
              disabled={signingIn}
              className={`w-full ${SECONDARY_BTN_CLASS} py-2.5`}
            >
              <span>{signingIn ? 'Connecting...' : 'Continue with Google'}</span>
            </button>

            <div className="pt-3 border-t border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-slate-400">
                {isTeacherApply ? 'Already an approved instructor?' : 'Applying to teach?'}
              </span>
              <button
                type="button"
                onClick={() => onChangeMode(isTeacherApply ? 'teacher' : 'apply-teacher')}
                className="font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
              >
                {isTeacherApply ? 'Teacher Sign-In →' : 'Apply as Teacher →'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- Focused Restricted Login Gate (Teacher / Admin / Owner — Sign-In Only, Never Public Sign-Up) ---
  if (mode === 'teacher' || mode === 'admin' || mode === 'owner') {
    const isOwnerGate = mode === 'owner';
    const isAdminGate = mode === 'admin';
    const portalSubtitle = isOwnerGate
      ? 'Owner Governance Console'
      : isAdminGate
        ? 'Platform Administration Console'
        : 'Teacher Administration Portal';
    const gateHeading = isOwnerGate
      ? 'Platform Owner Sign-In'
      : isAdminGate
        ? 'Administrator Sign-In'
        : 'Instructor & Staff Sign-In';
    const gateDescription = isOwnerGate
      ? 'Restricted to the Platform Owner. Manage governance, gateway credentials, staff role promotions, and audit trails.'
      : isAdminGate
        ? 'Restricted to authorized ZetaHub Acad Administrators with assigned scopes for access codes, students, courses, and payments.'
        : 'Access student management, lesson plans, live activity capture, AI reports, homework grading, and monthly progress reports.';

    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] relative overflow-hidden flex flex-col items-center justify-center p-3.5 sm:p-6 transition-colors">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-28 w-96 h-96 rounded-full bg-[#6D28D9]/15 dark:bg-[#6D28D9]/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-28 -right-28 w-96 h-96 rounded-full bg-[#F97316]/12 dark:bg-[#F97316]/10 blur-3xl"
        />

        <div className="w-full max-w-md flex items-center justify-between mb-3.5 relative z-10 gap-2">
          <button
            type="button"
            onClick={() => onChangeMode('public')}
            className="min-h-[44px] px-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#6D28D9] dark:hover:text-white transition-colors"
          >
            ← Back to {effectiveBrandName} Home
          </button>
          <ThemeToggle variant="compact" />
        </div>

        <div className={`relative z-10 w-full max-w-md ${ELEVATED_CARD_CLASS} overflow-hidden`}>
          <div className="px-5 py-4 sm:px-8 sm:py-6 bg-gradient-to-br from-[#172033] via-[#4C1D95] to-[#6D28D9] text-white">
            <ZetaHubLogo
              size="lg"
              variant="inverse"
              subtitle={portalSubtitle}
              customBrandName={platformSettings.platformName}
            />
          </div>

          <div className="p-5 sm:p-8 space-y-5">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#172033] dark:text-white tracking-tight mb-2">
                {gateHeading}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {gateDescription}
              </p>
            </div>

            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 text-xs">
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/15 text-[#4C1D95] dark:text-[#DDD6FE]">
                <Users className="w-4 h-4 shrink-0" />
                <span className="font-semibold">Student Roster</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/15 text-[#C2410C] dark:text-[#FDBA74]">
                <KeyRound className="w-4 h-4 shrink-0" />
                <span className="font-semibold">Role-Scoped RBAC</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F8F7FC] dark:bg-[#171E35] text-[#172033] dark:text-slate-200 border border-[#6D28D9]/10 dark:border-white/10">
                <ClipboardCheck className="w-4 h-4 shrink-0 text-[#6D28D9] dark:text-[#C4B5FD]" />
                <span className="font-semibold">Academic Ops</span>
              </div>
              <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F8F7FC] dark:bg-[#171E35] text-[#172033] dark:text-slate-200 border border-[#F97316]/15 dark:border-white/10">
                <Sparkles className="w-4 h-4 shrink-0 text-[#F97316] dark:text-[#FB923C]" />
                <span className="font-semibold">Verified Audit</span>
              </div>
            </div>

            {renderDomainErrorBox()}

            {authSubMode === 'reset' ? (
              <form onSubmit={(e) => void handlePasswordReset(e)} className="space-y-3">
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Staff email address"
                  className={INPUT_CLASS}
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={signingIn}
                    className={`flex-1 ${PRIMARY_BTN_CLASS}`}
                  >
                    <Mail className="w-4 h-4" />
                    Send Reset Link
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthSubMode('signin')}
                    className={SECONDARY_BTN_CLASS}
                  >
                    Back
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={(e) => void handleEmailSignIn(e, mode)}
                className="space-y-3"
              >
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Authorized email address"
                  className={INPUT_CLASS}
                />
                <div>
                  <input
                    type="password"
                    required
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Password"
                    className={INPUT_CLASS}
                  />
                  <div className="mt-1 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setAuthSubMode('reset');
                      }}
                      className="text-[11px] font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={signingIn}
                  className={`w-full ${PRIMARY_BTN_CLASS} py-2.5`}
                >
                  <Lock className="w-4 h-4" />
                  {signingIn ? 'Signing in...' : 'Sign In with Email'}
                </button>
              </form>
            )}

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
              <span className="mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Or
              </span>
              <div className="flex-grow border-t border-slate-200 dark:border-white/10" />
            </div>

            <button
              type="button"
              onClick={() => void handleGoogleSignIn(mode)}
              disabled={signingIn}
              className={`w-full ${SECONDARY_BTN_CLASS} py-2.5`}
            >
              {signingIn
                ? 'Signing in...'
                : isOwnerGate
                  ? 'Sign in to Owner Console with Google'
                  : isAdminGate
                    ? 'Sign in to Admin Console with Google'
                    : 'Sign in to Staff Portal with Google'}
            </button>

            <div className="pt-4 border-t border-[#6D28D9]/10 dark:border-white/10 space-y-2 text-xs">
              {mode === 'teacher' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">New instructor?</span>
                  <button
                    type="button"
                    onClick={() => onChangeMode('apply-teacher')}
                    className="font-semibold text-[#F97316] dark:text-[#FDBA74] hover:underline"
                  >
                    Apply to Teach →
                  </button>
                </div>
              )}
              {mode === 'teacher' ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Platform administrator?</span>
                  <button
                    type="button"
                    onClick={() => onChangeMode('admin')}
                    className="font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                  >
                    Open Admin Console →
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Teaching instructor?</span>
                  <button
                    type="button"
                    onClick={() => onChangeMode('teacher')}
                    className="font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                  >
                    Open Teacher Portal →
                  </button>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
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
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <a
            href="#/"
            onClick={handleNavigateHome}
            aria-label="ZetaHub Acad Home"
            className="min-w-0 rounded-xl transition-opacity hover:opacity-90"
          >
            <ZetaHubLogo
              size="sm"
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
            <span className="hidden sm:inline-flex">
              <PWAInstallButton variant="header" />
            </span>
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
              onClick={() => {
                setMobileMenuOpen(false);
                onChangeMode('learner');
              }}
              className="hidden min-[380px]:inline-flex items-center justify-center min-h-[44px] sm:min-h-[40px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl shadow-sm shadow-[#6D28D9]/25 transition-all whitespace-nowrap shrink-0"
            >
              Learner Portal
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
            className="md:hidden max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-t border-[#6D28D9]/10 dark:border-white/10 bg-white dark:bg-[#14192B] px-3.5 py-3.5 space-y-2.5 shadow-xl"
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
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 pt-1">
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
                onClick={() => {
                  setMobileMenuOpen(false);
                  onChangeMode('learner');
                }}
                className="min-h-[44px] px-3 py-2.5 text-sm font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors text-center"
              >
                Learner Portal
              </button>
            </div>
            <PWAInstallButton
              variant="mobile-menu"
              onAction={() => setMobileMenuOpen(false)}
            />
          </nav>
        )}
      </header>

      {/* Main Public Showcase */}
      <main className="relative z-0 flex-1">
        {/* Cinematic Product Presentation Hero Section */}
        <HeroCinematicSlideshow>
          <div className="space-y-5 sm:space-y-6">
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <ZetaHubLogo
                size="sm"
                variant="inverse"
                showIcon={false}
                customBrandName={platformSettings.platformName}
              />
              <span className="text-[11px] sm:text-xs font-semibold tracking-[0.14em] uppercase text-[#FDBA74]">
                Academic Management
              </span>
            </div>

            <h1 className="text-[1.75rem] min-[375px]:text-3xl sm:text-4xl lg:text-[2.85rem] xl:text-[3.1rem] font-bold tracking-tight text-white leading-[1.1] sm:leading-[1.08] text-balance">
              One Platform.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#F3E8FF] to-[#FDBA74]">
                Smarter Academic Management.
              </span>
            </h1>

            <p className="text-[15px] sm:text-[17px] text-slate-200/95 leading-relaxed">
              Manage learning, track student progress, coordinate teaching and bring your entire
              academic workflow together with ZetaHub Acad.
            </p>

            {renderDomainErrorBox()}

            <div className="flex flex-col min-[380px]:flex-row flex-wrap items-stretch min-[380px]:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onChangeMode('learner')}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 sm:px-6 py-3 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] active:bg-[#C2410C] rounded-xl shadow-lg shadow-black/30 transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:whitespace-nowrap sm:shrink-0"
              >
                <span>Get Started</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  document.getElementById('portals')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 sm:px-6 py-3 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/25 backdrop-blur-md rounded-xl transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:whitespace-nowrap sm:shrink-0"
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
                className="inline-flex items-center min-h-[36px] font-semibold text-[#FDBA74] hover:text-white underline-offset-4 hover:underline transition-colors"
              >
                Sign in to Teacher Portal →
              </button>
            </p>
          </div>
        </HeroCinematicSlideshow>

        {/* Dedicated Portals Section with Real Photography */}
        <section
          id="portals"
          className="scroll-mt-16 py-10 sm:py-16"
        >
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 space-y-6 sm:space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6D28D9] dark:text-[#C4B5FD]">
                Role-Scoped Access
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172033] dark:text-white">
                Two dedicated experiences, one synchronized platform
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              {/* Public & Learner Portal Card */}
              <div className={`${ELEVATED_CARD_CLASS} overflow-hidden flex flex-col`}>
                <div className={`relative h-44 sm:h-56 overflow-hidden bg-gradient-to-br ${VISUAL_ASSETS.mentorshipSession.fallbackGradient}`}>
                  <img
                    src={VISUAL_ASSETS.mentorshipSession.src}
                    alt={VISUAL_ASSETS.mentorshipSession.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/85 via-[#172033]/25 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 sm:left-5 sm:right-5 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
                        Students &amp; Parents
                      </p>
                      <h3 className="text-lg sm:text-xl font-bold text-white mt-0.5">
                        Public &amp; Learner Portal
                      </h3>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-white/15 backdrop-blur-md text-white flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                  </div>
                </div>
                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-4">
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      Personalized workspace for upcoming class schedules, enrolled schemes of work,
                      interactive homework submissions, learning resources, and approved monthly academic reports.
                    </p>
                    {showPublicCodeBox && (
                      <form
                        onSubmit={handleSignInWithAccessCode}
                        className={`${LAVENDER_PANEL_CLASS} p-4 space-y-2.5`}
                      >
                        <label className="block text-xs font-semibold text-[#4C1D95] dark:text-[#DDD6FE]">
                          Enter Learner Access Code
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={publicCodeInput}
                            onChange={(e) => setPublicCodeInput(e.target.value.toUpperCase())}
                            placeholder="ZHA-XXXX-XXXX-XXXX"
                            className={`${INPUT_CLASS} font-mono uppercase`}
                          />
                          <button
                            type="submit"
                            className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto shrink-0`}
                          >
                            <KeyRound className="w-4 h-4" />
                            Continue &amp; Claim
                          </button>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Your access code is validated and linked to your student profile right after registration or sign-in.
                        </p>
                      </form>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onChangeMode('learner')}
                      className={`${ACCENT_BTN_CLASS} w-full sm:w-auto`}
                    >
                      <span>Enter Learner Portal</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPublicCodeBox((prev) => !prev)}
                      className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
                    >
                      <KeyRound className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
                      <span>{showPublicCodeBox ? 'Hide Access Code' : 'Have a Learner Access Code?'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Teacher Administration Portal Card */}
              <div className={`${NAVY_PANEL_CLASS} overflow-hidden flex flex-col`}>
                <div className={`relative h-44 sm:h-56 overflow-hidden bg-gradient-to-br ${VISUAL_ASSETS.educatorAnalytics.fallbackGradient}`}>
                  <img
                    src={VISUAL_ASSETS.educatorAnalytics.src}
                    alt={VISUAL_ASSETS.educatorAnalytics.alt}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#172033] via-[#172033]/35 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 sm:left-5 sm:right-5 flex items-end justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#DDD6FE]">
                        Instructors &amp; Owner
                      </p>
                      <h3 className="text-lg sm:text-xl font-bold text-white mt-0.5">
                        Teacher Administration Portal
                      </h3>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#6D28D9]/80 text-white flex items-center justify-center shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                  </div>
                </div>
                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Authorized workspace for student management, curriculum templates, lesson planning,
                    live Miro activity capture, AI-assisted class documentation, and institution governance.
                  </p>
                  <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onChangeMode('teacher')}
                      className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
                    >
                      <span>Go to Teacher Sign-In</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeMode('apply-teacher')}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] w-full sm:w-auto px-4 py-2 text-sm font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl transition-colors"
                    >
                      <Briefcase className="w-4 h-4 text-[#FDBA74]" />
                      <span>Apply as Instructor</span>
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
          className="scroll-mt-16 border-t border-[#6D28D9]/10 dark:border-white/10 bg-white/75 dark:bg-[#111629]/80 py-10 sm:py-16"
        >
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 space-y-8 sm:space-y-10">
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
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-7 sm:py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
            <ZetaHubLogo
              size="sm"
              variant="inverse"
              subtitle="Academic & Technology Management"
              customBrandName={platformSettings.platformName}
            />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs text-slate-400">
              <button
                type="button"
                onClick={() => onChangeMode('learner')}
                className="min-h-[36px] hover:text-white transition-colors inline-flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#F97316]" />
                Learner Portal
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('apply-teacher')}
                className="min-h-[36px] hover:text-white transition-colors inline-flex items-center gap-1.5"
              >
                <Briefcase className="w-3.5 h-3.5 text-[#FDBA74]" />
                Apply to Teach
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('teacher')}
                className="min-h-[36px] hover:text-white transition-colors inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#C4B5FD]" />
                Teacher Portal
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('admin')}
                className="min-h-[36px] hover:text-white transition-colors inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#FDBA74]" />
                Admin Console
              </button>
              <span className="break-all">{platformSettings.supportEmail}</span>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
