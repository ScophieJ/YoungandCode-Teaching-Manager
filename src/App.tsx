import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { AlertCircle } from 'lucide-react';
import { auth } from './lib/firebase';
import {
  ensureTeacherAndPreloadedStudents,
  subscribeTeacherWorkspace,
  todayIsoDate,
  updateHomework,
} from './lib/firestoreService';
import {
  autoLinkPreAuthorizedStudents,
  claimLearnerAccessCodeApi,
  DEFAULT_PLATFORM_SETTINGS,
  ensureAdminDirectorySynced,
  isBootstrapOwnerEmail,
  reconcileStudentLearnerAccess,
  reportSecurityEventBestEffort,
  resolvePlatformUser,
  subscribeAdminWorkspace,
  subscribeLearnerAccessCodes,
  subscribeLearnerLinkRequests,
  subscribeLearnerWorkspace,
  subscribeOwnPlatformUser,
  subscribeOwnTeacherApplication,
  subscribeOwnerGovernance,
  subscribePlatformSettings,
  subscribeStaffAnnouncements,
  subscribeStaffNotifications,
  subscribeTeacherApplications,
} from './lib/platformService';
import {
  ensureCatalogueAndTemplatesSeeded,
  subscribeCourseCatalogue,
  subscribeCurriculumTemplates,
  subscribeTeacherCurricula,
  subscribeTeacherEnrollments,
} from './lib/curriculumService';
import {
  subscribeAllPaymentAgreements,
  subscribeAllPaymentTransactions,
  subscribeParentPaymentAgreements,
  subscribeParentPaymentNotifications,
  subscribeParentPaymentTransactions,
  subscribePaymentGatewayConfig,
  subscribePricingHistory,
  subscribeProgrammePricing,
  verifyAndFinalizeCheckout,
} from './lib/paymentService';
import {
  ClassReportStatus,
  CurriculumFrameworkId,
  getEffectiveHomeworkStatus,
  HomeworkStatus,
  isScheduledLessonStatus,
  LearnerLinkRequestStatus,
  MonthlyReportStatus,
  NONE_ADMIN_SCOPES,
  PlatformAccountStatus,
  PlatformRole,
  Subject,
  type ActivityAuditLog,
  type ApprovedAiReport,
  type CanonicalHomeworkStatus,
  type CapturedActivity,
  type CaptureSession,
  type CatalogCourse,
  type ClassReport,
  type CurriculumTemplate,
  type Homework,
  type IntegrationResource,
  type LearnerAccessCode,
  type LearnerLinkRequest,
  type LearnerNavTab,
  type LessonPlan,
  type MonthlyReport,
  type NavTab,
  type PaymentAgreement,
  type PaymentGatewayConfig,
  type PaymentNotification,
  type PaymentTransaction,
  type PlatformAnnouncement,
  type PlatformSettings,
  type PlatformUser,
  type PricingHistoryRecord,
  type ProgrammePricing,
  type StaffNotification,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type StudentInvite,
  type StudentResource,
  type TeacherApplication,
  type TeacherIntegration,
  type TeacherInvite,
} from './types/teaching';
import { AccessCodeManagementView } from './components/AccessCodeManagementView';
import { AccessDeniedView } from './components/AccessDeniedView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AnnouncementsView } from './components/AnnouncementsView';
import {
  ClassDocumentationView,
  type StartClassPrefill,
} from './components/ClassDocumentationView';
import { CourseCatalogueView } from './components/CourseCatalogueView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeworkView, type HomeworkDueDateFilter } from './components/HomeworkView';
import { IntegrationsView } from './components/IntegrationsView';
import { LessonPlansView } from './components/LessonPlansView';
import {
  MonthlyReportsView,
  type ReportsSectionTab,
} from './components/MonthlyReportsView';
import { OwnerAdminView } from './components/OwnerAdminView';
import {
  PENDING_ACCESS_CODE_KEY,
  PENDING_ACCESS_CODE_MSG_KEY,
  PortalEntryView,
  type EntryMode,
} from './components/PortalEntryView';
import { Sidebar } from './components/Sidebar';
import { StudentProfileView } from './components/StudentProfileView';
import { StudentsView } from './components/StudentsView';
import { TeacherProfileView } from './components/TeacherProfileView';
import { LearnerAchievementsView } from './components/learner/LearnerAchievementsView';
import { LearnerCurriculumView } from './components/learner/LearnerCurriculumView';
import { LearnerDashboardView } from './components/learner/LearnerDashboardView';
import { LearnerHomeworkView } from './components/learner/LearnerHomeworkView';
import { LearnerNotificationsView } from './components/learner/LearnerNotificationsView';
import { LearnerPortalShell } from './components/learner/LearnerPortalShell';
import { LearnerProfileView } from './components/learner/LearnerProfileView';
import { LearnerReportsView } from './components/learner/LearnerReportsView';
import { LearnerResourcesView } from './components/learner/LearnerResourcesView';
import { LearnerScheduleView } from './components/learner/LearnerScheduleView';
import { ParentEnrolmentView } from './components/learner/ParentEnrolmentView';
import { ParentPaymentsView } from './components/learner/ParentPaymentsView';
import { OfflineProtectedGate, PWAStatusBanner } from './components/PWAStatusBanner';
import { purgeSensitiveCachesOnAuthChange, useOnlineStatus } from './lib/pwa';
import { ThemeProvider } from './lib/theme';

type RestrictedArea = 'owner' | 'admin' | 'teacher' | 'apply-teacher' | 'learner';

interface RequestedRoute {
  area: RestrictedArea | null;
  tab?: NavTab;
  rawPath: string;
}

function parseRequestedRoute(): RequestedRoute {
  if (typeof window === 'undefined') {
    return { area: null, rawPath: '/' };
  }
  const pathname = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const portalParam = params.get('portal')?.toLowerCase();
  const tabParam = params.get('tab')?.toLowerCase() as NavTab | undefined;
  const rawPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (
    pathname.startsWith('/apply-teacher') ||
    hash.startsWith('#/apply-teacher') ||
    portalParam === 'apply-teacher'
  ) {
    return { area: 'apply-teacher', rawPath };
  }

  if (
    pathname.startsWith('/owner') ||
    hash.startsWith('#/owner') ||
    portalParam === 'owner' ||
    tabParam === 'owner-admin'
  ) {
    return { area: 'owner', tab: tabParam || 'owner-admin', rawPath };
  }

  if (
    pathname.startsWith('/admin') ||
    hash.startsWith('#/admin') ||
    portalParam === 'admin' ||
    tabParam === 'admin-console' ||
    tabParam === 'access-codes'
  ) {
    return { area: 'admin', tab: tabParam || 'admin-console', rawPath };
  }

  if (
    pathname.startsWith('/teacher') ||
    hash.startsWith('#/teacher') ||
    portalParam === 'teacher'
  ) {
    return { area: 'teacher', tab: tabParam, rawPath };
  }

  if (
    pathname.startsWith('/learner') ||
    hash.startsWith('#/learner') ||
    portalParam === 'learner'
  ) {
    return { area: 'learner', rawPath };
  }

  return { area: null, tab: tabParam, rawPath };
}

function readInitialEntryMode(): EntryMode {
  const parsed = parseRequestedRoute();
  if (parsed.area) return parsed.area;
  return 'public';
}

function isStaffTabPermitted(tab: NavTab, user: PlatformUser): boolean {
  if (user.role === PlatformRole.OWNER) return true;
  if (tab === 'owner-admin') return false;

  const scopes = user.adminScopes ?? NONE_ADMIN_SCOPES;
  if (user.role === PlatformRole.ADMIN) {
    switch (tab) {
      case 'dashboard':
      case 'admin-console':
      case 'announcements':
      case 'profile':
        return true;
      case 'access-codes':
        return Boolean(scopes.canManageAccessCodes);
      case 'students':
        return Boolean(scopes.canManageStudents);
      case 'courses':
        return Boolean(scopes.canManageCourses);
      default:
        return false;
    }
  }

  if (user.role !== PlatformRole.TEACHER) return false;
  switch (tab) {
    case 'admin-console':
    case 'access-codes':
      return false;
    case 'students':
      return user.permissions.canManageStudents;
    case 'courses':
      return user.permissions.canManageStudents || user.permissions.canManageLessonPlans;
    case 'lesson-plans':
      return user.permissions.canManageLessonPlans;
    case 'class-sessions':
      return user.permissions.canManageClassReports;
    case 'homework':
      return user.permissions.canManageHomework;
    case 'monthly-reports':
      return user.permissions.canManageMonthlyReports;
    case 'integrations':
      return user.permissions.canManageIntegrations;
    case 'dashboard':
    case 'announcements':
    case 'profile':
      return true;
    default:
      return false;
  }
}

