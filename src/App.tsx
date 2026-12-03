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
  DEFAULT_PLATFORM_SETTINGS,
  isBootstrapOwnerEmail,
  reconcileStudentLearnerAccess,
  resolvePlatformUser,
  subscribeLearnerLinkRequests,
  subscribeLearnerWorkspace,
  subscribeOwnPlatformUser,
  subscribeOwnerGovernance,
  subscribePlatformSettings,
  subscribeStaffAnnouncements,
  subscribeStudentInvites,
} from './lib/platformService';
import {
  ensureCatalogueAndTemplatesSeeded,
  subscribeCourseCatalogue,
  subscribeCurriculumTemplates,
  subscribeTeacherCurricula,
  subscribeTeacherEnrollments,
} from './lib/curriculumService';
import {
  ClassReportStatus,
  getEffectiveHomeworkStatus,
  HomeworkStatus,
  isScheduledLessonStatus,
  LearnerLinkRequestStatus,
  MonthlyReportStatus,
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
  type LearnerLinkRequest,
  type LearnerNavTab,
  type LessonPlan,
  type MonthlyReport,
  type NavTab,
  type PlatformAnnouncement,
  type PlatformSettings,
  type PlatformUser,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type StudentInvite,
  type StudentResource,
  type TeacherIntegration,
  type TeacherInvite,
} from './types/teaching';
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
import { PortalEntryView, type EntryMode } from './components/PortalEntryView';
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
import { ThemeProvider } from './lib/theme';

function readInitialEntryMode(): EntryMode {
  if (typeof window === 'undefined') return 'public';
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const portalParam = params.get('portal')?.toLowerCase();
  if (hash.includes('teacher') || portalParam === 'teacher') return 'teacher';
  if (hash.includes('learner') || portalParam === 'learner') return 'learner';
  return 'public';
}

function isStaffTabPermitted(tab: NavTab, user: PlatformUser): boolean {
  if (user.role === PlatformRole.OWNER) return true;
  if (tab === 'owner-admin') return false;
  switch (tab) {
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
    default:
      return true;
  }
}