function WorkspaceApp() {
  const [entryMode, setEntryMode] = useState<EntryMode>(readInitialEntryMode);
  const [requestedRoute, setRequestedRoute] = useState<RequestedRoute>(parseRequestedRoute);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [platformResolving, setPlatformResolving] = useState(false);
  const [platformUser, setPlatformUser] = useState<PlatformUser | null>(null);
  const [pendingTeacherInvite, setPendingTeacherInvite] = useState<TeacherInvite | null>(null);
  const [teacherApplication, setTeacherApplication] = useState<TeacherApplication | null>(null);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    DEFAULT_PLATFORM_SETTINGS
  );

  // Teacher / Admin / Owner Admin Portal State
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [preselectedPlanStudent, setPreselectedPlanStudent] = useState<Student | null>(null);
  const [selectedLessonPlanId, setSelectedLessonPlanId] = useState<string | null>(null);
  const [selectedClassReportId, setSelectedClassReportId] = useState<string | null>(null);
  const [selectedAiReportId, setSelectedAiReportId] = useState<string | null>(null);
  const [startClassPrefill, setStartClassPrefill] = useState<StartClassPrefill | null>(null);
  const [selectedHomeworkId, setSelectedHomeworkId] = useState<string | null>(null);
  const [homeworkStatusFilter, setHomeworkStatusFilter] = useState<
    'all' | CanonicalHomeworkStatus | undefined
  >(undefined);
  const [homeworkDueDatePreset, setHomeworkDueDatePreset] = useState<
    HomeworkDueDateFilter | undefined
  >(undefined);
  const [selectedMonthlyReportId, setSelectedMonthlyReportId] = useState<string | null>(null);
  const [monthlyReportStudentId, setMonthlyReportStudentId] = useState<string | null>(null);
  const [reportsSectionTab, setReportsSectionTab] = useState<ReportsSectionTab | null>(null);
  const [integrationsSubTab, setIntegrationsSubTab] = useState<
    'catalog' | 'miro' | 'config' | null
  >(null);

  const [students, setStudents] = useState<Student[]>([]);
  const [lessonPlans, setLessonPlans] = useState<LessonPlan[]>([]);
  const [classReports, setClassReports] = useState<ClassReport[]>([]);
  const [aiReports, setAiReports] = useState<ApprovedAiReport[]>([]);
  const [homework, setHomework] = useState<Homework[]>([]);
  const [resources, setResources] = useState<StudentResource[]>([]);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReport[]>([]);
  const [integrations, setIntegrations] = useState<TeacherIntegration[]>([]);
  const [integrationResources, setIntegrationResources] = useState<IntegrationResource[]>([]);
  const [captureSessions, setCaptureSessions] = useState<CaptureSession[]>([]);
  const [capturedActivities, setCapturedActivities] = useState<CapturedActivity[]>([]);
  const [studentInvites, setStudentInvites] = useState<StudentInvite[]>([]);
  const [staffAnnouncements, setStaffAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [linkRequests, setLinkRequests] = useState<LearnerLinkRequest[]>([]);
  const [catalogCourses, setCatalogCourses] = useState<CatalogCourse[]>([]);
  const [curriculumTemplates, setCurriculumTemplates] = useState<CurriculumTemplate[]>([]);
  const [enrollments, setEnrollments] = useState<StudentEnrollment[]>([]);
  const [curricula, setCurricula] = useState<StudentCurriculum[]>([]);
  const [accessCodes, setAccessCodes] = useState<LearnerAccessCode[]>([]);
  const [adminStudents, setAdminStudents] = useState<Student[]>([]);
  const [adminEnrollments, setAdminEnrollments] = useState<StudentEnrollment[]>([]);
  const [adminCurricula, setAdminCurricula] = useState<StudentCurriculum[]>([]);
  const [teacherApplications, setTeacherApplications] = useState<TeacherApplication[]>([]);
  const [staffNotifications, setStaffNotifications] = useState<StaffNotification[]>([]);

  // Owner Console State
  const [ownerUsers, setOwnerUsers] = useState<PlatformUser[]>([]);
  const [ownerTeacherInvites, setOwnerTeacherInvites] = useState<TeacherInvite[]>([]);
  const [ownerStudents, setOwnerStudents] = useState<Student[]>([]);
  const [ownerLessonPlans, setOwnerLessonPlans] = useState<LessonPlan[]>([]);
  const [ownerClassReports, setOwnerClassReports] = useState<ClassReport[]>([]);
  const [ownerHomework, setOwnerHomework] = useState<Homework[]>([]);
  const [ownerAiReports, setOwnerAiReports] = useState<ApprovedAiReport[]>([]);
  const [ownerMonthlyReports, setOwnerMonthlyReports] = useState<MonthlyReport[]>([]);
  const [ownerEnrollments, setOwnerEnrollments] = useState<StudentEnrollment[]>([]);
  const [ownerCurricula, setOwnerCurricula] = useState<StudentCurriculum[]>([]);
  const [auditLogs, setAuditLogs] = useState<ActivityAuditLog[]>([]);

  // Learner Portal State
  const [learnerTab, setLearnerTab] = useState<LearnerNavTab>('dashboard');
  const [selectedLearnerStudentId, setSelectedLearnerStudentId] = useState<string>('all');
  const [selectedLearnerEnrollmentId, setSelectedLearnerEnrollmentId] = useState<string | null>(null);
  const [learnerStudents, setLearnerStudents] = useState<Student[]>([]);
  const [learnerPlans, setLearnerPlans] = useState<LessonPlan[]>([]);
  const [learnerHomework, setLearnerHomework] = useState<Homework[]>([]);
  const [learnerResources, setLearnerResources] = useState<StudentResource[]>([]);
  const [learnerIntResources, setLearnerIntResources] = useState<IntegrationResource[]>([]);
  const [learnerAiReports, setLearnerAiReports] = useState<ApprovedAiReport[]>([]);
  const [learnerMonthlyReports, setLearnerMonthlyReports] = useState<MonthlyReport[]>([]);
  const [learnerAnnouncements, setLearnerAnnouncements] = useState<PlatformAnnouncement[]>([]);
  const [learnerLinkRequests, setLearnerLinkRequests] = useState<LearnerLinkRequest[]>([]);
  const [learnerEnrollments, setLearnerEnrollments] = useState<StudentEnrollment[]>([]);
  const [learnerCurricula, setLearnerCurricula] = useState<StudentCurriculum[]>([]);
  const [learnerAccessCodeBanner, setLearnerAccessCodeBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Pricing, Parent Payments & Owner Billing State
  const [programmePricing, setProgrammePricing] = useState<ProgrammePricing[]>([]);
  const [pricingHistory, setPricingHistory] = useState<PricingHistoryRecord[]>([]);
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig | null>(null);
  const [parentAgreements, setParentAgreements] = useState<PaymentAgreement[]>([]);
  const [parentTransactions, setParentTransactions] = useState<PaymentTransaction[]>([]);
  const [parentNotifications, setParentNotifications] = useState<PaymentNotification[]>([]);
  const [ownerAgreements, setOwnerAgreements] = useState<PaymentAgreement[]>([]);
  const [ownerTransactions, setOwnerTransactions] = useState<PaymentTransaction[]>([]);
  const [paymentVerifyBanner, setPaymentVerifyBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const { isOnline, checking: checkingConnection, recheckConnection } = useOnlineStatus();
  const [offlinePublicPreview, setOfflinePublicPreview] = useState(false);

  const lastReconcileSignatureRef = useRef<string>('');
  const lastAdminSyncSigRef = useRef<string>('');
  const verifiedReturnRef = useRef<string>('');
  const claimedPendingCodeRef = useRef<string>('');
  const initializedRoleUidRef = useRef<string>('');
  const lastAppliedRouteRef = useRef<string>('');
  const reportedSecurityRef = useRef<string>('');
  const lastAuthUidRef = useRef<string | null>(null);

  useEffect(() => {
    if (isOnline && offlinePublicPreview) {
      setOfflinePublicPreview(false);
    }
  }, [isOnline, offlinePublicPreview]);

  const handleChangeEntryMode = useCallback((nextMode: EntryMode) => {
    if (nextMode !== 'public') {
      setOfflinePublicPreview(false);
    }
    setEntryMode(nextMode);
    if (typeof window !== 'undefined') {
      const targetHash = nextMode === 'public' ? '#/' : `#/${nextMode}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
      setRequestedRoute(parseRequestedRoute());
    }
  }, []);

  const clearRestrictedRouteUrl = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/#/');
      setRequestedRoute(parseRequestedRoute());
      setEntryMode('public');
    }
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      setRequestedRoute(parseRequestedRoute());
      setEntryMode(readInitialEntryMode());
    };
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const resetAllWorkspaceState = useCallback(() => {
    setStudents([]);
    setLessonPlans([]);
    setClassReports([]);
    setAiReports([]);
    setHomework([]);
    setResources([]);
    setMonthlyReports([]);
    setIntegrations([]);
    setIntegrationResources([]);
    setCaptureSessions([]);
    setCapturedActivities([]);
    setStudentInvites([]);
    setStaffAnnouncements([]);
    setLinkRequests([]);
    setCatalogCourses([]);
    setCurriculumTemplates([]);
    setEnrollments([]);
    setCurricula([]);
    setAccessCodes([]);
    setAdminStudents([]);
    setAdminEnrollments([]);
    setAdminCurricula([]);
    setTeacherApplications([]);
    setStaffNotifications([]);
    setOwnerUsers([]);
    setOwnerTeacherInvites([]);
    setOwnerStudents([]);
    setOwnerLessonPlans([]);
    setOwnerClassReports([]);
    setOwnerHomework([]);
    setOwnerAiReports([]);
    setOwnerMonthlyReports([]);
    setOwnerEnrollments([]);
    setOwnerCurricula([]);
    setAuditLogs([]);
    setLearnerStudents([]);
    setLearnerPlans([]);
    setLearnerHomework([]);
    setLearnerResources([]);
    setLearnerIntResources([]);
    setLearnerAiReports([]);
    setLearnerMonthlyReports([]);
    setLearnerAnnouncements([]);
    setLearnerLinkRequests([]);
    setLearnerEnrollments([]);
    setLearnerCurricula([]);
    setLearnerAccessCodeBanner(null);
    setProgrammePricing([]);
    setPricingHistory([]);
    setGatewayConfig(null);
    setParentAgreements([]);
    setParentTransactions([]);
    setParentNotifications([]);
    setOwnerAgreements([]);
    setOwnerTransactions([]);
    setPaymentVerifyBanner(null);
    setSelectedStudentId(null);
    setSelectedHomeworkId(null);
    setSelectedMonthlyReportId(null);
    setMonthlyReportStudentId(null);
    setIntegrationsSubTab(null);
    setHomeworkStatusFilter(undefined);
    setHomeworkDueDatePreset(undefined);
    setActiveTab('dashboard');
    setLearnerTab('dashboard');
    setSelectedLearnerStudentId('all');
    setSelectedLearnerEnrollmentId(null);
    setWorkspaceError(null);
    lastReconcileSignatureRef.current = '';
    lastAdminSyncSigRef.current = '';
    verifiedReturnRef.current = '';
    claimedPendingCodeRef.current = '';
    initializedRoleUidRef.current = '';
    lastAppliedRouteRef.current = '';
    reportedSecurityRef.current = '';
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      const nextUid = firebaseUser?.uid ?? null;
      const uidChanged = Boolean(lastAuthUidRef.current && lastAuthUidRef.current !== nextUid);
      lastAuthUidRef.current = nextUid;

      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      setAuthReady(true);

      if (!firebaseUser || uidChanged) {
        setPlatformUser(null);
        setPendingTeacherInvite(null);
        setTeacherApplication(null);
        setPlatformResolving(Boolean(firebaseUser));
        setPlatformSettings(DEFAULT_PLATFORM_SETTINGS);
        resetAllWorkspaceState();
        void purgeSensitiveCachesOnAuthChange();
      }
    });
    return () => unsub();
  }, [resetAllWorkspaceState]);

  const refreshPlatformResolution = useCallback(async () => {
    const current = auth.currentUser;
    const isVerified = Boolean(current?.emailVerified);
    setEmailVerified(isVerified);
    if (!current || !isVerified) return;
    setPlatformResolving(true);
    try {
      const res = await resolvePlatformUser(current);
      setPlatformUser(res.profile);
      setPendingTeacherInvite(res.pendingTeacherInvite);
      setTeacherApplication(res.teacherApplication);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to resolve account role.'
      );
    } finally {
      setPlatformResolving(false);
    }
  }, []);

  // Resolve platformUser & subscribe to live settings + own profile once signed in & verified
  useEffect(() => {
    if (!authReady || !user) return;
    if (!emailVerified) {
      setPlatformUser(null);
      setPendingTeacherInvite(null);
      setTeacherApplication(null);
      setPlatformResolving(false);
      return;
    }

    let cancelled = false;
    setPlatformResolving(true);
    resolvePlatformUser(user)
      .then((res) => {
        if (cancelled) return;
        setPlatformUser(res.profile);
        setPendingTeacherInvite(res.pendingTeacherInvite);
        setTeacherApplication(res.teacherApplication);
        setPlatformResolving(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setWorkspaceError(
          err instanceof Error ? err.message : 'Unable to resolve user profile.'
        );
        setPlatformResolving(false);
      });

    const unsubSettings = subscribePlatformSettings(setPlatformSettings);
    const unsubProfile = subscribeOwnPlatformUser(user.uid, (updated) => {
      if (updated) {
        setPlatformUser(updated);
      }
    });

    return () => {
      cancelled = true;
      unsubSettings();
      unsubProfile();
    };
  }, [authReady, user, emailVerified]);

  // Subscribe to applicant's own TeacherApplication status when verified & awaiting review
  useEffect(() => {
    if (!authReady || !user || !emailVerified || platformUser) return;
    const unsub = subscribeOwnTeacherApplication(user.uid, (app) => {
      setTeacherApplication(app);
      if (app?.status === 'approved') {
        void refreshPlatformResolution();
      }
    });
    return () => unsub();
  }, [authReady, user, emailVerified, platformUser, refreshPlatformResolution]);

  const adminScopesKey = JSON.stringify(platformUser?.adminScopes ?? null);

  // Set default landing tab on auth resolution and respond to explicit route changes
  useEffect(() => {
    if (!platformUser || platformUser.status !== PlatformAccountStatus.ACTIVE) return;
    const key = `${platformUser.uid}:${platformUser.role}`;
    const routeKey = `${key}|${requestedRoute.rawPath}`;
    if (lastAppliedRouteRef.current === routeKey) return;
    lastAppliedRouteRef.current = routeKey;

    const isFirstInit = initializedRoleUidRef.current !== key;
    initializedRoleUidRef.current = key;

    if (platformUser.role === PlatformRole.ADMIN) {
      if (requestedRoute.tab && isStaffTabPermitted(requestedRoute.tab, platformUser)) {
        setActiveTab(requestedRoute.tab);
      } else if (requestedRoute.area === 'admin' || isFirstInit) {
        setActiveTab('admin-console');
      }
    } else if (platformUser.role === PlatformRole.OWNER) {
      if (requestedRoute.area === 'owner') {
        setActiveTab('owner-admin');
      } else if (requestedRoute.area === 'admin') {
        setActiveTab(
          requestedRoute.tab === 'access-codes' ? 'access-codes' : 'admin-console'
        );
      } else if (requestedRoute.tab && isStaffTabPermitted(requestedRoute.tab, platformUser)) {
        setActiveTab(requestedRoute.tab);
      } else if (isFirstInit) {
        setActiveTab('dashboard');
      }
    } else if (
      platformUser.role === PlatformRole.TEACHER &&
      requestedRoute.tab &&
      isStaffTabPermitted(requestedRoute.tab, platformUser)
    ) {
      setActiveTab(requestedRoute.tab);
    }
  }, [platformUser, requestedRoute]);

  // Auto-claim pre-auth pending Learner Access Code for existing active Student/Parent accounts
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !user ||
      !platformUser ||
      platformUser.status !== PlatformAccountStatus.ACTIVE ||
      (platformUser.role !== PlatformRole.STUDENT &&
        platformUser.role !== PlatformRole.PARENT)
    ) {
      return;
    }

    try {
      const onboardingMsg = sessionStorage.getItem(PENDING_ACCESS_CODE_MSG_KEY);
      if (onboardingMsg) {
        sessionStorage.removeItem(PENDING_ACCESS_CODE_MSG_KEY);
        const parsed = JSON.parse(onboardingMsg) as { type: 'success' | 'error'; text: string };
        if (parsed?.text) {
          setLearnerAccessCodeBanner(parsed);
        }
      }

      const pendingCode = sessionStorage.getItem(PENDING_ACCESS_CODE_KEY);
      if (!pendingCode) return;
      const claimKey = `${user.uid}:${pendingCode}`;
      if (claimedPendingCodeRef.current === claimKey) return;
      claimedPendingCodeRef.current = claimKey;
      sessionStorage.removeItem(PENDING_ACCESS_CODE_KEY);

      void claimLearnerAccessCodeApi(user, pendingCode)
        .then((res) => {
          setLearnerAccessCodeBanner({
            type: 'success',
            text: `Access code ${res.maskedCode} claimed! Your account is now linked to ${res.studentName}.`,
          });
        })
        .catch((err) => {
          setLearnerAccessCodeBanner({
            type: 'error',
            text:
              err instanceof Error
                ? err.message
                : 'Unable to claim the entered learner access code.',
          });
        });
    } catch {
      // Ignore storage parsing errors
    }
  }, [user, platformUser]);

  // Subscribe to appropriate portal workspace based on resolved role & status
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !emailVerified ||
      !platformUser ||
      platformUser.status !== PlatformAccountStatus.ACTIVE
    ) {
      return;
    }

    const isLearner =
      platformUser.role === PlatformRole.STUDENT ||
      platformUser.role === PlatformRole.PARENT;

    setWorkspaceLoading(true);
    setWorkspaceError(null);

    if (isLearner) {
      let cancelled = false;
      void autoLinkPreAuthorizedStudents(user);

      const unsubLearner = subscribeLearnerWorkspace(
        user.uid,
        {
          onStudents: (list) => {
            if (cancelled) return;
            setLearnerStudents(list);
            setWorkspaceError((prev) =>
              prev === 'Unable to load your student profile(s).' ? null : prev
            );
            setWorkspaceLoading(false);
          },
          onLessonPlans: (list) => !cancelled && setLearnerPlans(list),
          onHomework: (list) => !cancelled && setLearnerHomework(list),
          onResources: (list) => !cancelled && setLearnerResources(list),
          onIntegrationResources: (list) => !cancelled && setLearnerIntResources(list),
          onAiReports: (list) => !cancelled && setLearnerAiReports(list),
          onMonthlyReports: (list) => !cancelled && setLearnerMonthlyReports(list),
          onAnnouncements: (list) => !cancelled && setLearnerAnnouncements(list),
          onEnrollments: (list) => !cancelled && setLearnerEnrollments(list),
          onCurricula: (list) => !cancelled && setLearnerCurricula(list),
          onError: (msg) => {
            if (cancelled) return;
            setWorkspaceError(msg);
            setWorkspaceLoading(false);
          },
        },
        platformUser.linkedStudentIds
      );

      const unsubReq = subscribeLearnerLinkRequests(
        user.uid,
        false,
        false,
        (reqs) => !cancelled && setLearnerLinkRequests(reqs)
      );
      const unsubCatalogue = subscribeCourseCatalogue((list) => !cancelled && setCatalogCourses(list));
      const unsubTemplates = subscribeCurriculumTemplates((list) => !cancelled && setCurriculumTemplates(list));
      const unsubPricing = subscribeProgrammePricing((list) => !cancelled && setProgrammePricing(list));
      const unsubGateway = subscribePaymentGatewayConfig((cfg) => !cancelled && setGatewayConfig(cfg));

      let unsubAgr: (() => void) | undefined;
      let unsubTx: (() => void) | undefined;
      let unsubPayNotif: (() => void) | undefined;
      if (platformUser.role === PlatformRole.PARENT) {
        unsubAgr = subscribeParentPaymentAgreements(user.uid, (list) => !cancelled && setParentAgreements(list));
        unsubTx = subscribeParentPaymentTransactions(user.uid, (list) => !cancelled && setParentTransactions(list));
        unsubPayNotif = subscribeParentPaymentNotifications(user.uid, (list) => !cancelled && setParentNotifications(list));
      }

      return () => {
        cancelled = true;
        unsubLearner();
        unsubReq();
        unsubCatalogue();
        unsubTemplates();
        unsubPricing();
        unsubGateway();
        unsubAgr?.();
        unsubTx?.();
        unsubPayNotif?.();
      };
    }

    // Teacher, Admin, or Owner Staff Workspace
    const isBootstrapOwner = isBootstrapOwnerEmail(user.email);
    const isOwnerUser = platformUser.role === PlatformRole.OWNER || isBootstrapOwner;
    const isAdminUser = platformUser.role === PlatformRole.ADMIN;
    const adminScopes = platformUser.adminScopes ?? NONE_ADMIN_SCOPES;

    let cancelled = false;
    let unsubWorkspace: (() => void) | undefined;
    let unsubAdminWs: (() => void) | undefined;
    let unsubReq: (() => void) | undefined;
    let unsubStaffAnn: (() => void) | undefined;
    let unsubOwner: (() => void) | undefined;
    let unsubAccessCodes: (() => void) | undefined;
    let unsubCatalogue: (() => void) | undefined;
    let unsubTemplates: (() => void) | undefined;
    let unsubEnrollments: (() => void) | undefined;
    let unsubCurricula: (() => void) | undefined;
    let unsubPricing: (() => void) | undefined;
    let unsubGateway: (() => void) | undefined;
    let unsubPriceHistory: (() => void) | undefined;
    let unsubOwnerAgr: (() => void) | undefined;
    let unsubOwnerTx: (() => void) | undefined;
    let unsubTeacherApps: (() => void) | undefined;
    let unsubStaffNotifs: (() => void) | undefined;

    const reportSubError = (msg: string) => {
      if (!cancelled) {
        setWorkspaceError((prev) => prev || msg);
      }
    };

    if (isAdminUser) {
      unsubCatalogue = subscribeCourseCatalogue(setCatalogCourses);
      unsubTemplates = subscribeCurriculumTemplates(setCurriculumTemplates);
      unsubPricing = subscribeProgrammePricing(setProgrammePricing);
      unsubStaffAnn = subscribeStaffAnnouncements(user.uid, false, setStaffAnnouncements);
      unsubStaffNotifs = subscribeStaffNotifications(
        user.uid,
        false,
        true,
        setStaffNotifications,
        reportSubError
      );
      if (adminScopes.canManageTeachers) {
        unsubTeacherApps = subscribeTeacherApplications(
          user.uid,
          false,
          true,
          setTeacherApplications,
          reportSubError
        );
      }

      if (
        !adminScopes.canManageStudents &&
        !adminScopes.canManageAccessCodes &&
        !adminScopes.canManageLinkRequests
      ) {
        setWorkspaceLoading(false);
      }

      unsubAdminWs = subscribeAdminWorkspace(user.uid, adminScopes, {
        onStudents: (list) => {
          setAdminStudents(list);
          setWorkspaceLoading(false);
        },
        onEnrollments: setAdminEnrollments,
        onCurricula: setAdminCurricula,
        onLinkRequests: setLinkRequests,
        onAccessCodes: setAccessCodes,
        onError: (msg) => {
          reportSubError(msg);
          setWorkspaceLoading(false);
        },
      });

      if (adminScopes.canManagePricing) {
        unsubPriceHistory = subscribePricingHistory(
          false,
          setPricingHistory,
          user.uid,
          reportSubError
        );
      }
      if (adminScopes.canManagePayments) {
        unsubOwnerAgr = subscribeAllPaymentAgreements(
          false,
          setOwnerAgreements,
          user.uid,
          reportSubError
        );
        unsubOwnerTx = subscribeAllPaymentTransactions(
          false,
          setOwnerTransactions,
          user.uid,
          reportSubError
        );
      }
    } else {
      ensureTeacherAndPreloadedStudents(user, { isBootstrapOwner })
        .then(() => {
          if (cancelled) return;

          void ensureCatalogueAndTemplatesSeeded(user.uid);
          unsubCatalogue = subscribeCourseCatalogue(setCatalogCourses);
          unsubTemplates = subscribeCurriculumTemplates(setCurriculumTemplates);
          unsubEnrollments = subscribeTeacherEnrollments(user.uid, setEnrollments);
          unsubCurricula = subscribeTeacherCurricula(user.uid, setCurricula);
          unsubPricing = subscribeProgrammePricing(setProgrammePricing);
          unsubGateway = subscribePaymentGatewayConfig(setGatewayConfig);

          unsubWorkspace = subscribeTeacherWorkspace(user.uid, {
            onStudents: (list) => {
              setStudents(list);
              setWorkspaceLoading(false);
            },
            onLessonPlans: setLessonPlans,
            onClassReports: setClassReports,
            onAiReports: setAiReports,
            onHomework: setHomework,
            onResources: setResources,
            onMonthlyReports: setMonthlyReports,
            onIntegrations: setIntegrations,
            onIntegrationResources: setIntegrationResources,
            onCaptureSessions: setCaptureSessions,
            onCapturedActivities: setCapturedActivities,
            onError: (msg) => {
              setWorkspaceError(msg);
              setWorkspaceLoading(false);
            },
          });

          unsubReq = subscribeLearnerLinkRequests(
            user.uid,
            true,
            isOwnerUser,
            setLinkRequests,
            isAdminUser,
            reportSubError
          );
          unsubStaffAnn = subscribeStaffAnnouncements(
            user.uid,
            isOwnerUser,
            setStaffAnnouncements
          );

          if (isOwnerUser) {
            unsubOwner = subscribeOwnerGovernance(true, {
              onUsers: setOwnerUsers,
              onTeacherInvites: setOwnerTeacherInvites,
              onAllStudents: setOwnerStudents,
              onAllLessonPlans: setOwnerLessonPlans,
              onAllClassReports: setOwnerClassReports,
              onAllHomework: setOwnerHomework,
              onAllAiReports: setOwnerAiReports,
              onAllMonthlyReports: setOwnerMonthlyReports,
              onAllEnrollments: setOwnerEnrollments,
              onAllCurricula: setOwnerCurricula,
              onAuditLogs: setAuditLogs,
              onError: reportSubError,
            });
            unsubAccessCodes = subscribeLearnerAccessCodes(
              user.uid,
              true,
              true,
              setAccessCodes,
              reportSubError
            );
            unsubTeacherApps = subscribeTeacherApplications(
              user.uid,
              true,
              false,
              setTeacherApplications,
              reportSubError
            );
            unsubStaffNotifs = subscribeStaffNotifications(
              user.uid,
              true,
              false,
              setStaffNotifications,
              reportSubError
            );
            unsubPriceHistory = subscribePricingHistory(
              true,
              setPricingHistory,
              undefined,
              reportSubError
            );
            unsubOwnerAgr = subscribeAllPaymentAgreements(
              true,
              setOwnerAgreements,
              undefined,
              reportSubError
            );
            unsubOwnerTx = subscribeAllPaymentTransactions(
              true,
              setOwnerTransactions,
              undefined,
              reportSubError
            );
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setWorkspaceError(
            err instanceof Error
              ? err.message
              : 'Unable to initialize your teaching workspace.'
          );
          setWorkspaceLoading(false);
        });
    }

    return () => {
      cancelled = true;
      unsubWorkspace?.();
      unsubAdminWs?.();
      unsubReq?.();
      unsubStaffAnn?.();
      unsubOwner?.();
      unsubAccessCodes?.();
      unsubTeacherApps?.();
      unsubStaffNotifs?.();
      unsubCatalogue?.();
      unsubTemplates?.();
      unsubEnrollments?.();
      unsubCurricula?.();
      unsubPricing?.();
      unsubGateway?.();
      unsubPriceHistory?.();
      unsubOwnerAgr?.();
      unsubOwnerTx?.();
    };
  }, [authReady, user, emailVerified, platformUser?.uid, platformUser?.role, platformUser?.status, adminScopesKey]);

  // Automatic return-URL payment verification handler (?payment_verify=1&reference=...)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !user ||
      !platformUser ||
      platformUser.role !== PlatformRole.PARENT ||
      platformUser.status !== PlatformAccountStatus.ACTIVE
    ) {
      return;
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('payment_verify') !== '1') return;

    const reference =
      params.get('reference') || params.get('trxref') || params.get('tx_ref') || '';
    if (!reference || verifiedReturnRef.current === reference) return;

    // Wait for initial Firestore catalog, templates, and student workspace subscriptions
    if (workspaceLoading || catalogCourses.length === 0 || curriculumTemplates.length === 0) {
      setLearnerTab('payments');
      setPaymentVerifyBanner({
        type: 'warning',
        text: `Preparing workspace and verifying payment reference ${reference}...`,
      });
      return;
    }

    verifiedReturnRef.current = reference;

    const requestedGradeOrLevel = params.get('grade') || undefined;
    const requestedFrameworkId = (params.get('fw') as CurriculumFrameworkId) || undefined;
    const durRaw = params.get('dur');
    const requestedDurationMonths =
      durRaw && Number.isFinite(Number(durRaw)) ? Number(durRaw) : undefined;
    const requestedStartDateIso = params.get('start') || undefined;
    const spwRaw = params.get('spw');
    const requestedSessionsPerWeek =
      spwRaw && Number.isFinite(Number(spwRaw)) ? Number(spwRaw) : undefined;
    const hpwRaw = params.get('hpw');
    const requestedHoursPerWeek =
      hpwRaw && Number.isFinite(Number(hpwRaw)) ? Number(hpwRaw) : undefined;

    setLearnerTab('payments');
    setPaymentVerifyBanner({
      type: 'warning',
      text: `Verifying payment reference ${reference} with payment gateway...`,
    });

    verifyAndFinalizeCheckout({
      firebaseUser: user,
      parentUser: platformUser,
      reference,
      students: learnerStudents,
      courses: catalogCourses,
      pricingList: programmePricing,
      templates: curriculumTemplates,
      existingEnrollments: learnerEnrollments,
      requestedGradeOrLevel,
      requestedFrameworkId,
      requestedDurationMonths,
      requestedStartDateIso,
      requestedSessionsPerWeek,
      requestedHoursPerWeek,
    })
      .then((res) => {
        setPaymentVerifyBanner({
          type: res.verified ? 'success' : 'warning',
          text: res.message,
        });
      })
      .catch((err) => {
        setPaymentVerifyBanner({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to verify returning payment.',
        });
      })
      .finally(() => {
        const cleanUrl = `${window.location.pathname}${window.location.hash}`;
        window.history.replaceState(null, '', cleanUrl || '/');
      });
  }, [
    user,
    platformUser,
    workspaceLoading,
    learnerStudents,
    catalogCourses,
    programmePricing,
    curriculumTemplates,
    learnerEnrollments,
  ]);

  // Propagate newly invite-claimed learnerAccessUids on Student docs to child collections
  useEffect(() => {
    const targetStudents =
      platformUser?.role === PlatformRole.ADMIN ? adminStudents : students;
    if (
      !platformUser ||
      platformUser.status !== PlatformAccountStatus.ACTIVE ||
      (platformUser.role !== PlatformRole.TEACHER &&
        platformUser.role !== PlatformRole.ADMIN &&
        platformUser.role !== PlatformRole.OWNER) ||
      targetStudents.length === 0
    ) {
      return;
    }

    const sig = targetStudents
      .map((s) => `${s.id}:${(s.learnerAccessUids ?? []).join(',')}`)
      .join('|');
    if (sig === lastReconcileSignatureRef.current) return;
    lastReconcileSignatureRef.current = sig;

    void reconcileStudentLearnerAccess(targetStudents);
  }, [platformUser, students, adminStudents]);

  // Keep adminDirectory/active and adminAccessUids synced automatically for active Admins
  useEffect(() => {
    if (
      !user ||
      !platformUser ||
      platformUser.status !== PlatformAccountStatus.ACTIVE ||
      (platformUser.role !== PlatformRole.OWNER && !isBootstrapOwnerEmail(user.email)) ||
      ownerUsers.length === 0
    ) {
      return;
    }

    const activeAdminSig = ownerUsers
      .filter((u) => u.role === PlatformRole.ADMIN && u.status === PlatformAccountStatus.ACTIVE)
      .map((u) => u.uid)
      .sort()
      .join(',');
    if (activeAdminSig === lastAdminSyncSigRef.current) return;
    lastAdminSyncSigRef.current = activeAdminSig;

    void ensureAdminDirectorySynced(user.uid, ownerUsers);
  }, [user, platformUser, ownerUsers]);

  // Keep selectedLearnerStudentId valid if linked children change
  useEffect(() => {
    if (
      selectedLearnerStudentId !== 'all' &&
      !learnerStudents.some((s) => s.id === selectedLearnerStudentId)
    ) {
      setSelectedLearnerStudentId('all');
    }
  }, [learnerStudents, selectedLearnerStudentId]);

  // Keep activeTab inside permitted staff routes
  useEffect(() => {
    if (
      platformUser &&
      (platformUser.role === PlatformRole.TEACHER ||
        platformUser.role === PlatformRole.ADMIN ||
        platformUser.role === PlatformRole.OWNER) &&
      !isStaffTabPermitted(activeTab, platformUser)
    ) {
      setActiveTab(platformUser.role === PlatformRole.ADMIN ? 'admin-console' : 'dashboard');
      setSelectedStudentId(null);
    }
  }, [platformUser, activeTab]);

  // Filtered Learner slices when parent switches child
  const scopedLearnerStudents = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerStudents;
    return learnerStudents.filter((s) => s.id === selectedLearnerStudentId);
  }, [learnerStudents, selectedLearnerStudentId]);

  const scopedLearnerPlans = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerPlans;
    return learnerPlans.filter((p) => p.studentId === selectedLearnerStudentId);
  }, [learnerPlans, selectedLearnerStudentId]);

  const scopedLearnerHomework = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerHomework;
    return learnerHomework.filter((h) => h.studentId === selectedLearnerStudentId);
  }, [learnerHomework, selectedLearnerStudentId]);

  const scopedLearnerResources = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerResources;
    return learnerResources.filter((r) => r.studentId === selectedLearnerStudentId);
  }, [learnerResources, selectedLearnerStudentId]);

  const scopedLearnerIntResources = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerIntResources;
    return learnerIntResources.filter((r) => r.studentId === selectedLearnerStudentId);
  }, [learnerIntResources, selectedLearnerStudentId]);

  const scopedLearnerAiReports = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerAiReports;
    return learnerAiReports.filter((r) => r.studentId === selectedLearnerStudentId);
  }, [learnerAiReports, selectedLearnerStudentId]);

  const scopedLearnerMonthlyReports = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerMonthlyReports;
    return learnerMonthlyReports.filter(
      (r) => r.studentId === selectedLearnerStudentId
    );
  }, [learnerMonthlyReports, selectedLearnerStudentId]);

  const scopedLearnerAnnouncements = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerAnnouncements;
    return learnerAnnouncements.filter(
      (a) => a.audience !== 'student' || a.studentId === selectedLearnerStudentId
    );
  }, [learnerAnnouncements, selectedLearnerStudentId]);

  const scopedLearnerEnrollments = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerEnrollments;
    return learnerEnrollments.filter((e) => e.studentId === selectedLearnerStudentId);
  }, [learnerEnrollments, selectedLearnerStudentId]);

  const scopedLearnerCurricula = useMemo(() => {
    if (selectedLearnerStudentId === 'all') return learnerCurricula;
    return learnerCurricula.filter((c) => c.studentId === selectedLearnerStudentId);
  }, [learnerCurricula, selectedLearnerStudentId]);

  // Report blocked unauthorized portal access attempts to security telemetry (deduplicated per route)
  const blockedPortalType = useMemo(() => {
    if (!user || !emailVerified || !platformUser || platformUser.status !== PlatformAccountStatus.ACTIVE) {
      return null;
    }
    const role = platformUser.role;
    const scopes = platformUser.adminScopes ?? NONE_ADMIN_SCOPES;
    if (
      (role === PlatformRole.STUDENT || role === PlatformRole.PARENT) &&
      (requestedRoute.area === 'owner' ||
        requestedRoute.area === 'admin' ||
        requestedRoute.area === 'teacher')
    ) {
      return 'learner_attempted_staff_route';
    }
    if (
      role === PlatformRole.TEACHER &&
      (requestedRoute.area === 'owner' ||
        requestedRoute.area === 'admin' ||
        requestedRoute.tab === 'owner-admin' ||
        requestedRoute.tab === 'admin-console' ||
        requestedRoute.tab === 'access-codes')
    ) {
      return 'teacher_attempted_admin_route';
    }
    if (
      role === PlatformRole.ADMIN &&
      (requestedRoute.area === 'owner' || requestedRoute.tab === 'owner-admin')
    ) {
      return 'admin_attempted_owner_route';
    }
    if (
      role === PlatformRole.ADMIN &&
      requestedRoute.tab === 'access-codes' &&
      !scopes.canManageAccessCodes
    ) {
      return 'admin_attempted_unscoped_route';
    }
    return null;
  }, [user, emailVerified, platformUser, requestedRoute]);

  useEffect(() => {
    if (!blockedPortalType || !user) return;
    const sig = `${user.uid}:${blockedPortalType}:${requestedRoute.rawPath}`;
    if (reportedSecurityRef.current === sig) return;
    reportedSecurityRef.current = sig;
    void reportSecurityEventBestEffort(user, {
      eventType: blockedPortalType,
      attemptedPath: requestedRoute.rawPath,
      details: `${platformUser?.email || user.email || user.uid} (${platformUser?.role || 'user'}) blocked from ${requestedRoute.rawPath}`,
    });
  }, [blockedPortalType, user, platformUser, requestedRoute.rawPath]);

  const handleSignOut = async () => {
    resetAllWorkspaceState();
    await purgeSensitiveCachesOnAuthChange();
    await signOut(auth);
  };

  if (!isOnline) {
    if (offlinePublicPreview && entryMode === 'public' && !requestedRoute.area) {
      return (
        <>
          <PWAStatusBanner
            isOnline={isOnline}
            onRecheckConnection={recheckConnection}
            checkingConnection={checkingConnection}
          />
          <PortalEntryView
            mode="public"
            onChangeMode={handleChangeEntryMode}
            firebaseUser={null}
            platformUser={null}
            pendingTeacherInvite={null}
            teacherApplication={null}
            platformSettings={platformSettings}
            onAuthResolved={refreshPlatformResolution}
            onSignOut={handleSignOut}
          />
        </>
      );
    }

    if (user || entryMode !== 'public' || requestedRoute.area !== null) {
      return (
        <>
          <PWAStatusBanner
            isOnline={isOnline}
            onRecheckConnection={recheckConnection}
            checkingConnection={checkingConnection}
          />
          <OfflineProtectedGate
            brandName={platformSettings.platformName}
            checking={checkingConnection}
            onRetry={recheckConnection}
            onGoPublicOffline={() => {
              clearRestrictedRouteUrl();
              setOfflinePublicPreview(true);
            }}
          />
        </>
      );
    }
  }

  if (!authReady || (user && emailVerified && platformResolving && !platformUser)) {
    return (
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Loading {platformSettings.platformName}...
        </div>
      </div>
    );
  }

  if (
    !user ||
    !emailVerified ||
    !platformUser ||
    platformUser.status !== PlatformAccountStatus.ACTIVE
  ) {
    return (
      <>
        <PWAStatusBanner
          isOnline={isOnline}
          onRecheckConnection={recheckConnection}
          checkingConnection={checkingConnection}
        />
        <PortalEntryView
          mode={entryMode}
          onChangeMode={handleChangeEntryMode}
          firebaseUser={user}
          platformUser={platformUser}
          pendingTeacherInvite={pendingTeacherInvite}
          teacherApplication={teacherApplication}
          platformSettings={platformSettings}
          onAuthResolved={refreshPlatformResolution}
          onSignOut={handleSignOut}
        />
      </>
    );
  }

  // --- EXPLICIT ROUTE-LEVEL RBAC GUARDS (FAIL CLOSED) ---
  const isOwnerUser =
    platformUser.role === PlatformRole.OWNER || isBootstrapOwnerEmail(user.email);
  const isAdminUser = platformUser.role === PlatformRole.ADMIN;
  const isTeacherUser = platformUser.role === PlatformRole.TEACHER;
  const isLearnerUser =
    platformUser.role === PlatformRole.STUDENT ||
    platformUser.role === PlatformRole.PARENT;
  const currentAdminScopes = platformUser.adminScopes ?? NONE_ADMIN_SCOPES;

  if (
    isLearnerUser &&
    (requestedRoute.area === 'owner' ||
      requestedRoute.area === 'admin' ||
      requestedRoute.area === 'teacher')
  ) {
    return (
      <AccessDeniedView
        title="Restricted Staff & Administrative Route"
        reason="Student and Parent accounts are scoped strictly to the Learner Portal and cannot access Teacher, Admin, or Owner administration routes."
        requestedArea={requestedRoute.rawPath}
        userEmail={platformUser.email || user.email}
        userRoleLabel={platformUser.role}
        brandName={platformSettings.platformName}
        returnLabel="Return to Learner Portal"
        onReturnToPortal={clearRestrictedRouteUrl}
        onSignOut={handleSignOut}
      />
    );
  }

  if (
    isTeacherUser &&
    (requestedRoute.area === 'owner' ||
      requestedRoute.area === 'admin' ||
      requestedRoute.tab === 'owner-admin' ||
      requestedRoute.tab === 'admin-console' ||
      requestedRoute.tab === 'access-codes')
  ) {
    return (
      <AccessDeniedView
        title="Administrative Privileges Required"
        reason="Instructor accounts cannot access the Admin Console, Owner Governance Console, or Learner Access Code administration."
        requestedArea={requestedRoute.rawPath}
        userEmail={platformUser.email || user.email}
        userRoleLabel="Teacher"
        brandName={platformSettings.platformName}
        returnLabel="Return to Teacher Dashboard"
        onReturnToPortal={() => {
          clearRestrictedRouteUrl();
          setActiveTab('dashboard');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  if (
    isAdminUser &&
    (requestedRoute.area === 'owner' || requestedRoute.tab === 'owner-admin')
  ) {
    return (
      <AccessDeniedView
        title="Owner Console Restricted"
        reason="Only the Platform Owner can access Owner Governance, gateway credentials, payment refunds, user role promotions, or platform-wide settings."
        requestedArea={requestedRoute.rawPath}
        userEmail={platformUser.email || user.email}
        userRoleLabel="Admin"
        brandName={platformSettings.platformName}
        returnLabel="Return to Admin Console"
        onReturnToPortal={() => {
          clearRestrictedRouteUrl();
          setActiveTab('admin-console');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  if (
    isAdminUser &&
    requestedRoute.tab === 'access-codes' &&
    !currentAdminScopes.canManageAccessCodes
  ) {
    return (
      <AccessDeniedView
        title="Access Code Scope Not Granted"
        reason="Your administrator account has not been granted the Learner Access Code management scope. Contact the Platform Owner if you need access."
        requestedArea={requestedRoute.rawPath}
        userEmail={platformUser.email || user.email}
        userRoleLabel="Admin"
        brandName={platformSettings.platformName}
        returnLabel="Return to Admin Console"
        onReturnToPortal={() => {
          clearRestrictedRouteUrl();
          setActiveTab('admin-console');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  // --- LEARNER PORTAL (Students & Parents) ---
  if (isLearnerUser) {
    const today = todayIsoDate();
    const pendingHwCount = scopedLearnerHomework.filter(
      (h) => getEffectiveHomeworkStatus(h, today) !== 'completed'
    ).length;
    const overdueHwCount = scopedLearnerHomework.filter(
      (h) => getEffectiveHomeworkStatus(h, today) === 'overdue'
    ).length;
    const upcomingCount = scopedLearnerPlans.filter(
      (p) => isScheduledLessonStatus(p.status) && p.scheduledDate >= today
    ).length;
    const approvedMonthlyCount = scopedLearnerMonthlyReports.filter(
      (r) => r.status === MonthlyReportStatus.APPROVED
    ).length;
    const unreadPaymentCount =
      platformUser.role === PlatformRole.PARENT
        ? parentNotifications.filter((n) => !n.read).length
        : 0;
    const alertCount =
      overdueHwCount +
      upcomingCount +
      approvedMonthlyCount +
      unreadPaymentCount +
      scopedLearnerAnnouncements.length;

    return (
      <>
        <PWAStatusBanner
          isOnline={isOnline}
          onRecheckConnection={recheckConnection}
          checkingConnection={checkingConnection}
        />
        <LearnerPortalShell
          activeTab={learnerTab}
          onSelectTab={setLearnerTab}
          platformUser={platformUser}
        platformSettings={platformSettings}
        linkedStudents={learnerStudents}
        selectedStudentId={selectedLearnerStudentId}
        onSelectStudentId={setSelectedLearnerStudentId}
        pendingHomeworkCount={pendingHwCount}
        alertCount={alertCount}
        unreadPaymentCount={unreadPaymentCount}
        onSignOut={handleSignOut}
      >
        {workspaceError && (
          <div
            role="alert"
            className="no-print mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-3"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{workspaceError}</span>
          </div>
        )}

        {learnerTab === 'dashboard' && (
          <LearnerDashboardView
            firebaseUser={user}
            platformUser={platformUser}
            linkedStudents={scopedLearnerStudents}
            lessonPlans={scopedLearnerPlans}
            homework={scopedLearnerHomework}
            resources={scopedLearnerResources}
            integrationResources={scopedLearnerIntResources}
            aiReports={scopedLearnerAiReports}
            monthlyReports={scopedLearnerMonthlyReports}
            announcements={scopedLearnerAnnouncements}
            linkRequests={learnerLinkRequests}
            enrollments={scopedLearnerEnrollments}
            loading={workspaceLoading}
            onNavigate={setLearnerTab}
            onSelectStudentId={setSelectedLearnerStudentId}
            claimBanner={learnerAccessCodeBanner}
            onDismissClaimBanner={() => setLearnerAccessCodeBanner(null)}
          />
        )}

        {learnerTab === 'enrol' && platformUser.role === PlatformRole.PARENT && (
          <ParentEnrolmentView
            firebaseUser={user}
            platformUser={platformUser}
            platformSettings={platformSettings}
            linkedStudents={learnerStudents}
            courses={catalogCourses}
            templates={curriculumTemplates}
            pricingList={programmePricing}
            enrollments={learnerEnrollments}
            gatewayConfig={gatewayConfig}
            onEnrolmentCompleted={(enrollmentId) => {
              if (enrollmentId) {
                setSelectedLearnerEnrollmentId(enrollmentId);
              }
              setLearnerTab('curriculum');
            }}
            onOpenEnrolledScheme={(enrollmentId) => {
              setSelectedLearnerEnrollmentId(enrollmentId);
              setLearnerTab('curriculum');
            }}
          />
        )}

        {learnerTab === 'payments' && platformUser.role === PlatformRole.PARENT && (
          <ParentPaymentsView
            firebaseUser={user}
            platformUser={platformUser}
            platformName={platformSettings.platformName || 'ZetaHub Acad'}
            students={learnerStudents}
            courses={catalogCourses}
            pricingList={programmePricing}
            templates={curriculumTemplates}
            enrollments={learnerEnrollments}
            agreements={parentAgreements}
            transactions={parentTransactions}
            notifications={parentNotifications}
            verificationBanner={paymentVerifyBanner}
            onDismissBanner={() => setPaymentVerifyBanner(null)}
            onGoToEnrol={() => setLearnerTab('enrol')}
          />
        )}

        {learnerTab === 'curriculum' && (
          <LearnerCurriculumView
            linkedStudents={scopedLearnerStudents}
            enrollments={scopedLearnerEnrollments}
            curricula={scopedLearnerCurricula}
            initialEnrollmentId={selectedLearnerEnrollmentId}
          />
        )}

        {learnerTab === 'schedule' && (
          <LearnerScheduleView lessonPlans={scopedLearnerPlans} />
        )}

        {learnerTab === 'homework' && (
          <LearnerHomeworkView homework={scopedLearnerHomework} />
        )}

        {learnerTab === 'resources' && (
          <LearnerResourcesView
            resources={scopedLearnerResources}
            integrationResources={scopedLearnerIntResources}
          />
        )}

        {learnerTab === 'reports' && (
          <LearnerReportsView
            monthlyReports={scopedLearnerMonthlyReports}
            aiReports={scopedLearnerAiReports}
          />
        )}

        {learnerTab === 'achievements' && (
          <LearnerAchievementsView
            linkedStudents={scopedLearnerStudents}
            lessonPlans={scopedLearnerPlans}
            homework={scopedLearnerHomework}
            aiReports={scopedLearnerAiReports}
            monthlyReports={scopedLearnerMonthlyReports}
          />
        )}

        {learnerTab === 'notifications' && (
          <LearnerNotificationsView
            announcements={scopedLearnerAnnouncements}
            lessonPlans={scopedLearnerPlans}
            homework={scopedLearnerHomework}
            monthlyReports={scopedLearnerMonthlyReports}
          />
        )}

        {learnerTab === 'profile' && (
          <LearnerProfileView
            firebaseUser={user}
            platformUser={platformUser}
            linkedStudents={learnerStudents}
            linkRequests={learnerLinkRequests}
          />
        )}
      </LearnerPortalShell>
      </>
    );
  }

  // --- TEACHER, ADMIN & OWNER PORTAL ---
  const activeStaffStudents = isOwnerUser
    ? ownerStudents.length > 0
      ? ownerStudents
      : students
    : isAdminUser
      ? adminStudents
      : students;
  const activeStaffEnrollments = isOwnerUser
    ? ownerEnrollments.length > 0
      ? ownerEnrollments
      : enrollments
    : isAdminUser
      ? adminEnrollments
      : enrollments;
  const activeStaffCurricula = isOwnerUser
    ? ownerCurricula.length > 0
      ? ownerCurricula
      : curricula
    : isAdminUser
      ? adminCurricula
      : curricula;
  const canManageAccessCodes =
    isOwnerUser || (isAdminUser && Boolean(currentAdminScopes.canManageAccessCodes));

  const hasLiveClass = classReports.some(
    (r) => r.status === ClassReportStatus.IN_PROGRESS
  );
  const selectedStudent = selectedStudentId
    ? activeStaffStudents.find((s) => s.id === selectedStudentId) ?? null
    : null;
  const teacherName =
    platformUser.displayName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    (isAdminUser ? 'Admin' : 'Teacher');
  const pendingLinkRequestsCount = linkRequests.filter(
    (r) => r.status === LearnerLinkRequestStatus.PENDING
  ).length;

  const handleSelectTab = (tab: NavTab) => {
    if (!isStaffTabPermitted(tab, platformUser)) return;
    setActiveTab(tab);
    setSelectedStudentId(null);
  };

  const handleOpenIntegrations = (
    subTab: 'catalog' | 'miro' | 'config' = 'catalog'
  ) => {
    if (!isStaffTabPermitted('integrations', platformUser)) return;
    setIntegrationsSubTab(subTab);
    setSelectedStudentId(null);
    setActiveTab('integrations');
  };

  const handleOpenStudent = (studentId: string) => {
    if (!isStaffTabPermitted('students', platformUser)) return;
    setSelectedStudentId(studentId);
    setActiveTab('students');
  };

  const handleStartClassFromPlan = (plan: LessonPlan) => {
    if (!isStaffTabPermitted('class-sessions', platformUser)) return;
    setStartClassPrefill({
      studentId: plan.studentId,
      subject: plan.subject,
      topic: plan.topic,
      lessonPlanId: plan.id,
    });
    setSelectedStudentId(null);
    setActiveTab('class-sessions');
  };

  const handleStartClassFromStudent = (student: Student) => {
    if (!isStaffTabPermitted('class-sessions', platformUser)) return;
    setStartClassPrefill({
      studentId: student.id,
      subject: student.subjects[0] ?? Subject.TECHNOLOGY,
    });
    setSelectedStudentId(null);
    setActiveTab('class-sessions');
  };

  const handlePlanLessonFromStudent = (student: Student) => {
    if (!isStaffTabPermitted('lesson-plans', platformUser)) return;
    setPreselectedPlanStudent(student);
    setSelectedStudentId(null);
    setActiveTab('lesson-plans');
  };

  const handleOpenLessonPlan = (plan: LessonPlan) => {
    if (!isStaffTabPermitted('lesson-plans', platformUser)) return;
    setSelectedLessonPlanId(plan.id);
    setSelectedStudentId(null);
    setActiveTab('lesson-plans');
  };

  const handleOpenClassReport = (report: ClassReport) => {
    if (!isStaffTabPermitted('class-sessions', platformUser)) return;
    setSelectedClassReportId(report.id);
    setSelectedAiReportId(null);
    setSelectedStudentId(null);
    setActiveTab('class-sessions');
  };

  const handleOpenAiReport = (aiReport: ApprovedAiReport) => {
    if (!isStaffTabPermitted('class-sessions', platformUser)) return;
    setSelectedAiReportId(aiReport.id);
    setSelectedClassReportId(null);
    setSelectedStudentId(null);
    setActiveTab('class-sessions');
  };

  const handleQuickHomeworkStatus = async (
    item: Homework,
    nextStatus: HomeworkStatus
  ) => {
    const needsSubmittedDate =
      (nextStatus === HomeworkStatus.SUBMITTED ||
        nextStatus === HomeworkStatus.UNDER_REVIEW ||
        nextStatus === HomeworkStatus.COMPLETED) &&
      !item.submittedDate;

    await updateHomework(item.id, {
      status: nextStatus,
      ...(needsSubmittedDate ? { submittedDate: todayIsoDate() } : {}),
    });
  };

  const handleOpenHomework = (item: Homework) => {
    if (!isStaffTabPermitted('homework', platformUser)) return;
    setSelectedHomeworkId(item.id);
    setHomeworkStatusFilter('all');
    setHomeworkDueDatePreset('all');
    setSelectedStudentId(null);
    setActiveTab('homework');
  };

  const handleOpenHomeworkFilter = (opts: {
    status?: 'all' | CanonicalHomeworkStatus;
    dueDatePreset?: HomeworkDueDateFilter;
  }) => {
    if (!isStaffTabPermitted('homework', platformUser)) return;
    setSelectedHomeworkId(null);
    setHomeworkStatusFilter(opts.status ?? 'all');
    setHomeworkDueDatePreset(opts.dueDatePreset ?? 'all');
    setSelectedStudentId(null);
    setActiveTab('homework');
  };

  const handleOpenMonthlyReport = (report: MonthlyReport) => {
    if (!isStaffTabPermitted('monthly-reports', platformUser)) return;
    setSelectedMonthlyReportId(report.id);
    setMonthlyReportStudentId(null);
    setSelectedStudentId(null);
    setActiveTab('monthly-reports');
  };

  const handleGenerateMonthlyReportFromStudent = (student: Student) => {
    if (!isStaffTabPermitted('monthly-reports', platformUser)) return;
    setSelectedMonthlyReportId(null);
    setMonthlyReportStudentId(student.id);
    setSelectedStudentId(null);
    setActiveTab('monthly-reports');
  };

  return (
    <>
      <PWAStatusBanner
        isOnline={isOnline}
        onRecheckConnection={recheckConnection}
        checkingConnection={checkingConnection}
      />
      <div className="min-h-screen bg-[#F8F7FC] dark:bg-[#0B0F1C] text-[#172033] dark:text-slate-100 flex flex-col lg:flex-row transition-colors duration-150">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        user={user}
        platformUser={platformUser}
        platformSettings={platformSettings}
        pendingLinkRequestsCount={pendingLinkRequestsCount}
        onSignOut={handleSignOut}
        hasLiveClass={hasLiveClass}
      />

      <main className="flex-1 min-w-0 px-3 py-4 sm:p-6 lg:p-8 print:p-0">
        <div className="max-w-6xl mx-auto">
          {workspaceError && (
            <div
              role="alert"
              className="no-print mb-6 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-sm text-rose-700 dark:text-rose-300 flex items-start gap-3"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{workspaceError}</span>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              teacherName={teacherName}
              timezone={platformUser.timezone}
              isOwner={isOwnerUser}
              isAdmin={isAdminUser}
              canManageAccessCodes={canManageAccessCodes}
              permissions={platformUser.permissions}
              students={activeStaffStudents}
              lessonPlans={lessonPlans}
              classReports={classReports}
              homework={homework}
              enrollments={activeStaffEnrollments}
              announcements={staffAnnouncements}
              pendingLinkRequestsCount={
                isOwnerUser ||
                (isAdminUser && currentAdminScopes.canManageLinkRequests) ||
                platformUser.permissions.canManageStudents
                  ? pendingLinkRequestsCount
                  : 0
              }
              loading={workspaceLoading}
              onNavigate={handleSelectTab}
              onOpenAnalytics={() => {
                if (!isStaffTabPermitted('monthly-reports', platformUser)) return;
                setReportsSectionTab('analytics');
                setSelectedStudentId(null);
                setActiveTab('monthly-reports');
              }}
              onOpenStudent={handleOpenStudent}
              onStartClassFromPlan={handleStartClassFromPlan}
              onQuickHomeworkStatus={handleQuickHomeworkStatus}
              onOpenHomework={handleOpenHomework}
              onOpenHomeworkFilter={handleOpenHomeworkFilter}
            />
          )}

          {activeTab === 'admin-console' &&
            isStaffTabPermitted('admin-console', platformUser) && (
              <AdminDashboardView
                firebaseUser={user}
                admin={platformUser}
                platformSettings={platformSettings}
                students={activeStaffStudents}
                courses={catalogCourses}
                templates={curriculumTemplates}
                enrollments={activeStaffEnrollments}
                curricula={activeStaffCurricula}
                pricingList={programmePricing}
                pricingHistory={pricingHistory}
                paymentAgreements={ownerAgreements}
                paymentTransactions={ownerTransactions}
                linkRequests={linkRequests}
                accessCodes={accessCodes}
                teacherApplications={teacherApplications}
                staffNotifications={staffNotifications}
                onOpenStudent={handleOpenStudent}
              />
            )}

          {activeTab === 'access-codes' &&
            isStaffTabPermitted('access-codes', platformUser) && (
              <AccessCodeManagementView
                firebaseUser={user}
                staffUser={platformUser}
                students={activeStaffStudents}
                accessCodes={accessCodes}
                onOpenStudent={handleOpenStudent}
              />
            )}

          {activeTab === 'students' &&
            isStaffTabPermitted('students', platformUser) &&
            !selectedStudent && (
              <StudentsView
                teacherId={user.uid}
                students={activeStaffStudents}
                classReports={classReports}
                homework={homework}
                loading={workspaceLoading}
                platformSettings={platformSettings}
                enrollments={activeStaffEnrollments}
                courses={catalogCourses}
                templates={curriculumTemplates}
                onOpenProfile={handleOpenStudent}
              />
            )}

          {activeTab === 'students' &&
            isStaffTabPermitted('students', platformUser) &&
            selectedStudent && (
              <StudentProfileView
                teacherId={user.uid}
                firebaseUser={user}
                student={selectedStudent}
                lessonPlans={lessonPlans}
                classReports={classReports}
                aiReports={aiReports}
                homework={homework}
                resources={resources}
                monthlyReports={monthlyReports}
                onBack={() => setSelectedStudentId(null)}
                onStartClass={handleStartClassFromStudent}
                onPlanLesson={handlePlanLessonFromStudent}
                onOpenLessonPlan={handleOpenLessonPlan}
                onOpenClassReport={handleOpenClassReport}
                onOpenAiReport={handleOpenAiReport}
                onOpenMonthlyReport={handleOpenMonthlyReport}
                onGenerateMonthlyReport={handleGenerateMonthlyReportFromStudent}
                integrations={integrations}
                integrationResources={integrationResources}
                onOpenMiroSetup={() => handleOpenIntegrations('miro')}
                platformUser={platformUser}
                studentInvites={studentInvites}
                accessCodes={accessCodes}
                linkRequests={linkRequests}
                courses={catalogCourses}
                templates={curriculumTemplates}
                enrollments={activeStaffEnrollments}
                curricula={activeStaffCurricula}
                platformSettings={platformSettings}
                onOpenCoursesCatalogue={() => handleSelectTab('courses')}
              />
            )}

          {activeTab === 'courses' &&
            isStaffTabPermitted('courses', platformUser) && (
              <CourseCatalogueView
                staffUid={user.uid}
                isOwner={isOwnerUser}
                canRunMigration={isOwnerUser || isAdminUser}
                courses={catalogCourses}
                templates={curriculumTemplates}
                enrollments={activeStaffEnrollments}
                curricula={activeStaffCurricula}
                students={activeStaffStudents}
                classReports={isOwnerUser && ownerClassReports.length > 0 ? ownerClassReports : classReports}
                lessonPlans={isOwnerUser && ownerLessonPlans.length > 0 ? ownerLessonPlans : lessonPlans}
                homework={isOwnerUser && ownerHomework.length > 0 ? ownerHomework : homework}
                platformSettings={platformSettings}
                onOpenStudent={handleOpenStudent}
              />
            )}

          {activeTab === 'lesson-plans' &&
            isStaffTabPermitted('lesson-plans', platformUser) && (
              <LessonPlansView
                teacherId={user.uid}
                students={students}
                lessonPlans={lessonPlans}
                loading={workspaceLoading}
                preselectedStudent={preselectedPlanStudent}
                onClearPreselectedStudent={() => setPreselectedPlanStudent(null)}
                initialPlanId={selectedLessonPlanId}
                onClearInitialPlanId={() => setSelectedLessonPlanId(null)}
                onStartClassFromPlan={handleStartClassFromPlan}
                integrations={integrations}
                integrationResources={integrationResources}
                onOpenIntegrations={handleOpenIntegrations}
              />
            )}

          {activeTab === 'class-sessions' &&
            isStaffTabPermitted('class-sessions', platformUser) && (
              <ClassDocumentationView
                teacherId={user.uid}
                students={students}
                lessonPlans={lessonPlans}
                classReports={classReports}
                aiReports={aiReports}
                loading={workspaceLoading}
                prefill={startClassPrefill}
                onClearPrefill={() => setStartClassPrefill(null)}
                initialReportId={selectedClassReportId}
                onClearInitialReportId={() => setSelectedClassReportId(null)}
                initialAiReportId={selectedAiReportId}
                onClearInitialAiReportId={() => setSelectedAiReportId(null)}
                integrations={integrations}
                integrationResources={integrationResources}
                captureSessions={captureSessions}
                capturedActivities={capturedActivities}
                onOpenMiroSetup={() => handleOpenIntegrations('miro')}
              />
            )}

          {activeTab === 'homework' &&
            isStaffTabPermitted('homework', platformUser) && (
              <HomeworkView
                teacherId={user.uid}
                students={students}
                lessonPlans={lessonPlans}
                classReports={classReports}
                homework={homework}
                loading={workspaceLoading}
                initialHomeworkId={selectedHomeworkId}
                onClearInitialHomeworkId={() => setSelectedHomeworkId(null)}
                initialStatusFilter={homeworkStatusFilter}
                onClearInitialStatusFilter={() => setHomeworkStatusFilter(undefined)}
                initialDueDatePreset={homeworkDueDatePreset}
                onClearInitialDueDatePreset={() => setHomeworkDueDatePreset(undefined)}
                onOpenStudent={handleOpenStudent}
                integrations={integrations}
                integrationResources={integrationResources}
              />
            )}

          {activeTab === 'monthly-reports' &&
            isStaffTabPermitted('monthly-reports', platformUser) && (
              <MonthlyReportsView
                teacherId={user.uid}
                teacherName={teacherName}
                students={students}
                lessonPlans={lessonPlans}
                classReports={classReports}
                aiReports={aiReports}
                homework={homework}
                monthlyReports={monthlyReports}
                enrollments={activeStaffEnrollments}
                curricula={activeStaffCurricula}
                loading={workspaceLoading}
                initialStudentId={monthlyReportStudentId}
                onClearInitialStudentId={() => setMonthlyReportStudentId(null)}
                initialReportId={selectedMonthlyReportId}
                onClearInitialReportId={() => setSelectedMonthlyReportId(null)}
                initialSection={reportsSectionTab}
                onClearInitialSection={() => setReportsSectionTab(null)}
                onOpenStudent={handleOpenStudent}
                onNavigate={handleSelectTab}
              />
            )}

          {activeTab === 'integrations' &&
            isStaffTabPermitted('integrations', platformUser) && (
              <IntegrationsView
                teacherId={user.uid}
                students={students}
                lessonPlans={lessonPlans}
                integrations={integrations}
                integrationResources={integrationResources}
                loading={workspaceLoading}
                initialSubTab={integrationsSubTab}
                onClearInitialSubTab={() => setIntegrationsSubTab(null)}
                onStartClassWithBoard={(opts) => {
                  setStartClassPrefill(opts);
                  setSelectedStudentId(null);
                  setActiveTab('class-sessions');
                }}
              />
            )}

          {activeTab === 'announcements' && (
            <AnnouncementsView
              platformUser={platformUser}
              students={students}
              staffUsers={ownerUsers}
              announcements={staffAnnouncements}
            />
          )}

          {activeTab === 'profile' && (
            <TeacherProfileView
              platformUser={platformUser}
              studentsCount={activeStaffStudents.length}
              onOpenOwnerConsole={
                isOwnerUser ? () => handleSelectTab('owner-admin') : undefined
              }
              onOpenAdminConsole={
                isAdminUser || isOwnerUser
                  ? () => handleSelectTab('admin-console')
                  : undefined
              }
            />
          )}

          {activeTab === 'owner-admin' && isOwnerUser && (
            <OwnerAdminView
              firebaseUser={user}
              owner={platformUser}
              platformSettings={platformSettings}
              users={ownerUsers}
              teacherInvites={ownerTeacherInvites}
              allStudents={ownerStudents.length > 0 ? ownerStudents : students}
              allLessonPlans={
                ownerLessonPlans.length > 0 ? ownerLessonPlans : lessonPlans
              }
              allClassReports={
                ownerClassReports.length > 0 ? ownerClassReports : classReports
              }
              allHomework={ownerHomework.length > 0 ? ownerHomework : homework}
              allAiReports={ownerAiReports.length > 0 ? ownerAiReports : aiReports}
              allMonthlyReports={
                ownerMonthlyReports.length > 0
                  ? ownerMonthlyReports
                  : monthlyReports
              }
              allEnrollments={
                ownerEnrollments.length > 0 ? ownerEnrollments : enrollments
              }
              allCurricula={
                ownerCurricula.length > 0 ? ownerCurricula : curricula
              }
              allCoursesCount={catalogCourses.length}
              allCourses={catalogCourses}
              pricingList={programmePricing}
              pricingHistory={pricingHistory}
              paymentAgreements={ownerAgreements}
              paymentTransactions={ownerTransactions}
              gatewayConfigDoc={gatewayConfig}
              linkRequests={linkRequests}
              accessCodes={accessCodes}
              teacherApplications={teacherApplications}
              staffNotifications={staffNotifications}
              auditLogs={auditLogs}
            />
          )}
        </div>
      </main>
    </div>
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <WorkspaceApp />
      </ErrorBoundary>
    </ThemeProvider>
  );
}