function WorkspaceApp() {
  const [entryMode, setEntryMode] = useState<EntryMode>(readInitialEntryMode);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [platformResolving, setPlatformResolving] = useState(false);
  const [platformUser, setPlatformUser] = useState<PlatformUser | null>(null);
  const [pendingTeacherInvite, setPendingTeacherInvite] = useState<TeacherInvite | null>(null);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(
    DEFAULT_PLATFORM_SETTINGS
  );

  // Teacher / Owner Admin Portal State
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

  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const lastReconcileSignatureRef = useRef<string>('');

  const handleChangeEntryMode = useCallback((nextMode: EntryMode) => {
    setEntryMode(nextMode);
    if (typeof window !== 'undefined') {
      const targetHash = nextMode === 'public' ? '#/' : `#/${nextMode}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => setEntryMode(readInitialEntryMode());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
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
    setWorkspaceError(null);
    lastReconcileSignatureRef.current = '';
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setPlatformUser(null);
        setPendingTeacherInvite(null);
        setPlatformResolving(false);
        setPlatformSettings(DEFAULT_PLATFORM_SETTINGS);
        resetAllWorkspaceState();
      }
    });
    return () => unsub();
  }, [resetAllWorkspaceState]);

  const refreshPlatformResolution = useCallback(async () => {
    if (!auth.currentUser) return;
    setPlatformResolving(true);
    try {
      const res = await resolvePlatformUser(auth.currentUser);
      setPlatformUser(res.profile);
      setPendingTeacherInvite(res.pendingTeacherInvite);
    } catch (err) {
      setWorkspaceError(
        err instanceof Error ? err.message : 'Unable to resolve account role.'
      );
    } finally {
      setPlatformResolving(false);
    }
  }, []);

  // Resolve platformUser & subscribe to live settings + own profile once signed in
  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    setPlatformResolving(true);
    resolvePlatformUser(user)
      .then((res) => {
        if (cancelled) return;
        setPlatformUser(res.profile);
        setPendingTeacherInvite(res.pendingTeacherInvite);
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
  }, [authReady, user]);

  // Subscribe to appropriate portal workspace based on resolved role & status
  useEffect(() => {
    if (
      !authReady ||
      !user ||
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

      const unsubLearner = subscribeLearnerWorkspace(user.uid, {
        onStudents: (list) => {
          if (cancelled) return;
          setLearnerStudents(list);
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
      });

      const unsubReq = subscribeLearnerLinkRequests(
        user.uid,
        false,
        false,
        (reqs) => !cancelled && setLearnerLinkRequests(reqs)
      );

      return () => {
        cancelled = true;
        unsubLearner();
        unsubReq();
      };
    }

    // Teacher or Owner Staff Workspace
    const isBootstrapOwner = isBootstrapOwnerEmail(user.email);
    let cancelled = false;
    let unsubWorkspace: (() => void) | undefined;
    let unsubInvites: (() => void) | undefined;
    let unsubReq: (() => void) | undefined;
    let unsubStaffAnn: (() => void) | undefined;
    let unsubOwner: (() => void) | undefined;
    let unsubCatalogue: (() => void) | undefined;
    let unsubTemplates: (() => void) | undefined;
    let unsubEnrollments: (() => void) | undefined;
    let unsubCurricula: (() => void) | undefined;

    ensureTeacherAndPreloadedStudents(user, { isBootstrapOwner })
      .then(() => {
        if (cancelled) return;

        void ensureCatalogueAndTemplatesSeeded(user.uid);
        unsubCatalogue = subscribeCourseCatalogue(setCatalogCourses);
        unsubTemplates = subscribeCurriculumTemplates(setCurriculumTemplates);
        unsubEnrollments = subscribeTeacherEnrollments(user.uid, setEnrollments);
        unsubCurricula = subscribeTeacherCurricula(user.uid, setCurricula);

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

        unsubInvites = subscribeStudentInvites(
          user.uid,
          isBootstrapOwner,
          setStudentInvites
        );
        unsubReq = subscribeLearnerLinkRequests(
          user.uid,
          true,
          isBootstrapOwner,
          setLinkRequests
        );
        unsubStaffAnn = subscribeStaffAnnouncements(
          user.uid,
          isBootstrapOwner,
          setStaffAnnouncements
        );

        if (isBootstrapOwner) {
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
          });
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

    return () => {
      cancelled = true;
      unsubWorkspace?.();
      unsubInvites?.();
      unsubReq?.();
      unsubStaffAnn?.();
      unsubOwner?.();
      unsubCatalogue?.();
      unsubTemplates?.();
      unsubEnrollments?.();
      unsubCurricula?.();
    };
  }, [authReady, user, platformUser?.uid, platformUser?.role, platformUser?.status]);

  // Propagate newly invite-claimed learnerAccessUids on Student docs to child collections
  useEffect(() => {
    if (
      !platformUser ||
      platformUser.status !== PlatformAccountStatus.ACTIVE ||
      (platformUser.role !== PlatformRole.TEACHER &&
        platformUser.role !== PlatformRole.OWNER) ||
      students.length === 0
    ) {
      return;
    }

    const sig = students
      .map((s) => `${s.id}:${(s.learnerAccessUids ?? []).join(',')}`)
      .join('|');
    if (sig === lastReconcileSignatureRef.current) return;
    lastReconcileSignatureRef.current = sig;

    void reconcileStudentLearnerAccess(students);
  }, [platformUser, students]);

  // Keep selectedLearnerStudentId valid if linked children change
  useEffect(() => {
    if (
      selectedLearnerStudentId !== 'all' &&
      !learnerStudents.some((s) => s.id === selectedLearnerStudentId)
    ) {
      setSelectedLearnerStudentId('all');
    }
  }, [learnerStudents, selectedLearnerStudentId]);

  // Keep activeTab inside permitted teacher routes
  useEffect(() => {
    if (
      platformUser &&
      (platformUser.role === PlatformRole.TEACHER ||
        platformUser.role === PlatformRole.OWNER) &&
      !isStaffTabPermitted(activeTab, platformUser)
    ) {
      setActiveTab('dashboard');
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

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!authReady || (user && platformResolving && !platformUser)) {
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
    !platformUser ||
    platformUser.status !== PlatformAccountStatus.ACTIVE
  ) {
    return (
      <PortalEntryView
        mode={entryMode}
        onChangeMode={handleChangeEntryMode}
        firebaseUser={user}
        platformUser={platformUser}
        pendingTeacherInvite={pendingTeacherInvite}
        platformSettings={platformSettings}
        onAuthResolved={refreshPlatformResolution}
        onSignOut={handleSignOut}
      />
    );
  }

  // --- LEARNER PORTAL (Students & Parents) ---
  if (
    platformUser.role === PlatformRole.STUDENT ||
    platformUser.role === PlatformRole.PARENT
  ) {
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
    const alertCount =
      overdueHwCount +
      upcomingCount +
      approvedMonthlyCount +
      scopedLearnerAnnouncements.length;

    return (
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
          />
        )}

        {learnerTab === 'curriculum' && (
          <LearnerCurriculumView
            linkedStudents={scopedLearnerStudents}
            enrollments={scopedLearnerEnrollments}
            curricula={scopedLearnerCurricula}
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
    );
  }

  // --- TEACHER ADMINISTRATION & OWNER PORTAL ---
  const hasLiveClass = classReports.some(
    (r) => r.status === ClassReportStatus.IN_PROGRESS
  );
  const selectedStudent = selectedStudentId
    ? students.find((s) => s.id === selectedStudentId) ?? null
    : null;
  const teacherName =
    platformUser.displayName || user.displayName || user.email?.split('@')[0] || 'Teacher';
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

      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 print:p-0">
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
              isOwner={platformUser.role === PlatformRole.OWNER}
              permissions={platformUser.permissions}
              students={students}
              lessonPlans={lessonPlans}
              classReports={classReports}
              homework={homework}
              enrollments={enrollments}
              announcements={staffAnnouncements}
              pendingLinkRequestsCount={
                platformUser.role === PlatformRole.OWNER ||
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

          {activeTab === 'students' &&
            isStaffTabPermitted('students', platformUser) &&
            !selectedStudent && (
              <StudentsView
                teacherId={user.uid}
                students={students}
                classReports={classReports}
                homework={homework}
                loading={workspaceLoading}
                platformSettings={platformSettings}
                enrollments={enrollments}
                onOpenProfile={handleOpenStudent}
              />
            )}

          {activeTab === 'students' &&
            isStaffTabPermitted('students', platformUser) &&
            selectedStudent && (
              <StudentProfileView
                teacherId={user.uid}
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
                linkRequests={linkRequests}
                courses={catalogCourses}
                templates={curriculumTemplates}
                enrollments={enrollments}
                curricula={curricula}
                platformSettings={platformSettings}
                onOpenCoursesCatalogue={() => handleSelectTab('courses')}
              />
            )}

          {activeTab === 'courses' &&
            isStaffTabPermitted('courses', platformUser) && (
              <CourseCatalogueView
                staffUid={user.uid}
                isOwner={platformUser.role === PlatformRole.OWNER}
                courses={catalogCourses}
                templates={curriculumTemplates}
                enrollments={
                  platformUser.role === PlatformRole.OWNER && ownerEnrollments.length > 0
                    ? ownerEnrollments
                    : enrollments
                }
                curricula={
                  platformUser.role === PlatformRole.OWNER && ownerCurricula.length > 0
                    ? ownerCurricula
                    : curricula
                }
                students={
                  platformUser.role === PlatformRole.OWNER && ownerStudents.length > 0
                    ? ownerStudents
                    : students
                }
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
                enrollments={enrollments}
                curricula={curricula}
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
              studentsCount={students.length}
              onOpenOwnerConsole={
                platformUser.role === PlatformRole.OWNER
                  ? () => handleSelectTab('owner-admin')
                  : undefined
              }
            />
          )}

          {activeTab === 'owner-admin' &&
            platformUser.role === PlatformRole.OWNER && (
              <OwnerAdminView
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
                linkRequests={linkRequests}
                auditLogs={auditLogs}
              />
            )}
        </div>
      </main>
    </div>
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
