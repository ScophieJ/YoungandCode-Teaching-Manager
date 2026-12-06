import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  CheckCircle2,
  Crown,
  KeyRound,
  Link2,
  Plus,
  Save,
  Settings,
  ShieldAlert,
  Sliders,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  ClassReportStatus,
  CurriculumFrameworkId,
  DEFAULT_ADMIN_SCOPES,
  DEFAULT_TEACHER_PERMISSIONS,
  isHomeworkCompleted,
  LearnerLinkRequestStatus,
  LessonPlanStatus,
  MonthlyReportStatus,
  PlatformAccountStatus,
  PlatformRole,
  Subject,
  TeacherInviteStatus,
  UnderstandingLevel,
  type ActivityAuditLog,
  type AdminScopes,
  type ApprovedAiReport,
  type CatalogCourse,
  type ClassReport,
  type Homework,
  type LearnerAccessCode,
  type LearnerLinkRequest,
  type LessonPlan,
  type MonthlyReport,
  type PaymentAgreement,
  type PaymentGatewayConfig,
  type PaymentTransaction,
  type PlatformSettings,
  type PlatformUser,
  type PricingHistoryRecord,
  type ProgrammePricing,
  type StaffNotification,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type TeacherApplication,
  type TeacherInvite,
  type TeacherPermissions,
} from '../types/teaching';
import { CURRICULUM_FRAMEWORKS } from '../lib/courseCatalogueData';
import { useTimeAwareGreeting } from '../lib/greeting';
import {
  createTeacherInvite,
  isBootstrapOwnerEmail,
  reassignStudentTeachers,
  reviewLearnerLinkRequest,
  savePlatformSettings,
  updatePlatformUserAdmin,
  updateTeacherInvitePermissionsOrStatus,
} from '../lib/platformService';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  NAVY_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../lib/uiTokens';
import { VISUAL_ASSETS } from '../lib/visualAssets';
import { AccessCodeManagementView } from './AccessCodeManagementView';
import { DashboardHero } from './DashboardHero';
import { StaffNotificationsPanel } from './StaffNotificationsPanel';
import { AdminPricingManagementView } from './payments/AdminPricingManagementView';
import { AdminPaymentsDashboardView } from './payments/AdminPaymentsDashboardView';

export type OwnerTab =
  | 'welcome'
  | 'overview'
  | 'access-codes'
  | 'pricing'
  | 'payments'
  | 'teachers'
  | 'assignments'
  | 'requests'
  | 'notifications'
  | 'settings'
  | 'audit';

interface OwnerAdminViewProps {
  firebaseUser?: User;
  owner: PlatformUser;
  platformSettings: PlatformSettings;
  users: PlatformUser[];
  teacherInvites: TeacherInvite[];
  allStudents: Student[];
  allLessonPlans: LessonPlan[];
  allClassReports: ClassReport[];
  allHomework: Homework[];
  allAiReports: ApprovedAiReport[];
  allMonthlyReports: MonthlyReport[];
  allEnrollments?: StudentEnrollment[];
  allCurricula?: StudentCurriculum[];
  allCoursesCount?: number;
  allCourses?: CatalogCourse[];
  pricingList?: ProgrammePricing[];
  pricingHistory?: PricingHistoryRecord[];
  paymentAgreements?: PaymentAgreement[];
  paymentTransactions?: PaymentTransaction[];
  gatewayConfigDoc?: PaymentGatewayConfig | null;
  linkRequests: LearnerLinkRequest[];
  auditLogs: ActivityAuditLog[];
  accessCodes?: LearnerAccessCode[];
  teacherApplications?: TeacherApplication[];
  staffNotifications?: StaffNotification[];
  initialTab?: OwnerTab;
}

const PERMISSION_FIELDS: Array<{ key: keyof TeacherPermissions; label: string }> = [
  { key: 'canManageStudents', label: 'Students' },
  { key: 'canManageLessonPlans', label: 'Lesson Plans' },
  { key: 'canManageClassReports', label: 'Class Docs' },
  { key: 'canUseAiReports', label: 'AI Reports' },
  { key: 'canManageHomework', label: 'Homework' },
  { key: 'canManageMonthlyReports', label: 'Monthly Reports' },
  { key: 'canManageIntegrations', label: 'Integrations' },
];

const ADMIN_SCOPE_FIELDS: Array<{ key: keyof AdminScopes; label: string }> = [
  { key: 'canManageAccessCodes', label: 'Learner Access Codes' },
  { key: 'canManageStudents', label: 'Students' },
  { key: 'canManageCourses', label: 'Course Catalogue' },
  { key: 'canManageLinkRequests', label: 'Link Requests' },
  { key: 'canManagePricing', label: 'Programme Pricing' },
  { key: 'canManagePayments', label: 'Payments Ledger' },
  { key: 'canManageTeachers', label: 'Teacher Oversight' },
];

export function OwnerAdminView({
  firebaseUser,
  owner,
  platformSettings,
  users,
  teacherInvites,
  allStudents,
  allLessonPlans,
  allClassReports,
  allHomework,
  allAiReports,
  allMonthlyReports,
  allEnrollments = [],
  allCurricula = [],
  allCoursesCount = 0,
  allCourses = [],
  pricingList = [],
  pricingHistory = [],
  paymentAgreements = [],
  paymentTransactions = [],
  gatewayConfigDoc = null,
  linkRequests,
  auditLogs,
  accessCodes = [],
  teacherApplications = [],
  staffNotifications = [],
  initialTab = 'welcome',
}: OwnerAdminViewProps) {
  const [tab, setTab] = useState<OwnerTab>(initialTab);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);
  const {
    headline: ownerGreetingHeadline,
    formattedDate: ownerFormattedDate,
    timeZone: ownerTimeZone,
  } = useTimeAwareGreeting(owner.displayName, owner.timezone);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Invite Staff (Teacher or Admin) form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<PlatformRole.TEACHER | PlatformRole.ADMIN>(
    PlatformRole.TEACHER
  );
  const [invitePerms, setInvitePerms] = useState<TeacherPermissions>({
    ...DEFAULT_TEACHER_PERMISSIONS,
  });
  const [inviteAdminScopes, setInviteAdminScopes] = useState<AdminScopes>({
    ...DEFAULT_ADMIN_SCOPES,
  });
  const [inviting, setInviting] = useState(false);

  // User filter + permission/scope editor state
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | PlatformRole>('all');
  const [editingUserUid, setEditingUserUid] = useState<string | null>(null);
  const [editUserPerms, setEditUserPerms] = useState<TeacherPermissions>({
    ...DEFAULT_TEACHER_PERMISSIONS,
  });
  const [editUserScopes, setEditUserScopes] = useState<AdminScopes>({
    ...DEFAULT_ADMIN_SCOPES,
  });
  const [savingUser, setSavingUser] = useState(false);

  // Student assignment state per student
  const [assignmentDrafts, setAssignmentDrafts] = useState<
    Record<string, { primaryTeacherId: string; assignedTeacherIds: string[] }>
  >({});
  const [savingStudentId, setSavingStudentId] = useState<string | null>(null);

  // Link request selected target student
  const [requestTargetMap, setRequestTargetMap] = useState<Record<string, string>>({});
  const [reviewingReqId, setReviewingReqId] = useState<string | null>(null);

  // Platform Settings state
  const [platformName, setPlatformName] = useState(platformSettings.platformName);
  const [tagline, setTagline] = useState(platformSettings.tagline);
  const [supportEmail, setSupportEmail] = useState(platformSettings.supportEmail);
  const [registrationMode, setRegistrationMode] = useState<
    'open_learner_signup' | 'invite_only'
  >(platformSettings.registrationMode);
  const [globalBanner, setGlobalBanner] = useState(platformSettings.globalBanner);
  const [defaultSubjects, setDefaultSubjects] = useState<Subject[]>(
    platformSettings.defaultSubjects
  );
  const [defaultCountry, setDefaultCountry] = useState(
    platformSettings.defaultCountry ?? 'Nigeria'
  );
  const [defaultCurriculumFrameworkId, setDefaultCurriculumFrameworkId] =
    useState<CurriculumFrameworkId>(
      platformSettings.defaultCurriculumFrameworkId ?? CurriculumFrameworkId.NG_NERDC
    );
  const [savingSettings, setSavingSettings] = useState(false);

  // Audit search
  const [auditQuery, setAuditQuery] = useState('');

  useEffect(() => {
    setPlatformName(platformSettings.platformName);
    setTagline(platformSettings.tagline);
    setSupportEmail(platformSettings.supportEmail);
    setRegistrationMode(platformSettings.registrationMode);
    setGlobalBanner(platformSettings.globalBanner);
    setDefaultSubjects(platformSettings.defaultSubjects);
    setDefaultCountry(platformSettings.defaultCountry ?? 'Nigeria');
    setDefaultCurriculumFrameworkId(
      platformSettings.defaultCurriculumFrameworkId ?? CurriculumFrameworkId.NG_NERDC
    );
  }, [platformSettings]);

  const staffAccounts = users.filter(
    (u) =>
      (u.role === PlatformRole.OWNER || u.role === PlatformRole.TEACHER) &&
      u.status === PlatformAccountStatus.ACTIVE
  );

  const teacherUsersCount = users.filter((u) => u.role === PlatformRole.TEACHER).length;
  const learnerUsersCount = users.filter(
    (u) => u.role === PlatformRole.STUDENT || u.role === PlatformRole.PARENT
  ).length;
  const completedClassesCount = allClassReports.filter(
    (r) => r.status === ClassReportStatus.COMPLETED
  ).length;
  const completedLessonPlansCount = allLessonPlans.filter(
    (p) => p.status === LessonPlanStatus.COMPLETED
  ).length;
  const cancelledLessonPlansCount = allLessonPlans.filter(
    (p) => p.status === LessonPlanStatus.CANCELLED
  ).length;
  const finalizedSessionsCount = completedLessonPlansCount + cancelledLessonPlansCount;
  const sessionAttendanceRate =
    finalizedSessionsCount > 0
      ? Math.round((completedLessonPlansCount / finalizedSessionsCount) * 100)
      : allLessonPlans.length > 0 && completedClassesCount > 0
      ? Math.min(100, Math.round((completedClassesCount / allLessonPlans.length) * 100))
      : 0;

  const progressPool = allCurricula.length > 0 ? allCurricula : allEnrollments;
  const avgCurriculumProgress =
    progressPool.length > 0
      ? Math.round(
          progressPool.reduce((sum, item) => sum + (item.progressPercent ?? 0), 0) /
            progressPool.length
        )
      : 0;

  const completedHwCount = allHomework.filter((h) => isHomeworkCompleted(h)).length;
  const hwRate =
    allHomework.length > 0
      ? Math.round((completedHwCount / allHomework.length) * 100)
      : 0;
  const approvedMonthlyCount = allMonthlyReports.filter(
    (r) => r.status === MonthlyReportStatus.APPROVED
  ).length;
  const pendingLinkRequests = linkRequests.filter(
    (r) => r.status === LearnerLinkRequestStatus.PENDING
  );
  const pendingTeacherApps = teacherApplications.filter((a) => a.status === 'pending');
  const unreadNotificationsCount = staffNotifications.filter(
    (n) => !(n.readByUids || []).includes(owner.uid)
  ).length;

  const understandingSummary = {
    mastered: allClassReports.filter(
      (r) => r.understandingLevel === UnderstandingLevel.MASTERED
    ).length,
    strong: allClassReports.filter(
      (r) => r.understandingLevel === UnderstandingLevel.STRONG
    ).length,
    steady: allClassReports.filter(
      (r) => r.understandingLevel === UnderstandingLevel.STEADY
    ).length,
    developing: allClassReports.filter(
      (r) => r.understandingLevel === UnderstandingLevel.DEVELOPING
    ).length,
  };

  const handleInviteTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    setBannerErr(null);
    setInviting(true);
    try {
      await createTeacherInvite({
        owner,
        email: inviteEmail,
        displayName: inviteName,
        permissions: invitePerms,
        inviteRole,
        adminScopes:
          inviteRole === PlatformRole.ADMIN ? inviteAdminScopes : undefined,
      });
      setInviteEmail('');
      setInviteName('');
      setInviteRole(PlatformRole.TEACHER);
      setInvitePerms({ ...DEFAULT_TEACHER_PERMISSIONS });
      setInviteAdminScopes({ ...DEFAULT_ADMIN_SCOPES });
      setBannerMsg(
        inviteRole === PlatformRole.ADMIN
          ? 'Administrator invitation created. They can now sign in via Admin Console Login.'
          : 'Teacher invitation created. They can now sign in via Teacher Login.'
      );
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to send staff invitation.'
      );
    } finally {
      setInviting(false);
    }
  };

  const handleToggleUserStatus = async (target: PlatformUser) => {
    setBannerMsg(null);
    setBannerErr(null);
    try {
      const nextStatus =
        target.status === PlatformAccountStatus.SUSPENDED
          ? PlatformAccountStatus.ACTIVE
          : PlatformAccountStatus.SUSPENDED;
      await updatePlatformUserAdmin({
        owner,
        targetUser: target,
        status: nextStatus,
        allUsersSnapshot: users,
      });
      setBannerMsg(`${target.displayName} is now ${nextStatus}.`);
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to update user status.'
      );
    }
  };

  const handleChangeUserRole = async (target: PlatformUser, nextRole: PlatformRole) => {
    if (nextRole === target.role) return;
    setBannerMsg(null);
    setBannerErr(null);
    setSavingUser(true);
    try {
      await updatePlatformUserAdmin({
        owner,
        targetUser: target,
        role: nextRole,
        allUsersSnapshot: users,
      });
      setBannerMsg(`Updated ${target.displayName} role to ${nextRole}.`);
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to update user role.'
      );
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveEditedPerms = async (target: PlatformUser) => {
    setBannerMsg(null);
    setBannerErr(null);
    setSavingUser(true);
    try {
      await updatePlatformUserAdmin({
        owner,
        targetUser: target,
        permissions: editUserPerms,
        adminScopes:
          target.role === PlatformRole.ADMIN ? editUserScopes : target.adminScopes,
        allUsersSnapshot: users,
      });
      setEditingUserUid(null);
      setBannerMsg(`Updated permissions for ${target.displayName}.`);
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to update permissions.'
      );
    } finally {
      setSavingUser(false);
    }
  };

  const getAssignmentDraft = (student: Student) => {
    return (
      assignmentDrafts[student.id] ?? {
        primaryTeacherId: student.teacherId,
        assignedTeacherIds: (student.assignedTeacherIds ?? []).filter(
          (id) => id !== student.teacherId
        ),
      }
    );
  };

  const handleSaveStudentAssignment = async (student: Student) => {
    const draft = getAssignmentDraft(student);
    setBannerMsg(null);
    setBannerErr(null);
    setSavingStudentId(student.id);
    try {
      await reassignStudentTeachers({
        owner,
        student,
        primaryTeacherId: draft.primaryTeacherId,
        assignedTeacherIds: draft.assignedTeacherIds,
      });
      setBannerMsg(`Saved teacher assignments for ${student.fullName}.`);
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to reassign student teachers.'
      );
    } finally {
      setSavingStudentId(null);
    }
  };

  const handleReviewRequest = async (
    req: LearnerLinkRequest,
    action: 'approved' | 'rejected'
  ) => {
    setBannerMsg(null);
    setBannerErr(null);
    setReviewingReqId(req.id);
    try {
      const fallbackMatch = allStudents.find(
        (s) =>
          s.fullName.trim().toLowerCase() ===
          req.requestedStudentName.trim().toLowerCase()
      );
      const chosenId = requestTargetMap[req.id] || fallbackMatch?.id || '';
      const targetStudent = allStudents.find((s) => s.id === chosenId);

      await reviewLearnerLinkRequest({
        staffUser: owner,
        request: req,
        action,
        student: action === 'approved' ? targetStudent : undefined,
      });
      setBannerMsg(
        action === 'approved'
          ? `Approved access for ${req.requesterEmail}.`
          : `Declined request from ${req.requesterEmail}.`
      );
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to review link request.'
      );
    } finally {
      setReviewingReqId(null);
    }
  };

  const handleSavePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerMsg(null);
    setBannerErr(null);
    setSavingSettings(true);
    try {
      await savePlatformSettings(owner.uid, owner.email, {
        platformName,
        tagline,
        supportEmail,
        registrationMode,
        globalBanner,
        defaultSubjects,
        defaultCountry,
        defaultCurriculumFrameworkId,
      });
      setBannerMsg('Platform settings updated.');
    } catch (err) {
      setBannerErr(
        err instanceof Error ? err.message : 'Unable to save platform settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleDefaultSubject = (subj: Subject) => {
    setDefaultSubjects((prev) =>
      prev.includes(subj)
        ? prev.length > 1
          ? prev.filter((s) => s !== subj)
          : prev
        : [...prev, subj]
    );
  };

  const filteredUsers = users.filter((u) =>
    userRoleFilter === 'all' ? true : u.role === userRoleFilter
  );

  const filteredAuditLogs = auditLogs.filter((log) => {
    const q = auditQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      log.actorEmail.toLowerCase().includes(q) ||
      log.action.toLowerCase().includes(q) ||
      log.summary.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {tab === 'welcome' ? (
        <DashboardHero
          eyebrow="OWNER WORKSPACE"
          mainHeading={`${ownerGreetingHeadline}.`}
          supportingHeading="Let's make today a productive learning day."
          description="Your academic workspace is ready. Manage your programmes, stay on top of lessons and keep track of learning progress."
          dateLabel={ownerFormattedDate}
          roleLabel="Owner & Institution Governance"
          secondaryContext={ownerTimeZone}
          visual={VISUAL_ASSETS.educatorAnalytics}
          visualTitle={platformSettings.platformName || 'Executive Academic Studio'}
          actions={
            <>
              <button
                type="button"
                onClick={() => setTab('access-codes')}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <KeyRound className="w-4 h-4" />
                Learner Access Codes
              </button>
              <button
                type="button"
                onClick={() => setTab('teachers')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <UserPlus className="w-4 h-4" />
                Invite Staff
              </button>
              <button
                type="button"
                onClick={() => setTab('overview')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <BarChart3 className="w-4 h-4" />
                Platform Analytics
              </button>
              <button
                type="button"
                onClick={() => setTab('pricing')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <Sliders className="w-4 h-4" />
                Payment &amp; Pricing
              </button>
            </>
          }
        />
      ) : (
        <div className={`${NAVY_PANEL_CLASS} overflow-hidden relative`}>
          <div
            className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(109,40,217,0.38),transparent_58%)] pointer-events-none"
            aria-hidden="true"
          />
          <div className="relative px-4 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#FDBA74]">
                <Crown className="w-3.5 h-3.5 text-[#F97316]" />
                <span>OWNER WORKSPACE</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Owner &amp; Institution Console
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <p className="text-xs font-medium text-slate-300/85 tabular-nums">
                {ownerFormattedDate} · {ownerTimeZone} ·{' '}
                {platformSettings.platformName || 'ZetaHub Acad'}
              </p>
              <button
                type="button"
                onClick={() => setTab('welcome')}
                className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/15 rounded-lg transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FDBA74]" />
                Welcome Overview
              </button>
            </div>
          </div>
        </div>
      )}

      {bannerErr && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300"
        >
          {bannerErr}
        </div>
      )}
      {bannerMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {/* Owner Navigation Tabs */}
      <div className="flex items-center gap-1.5 p-1.5 bg-white dark:bg-[#14192B] border border-[#6D28D9]/12 dark:border-white/10 rounded-2xl overflow-x-auto no-scrollbar shadow-xs">
        {(
          [
            { id: 'welcome', label: 'Welcome', icon: Sparkles },
            { id: 'overview', label: 'Platform Analytics', icon: BarChart3 },
            { id: 'access-codes', label: 'Learner Access Codes', icon: KeyRound },
            { id: 'pricing', label: 'Payment & Pricing', icon: Sliders },
            { id: 'payments', label: 'Payments & Balances', icon: Wallet },
            { id: 'teachers', label: 'Staff & Users', icon: Users },
            { id: 'assignments', label: 'Student Assignments', icon: Link2 },
            {
              id: 'requests',
              label: 'Link Requests',
              icon: UserCheck,
              hasDot: pendingLinkRequests.length > 0,
            },
            {
              id: 'notifications',
              label: 'Applications & Alerts',
              icon: Bell,
              hasDot: unreadNotificationsCount > 0 || pendingTeacherApps.length > 0,
            },
            { id: 'settings', label: 'Platform Settings', icon: Settings },
            { id: 'audit', label: 'Activity Audit', icon: Activity },
          ] as Array<{
            id: OwnerTab;
            label: string;
            icon: typeof BarChart3;
            hasDot?: boolean;
          }>
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] sm:min-h-[42px] text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#6D28D9] text-white shadow-sm shadow-[#6D28D9]/25'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-[#F3E8FF]/60 dark:hover:bg-white/[0.06] hover:text-[#172033] dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              {t.hasDot && (
                <span
                  aria-label="Pending requests awaiting review"
                  className={`w-2 h-2 rounded-full ${
                    active ? 'bg-[#FDBA74]' : 'bg-[#F97316]'
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* 0. Privacy-First Owner Welcome & Quick Actions */}
      {tab === 'welcome' && (
        <div className="space-y-6">

          {(pendingTeacherApps.length > 0 || unreadNotificationsCount > 0) && (
            <div className={`${ELEVATED_CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#172033] dark:text-white">
                    {pendingTeacherApps.length > 0
                      ? 'Teacher Applications & Platform Alerts Ready for Review'
                      : 'Unread Platform Activity & Security Alerts'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Review prospective instructor applications, new parent signups, child enrolments, and security alerts.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('notifications')}
                className={PRIMARY_BTN_CLASS}
              >
                Open Notifications
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {pendingLinkRequests.length > 0 && (
            <div className={`${ELEVATED_CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#172033] dark:text-white">
                    Learner &amp; Parent Link Requests Ready for Review
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pending family access requests are waiting for verification and student profile matching.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className={PRIMARY_BTN_CLASS}
              >
                Review Requests
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Quick Governance Navigation Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(
              [
                {
                  id: 'overview',
                  title: 'Platform Analytics & Stats',
                  description:
                    'View institution counts, curriculum mastery, attendance rates, and teacher workload.',
                  icon: BarChart3,
                  iconBox:
                    'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD]',
                },
                {
                  id: 'access-codes',
                  title: 'Learner Access Codes',
                  description:
                    'Generate single or bulk cryptographic onboarding codes, export CSVs, and revoke unused tokens.',
                  icon: KeyRound,
                  iconBox:
                    'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
                },
                {
                  id: 'pricing',
                  title: 'Payment & Pricing Setup',
                  description:
                    'Edit programme fees, monthly instalment plans, enrolment switches, and gateway keys.',
                  icon: Sliders,
                  iconBox:
                    'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C]',
                },
                {
                  id: 'payments',
                  title: 'Payments & Balances Ledger',
                  description:
                    'Inspect parent transactions, overdue balances, refunds, receipts, and CSV exports.',
                  icon: Wallet,
                  iconBox:
                    'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
                },
                {
                  id: 'teachers',
                  title: 'Teachers & Access Roles',
                  description:
                    'Invite new teachers, configure module permissions, and manage user status.',
                  icon: Users,
                  iconBox:
                    'bg-[#172033] dark:bg-white/10 text-white',
                },
                {
                  id: 'assignments',
                  title: 'Student Teacher Routing',
                  description:
                    'Assign primary instructors and co-teachers across enrolled student profiles.',
                  icon: Link2,
                  iconBox:
                    'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300',
                },
                {
                  id: 'requests',
                  title: 'Family Link Approvals',
                  description:
                    'Verify student and parent link requests before granting portal access.',
                  icon: UserCheck,
                  iconBox:
                    'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
                },
                {
                  id: 'notifications',
                  title: 'Applications & Notifications',
                  description:
                    'Review teacher applications, parent registrations, child profiles, payments, and security alerts.',
                  icon: Bell,
                  iconBox:
                    'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C]',
                },
                {
                  id: 'settings',
                  title: 'Platform Branding & Policy',
                  description:
                    'Update ZetaHub Acad tagline, global banner, registration mode, and default curriculum.',
                  icon: Settings,
                  iconBox:
                    'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C]',
                },
                {
                  id: 'audit',
                  title: 'Security & Activity Audit',
                  description:
                    'Inspect governance actions, pricing updates, and administrative logs.',
                  icon: Activity,
                  iconBox:
                    'bg-slate-100 dark:bg-white/10 text-[#172033] dark:text-slate-200',
                },
              ] as Array<{
                id: OwnerTab;
                title: string;
                description: string;
                icon: typeof BarChart3;
                iconBox: string;
              }>
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`group text-left ${ELEVATED_CARD_CLASS} p-5 hover:border-[#6D28D9]/40 transition-all flex items-start justify-between gap-3`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${item.iconBox}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172033] dark:text-white group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD]">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] shrink-0 mt-1" />
                </button>
              );
            })}
          </div>

          {/* Recent Governance Activity */}
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#F97316]" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Recent Governance Activity
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTab('audit')}
                className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
              >
                Open full audit log
              </button>
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Recent administrative actions will appear here.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#172033] dark:text-slate-100">
                        {log.summary}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {log.actorEmail} · {log.action}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-400 dark:text-slate-500 shrink-0">
                      {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString() : 'Recent'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 1. Platform-Wide Statistics */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`${ELEVATED_CARD_CLASS} p-5`}>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Registered Users
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#172033] dark:text-white mt-1.5">
                {users.length}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {teacherUsersCount} teachers · {learnerUsersCount} students/parents
              </p>
            </div>
            <div className={`${ELEVATED_CARD_CLASS} p-5`}>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Students &amp; Enrollments
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#6D28D9] dark:text-[#C4B5FD] mt-1.5">
                {allStudents.length}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                {allEnrollments.length} enrollments across {allCoursesCount} courses
              </p>
            </div>
            <div className={`${ELEVATED_CARD_CLASS} p-5`}>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Sessions &amp; Completion
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#172033] dark:text-white mt-1.5">
                {completedClassesCount}
                <span className="text-sm font-semibold text-[#F97316] ml-2">
                  ({sessionAttendanceRate}%)
                </span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                {allLessonPlans.length} lesson plans · {allAiReports.length} AI reports
              </p>
            </div>
            <div className={`${ELEVATED_CARD_CLASS} p-5`}>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Avg Curriculum Mastery
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#F97316] mt-1.5">
                {avgCurriculumProgress}%
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                {allCurricula.length} schemes ·{' '}
                {allEnrollments.filter((e) => e.needsTemplateAttention).length} need templates
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className={`lg:col-span-5 ${LAVENDER_PANEL_CLASS} p-4 sm:p-6 space-y-4`}>
              <div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Academic Performance &amp; Assessments
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  Institution homework completion, understanding levels, and approved parent reports.
                </p>
              </div>

              <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
                <div className={`${SUBTLE_SURFACE_CLASS} p-3.5`}>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Homework Rate
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#6D28D9] dark:text-[#C4B5FD] mt-0.5">
                    {hwRate}%
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {completedHwCount}/{allHomework.length} finished
                  </p>
                </div>
                <div className={`${SUBTLE_SURFACE_CLASS} p-3.5`}>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Monthly Reports
                  </p>
                  <p className="text-xl font-bold font-mono tabular-nums text-[#172033] dark:text-white mt-0.5">
                    {approvedMonthlyCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    of {allMonthlyReports.length} approved
                  </p>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-[#172033] dark:text-slate-200">
                  Class Understanding Distribution
                </p>
                {[
                  { label: 'Mastered', count: understandingSummary.mastered, bar: 'bg-emerald-500' },
                  { label: 'Strong', count: understandingSummary.strong, bar: 'bg-[#6D28D9]' },
                  { label: 'Steady', count: understandingSummary.steady, bar: 'bg-indigo-500' },
                  { label: 'Developing', count: understandingSummary.developing, bar: 'bg-[#F97316]' },
                ].map((row) => {
                  const pct =
                    allClassReports.length > 0
                      ? Math.round((row.count / allClassReports.length) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-xs tabular-nums">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {row.label}
                        </span>
                        <span className="font-mono text-slate-600 dark:text-slate-400">
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/80 dark:bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className={`lg:col-span-7 ${CARD_CLASS} p-6 space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Teacher Roster Snapshot
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {staffAccounts.length} active staff
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {staffAccounts.map((staff) => {
                  const primaryCount = allStudents.filter(
                    (s) => s.teacherId === staff.uid
                  ).length;
                  const sharedCount = allStudents.filter((s) =>
                    (s.assignedTeacherIds ?? []).includes(staff.uid)
                  ).length;
                  return (
                    <div
                      key={staff.uid}
                      className="py-3 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                          {staff.displayName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {staff.email} · {staff.role === PlatformRole.OWNER ? 'Owner' : 'Teacher'}
                        </p>
                      </div>
                      <p className="text-xs font-mono tabular-nums text-[#6D28D9] dark:text-[#C4B5FD] font-semibold">
                        {primaryCount} primary · {sharedCount} co-assigned
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Teachers, Invites & User Governance */}
      {tab === 'teachers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleInviteTeacher}
              className={`lg:col-span-5 ${CARD_CLASS} p-4 sm:p-6 space-y-4 self-start`}
            >
              <div className="flex items-center gap-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                <div className="w-8 h-8 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[#172033] dark:text-white">
                    Invite Teacher or Admin Account
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Authorize a staff Google email and assign role permissions.
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Account Role *
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(
                      e.target.value as PlatformRole.TEACHER | PlatformRole.ADMIN
                    )
                  }
                  className={INPUT_CLASS}
                >
                  <option value={PlatformRole.TEACHER}>Teacher / Instructor</option>
                  <option value={PlatformRole.ADMIN}>Scoped Administrator (Admin)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g., Ada Lovelace"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Google Account Email *
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="staff@gmail.com"
                  className={INPUT_CLASS}
                />
              </div>

              {inviteRole === PlatformRole.ADMIN ? (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Delegated Admin Scopes
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ADMIN_SCOPE_FIELDS.map((sf) => (
                      <label
                        key={sf.key}
                        className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer min-h-[32px]"
                      >
                        <input
                          type="checkbox"
                          checked={inviteAdminScopes[sf.key]}
                          onChange={(e) =>
                            setInviteAdminScopes((prev) => ({
                              ...prev,
                              [sf.key]: e.target.checked,
                            }))
                          }
                          className="rounded border-slate-300 text-[#6D28D9]"
                        />
                        <span>{sf.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Teacher Permissions
                  </p>
                  <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                    {PERMISSION_FIELDS.map((pf) => (
                      <label
                        key={pf.key}
                        className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={invitePerms[pf.key]}
                          onChange={(e) =>
                            setInvitePerms((prev) => ({
                              ...prev,
                              [pf.key]: e.target.checked,
                            }))
                          }
                          className="rounded border-slate-300 text-[#6D28D9]"
                        />
                        <span>{pf.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={inviting}
                className={`w-full ${PRIMARY_BTN_CLASS}`}
              >
                <Plus className="w-4 h-4" />
                {inviting
                  ? 'Sending Invite...'
                  : inviteRole === PlatformRole.ADMIN
                  ? 'Authorize Admin Email'
                  : 'Authorize Teacher Email'}
              </button>
            </form>

            <div className={`lg:col-span-7 ${CARD_CLASS} overflow-hidden`}>
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Teacher Invitations
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {teacherInvites.length} total
                </span>
              </div>

              {teacherInvites.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No teacher invitations issued yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {teacherInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {inv.displayName}
                          </p>
                          <span className="px-2 py-0.5 text-[11px] font-semibold uppercase rounded-md border bg-[#F3E8FF] text-[#4C1D95] border-[#6D28D9]/20 dark:bg-[#6D28D9]/20 dark:text-[#DDD6FE] dark:border-[#A78BFA]/30">
                            {inv.inviteRole || 'teacher'}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${
                              inv.status === TeacherInviteStatus.ACCEPTED
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : inv.status === TeacherInviteStatus.REVOKED
                                ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                                : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {inv.email}
                        </p>
                      </div>

                      {inv.status === TeacherInviteStatus.PENDING && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateTeacherInvitePermissionsOrStatus({
                              owner,
                              invite: inv,
                              status: TeacherInviteStatus.REVOKED,
                            })
                          }
                          className="px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-lg transition-colors"
                        >
                          Revoke Invite
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* All Platform Users Table */}
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Active &amp; Registered Accounts ({filteredUsers.length})
              </h2>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value as 'all' | PlatformRole)}
                aria-label="Filter users by role"
                className={`${FILTER_INPUT_CLASS} w-full sm:w-44`}
              >
                <option value="all">All Roles</option>
                <option value={PlatformRole.OWNER}>Owners</option>
                <option value={PlatformRole.ADMIN}>Admins</option>
                <option value={PlatformRole.TEACHER}>Teachers</option>
                <option value={PlatformRole.STUDENT}>Students</option>
                <option value={PlatformRole.PARENT}>Parents</option>
              </select>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredUsers.map((u) => {
                const isPrimaryOwner = isBootstrapOwnerEmail(u.email);
                const isEditingPerms = editingUserUid === u.uid;
                const isStaff =
                  u.role === PlatformRole.TEACHER ||
                  u.role === PlatformRole.ADMIN ||
                  u.role === PlatformRole.OWNER;

                return (
                  <div key={u.uid} className="px-4 sm:px-5 py-4 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {u.displayName}
                          </p>
                          <span className="px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30">
                            {u.role}
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${
                              u.status === PlatformAccountStatus.ACTIVE
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                                : 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                            }`}
                          >
                            {u.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-all">
                          {u.email}
                          {u.gradeOrTitle ? ` · ${u.gradeOrTitle}` : ''}
                        </p>
                      </div>

                      {!isPrimaryOwner && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            value={u.role}
                            disabled={savingUser}
                            onChange={(e) =>
                              void handleChangeUserRole(u, e.target.value as PlatformRole)
                            }
                            aria-label={`Change role for ${u.displayName}`}
                            className="px-2.5 py-1.5 min-h-[42px] sm:min-h-[36px] text-sm sm:text-xs font-semibold bg-white dark:bg-[#0F1526] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/15 rounded-lg"
                          >
                            <option value={PlatformRole.STUDENT}>Student</option>
                            <option value={PlatformRole.PARENT}>Parent</option>
                            <option value={PlatformRole.TEACHER}>Teacher</option>
                            <option value={PlatformRole.ADMIN}>Admin</option>
                            <option value={PlatformRole.OWNER}>Owner</option>
                          </select>
                          {isStaff && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingPerms) {
                                  setEditingUserUid(null);
                                } else {
                                  setEditingUserUid(u.uid);
                                  setEditUserPerms({ ...u.permissions });
                                  setEditUserScopes(
                                    u.adminScopes
                                      ? { ...u.adminScopes }
                                      : { ...DEFAULT_ADMIN_SCOPES }
                                  );
                                }
                              }}
                              className="px-3 py-1.5 min-h-[42px] sm:min-h-[36px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/20 hover:bg-[#F3E8FF] dark:hover:bg-[#6D28D9]/30 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              {isEditingPerms
                                ? 'Close Scopes'
                                : u.role === PlatformRole.ADMIN
                                ? 'Edit Admin Scopes'
                                : 'Edit Permissions'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleToggleUserStatus(u)}
                            className={`px-3 py-1.5 min-h-[42px] sm:min-h-[36px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                              u.status === PlatformAccountStatus.SUSPENDED
                                ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15'
                                : 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15'
                            }`}
                          >
                            {u.status === PlatformAccountStatus.SUSPENDED
                              ? 'Restore Account'
                              : 'Suspend'}
                          </button>
                        </div>
                      )}
                    </div>

                    {isEditingPerms && (
                      <div className="p-3.5 sm:p-4 rounded-xl bg-[#F8F7FC] dark:bg-[#0F1526] border border-[#6D28D9]/15 dark:border-white/10 space-y-4">
                        {u.role === PlatformRole.ADMIN && (
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD]">
                              Administrator Scopes
                            </p>
                            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-4 gap-2.5">
                              {ADMIN_SCOPE_FIELDS.map((sf) => (
                                <label
                                  key={sf.key}
                                  className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={editUserScopes[sf.key]}
                                    onChange={(e) =>
                                      setEditUserScopes((prev) => ({
                                        ...prev,
                                        [sf.key]: e.target.checked,
                                      }))
                                    }
                                    className="rounded border-slate-300 text-[#6D28D9]"
                                  />
                                  <span>{sf.label}</span>
                                </label>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Teaching Module Permissions
                          </p>
                          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {PERMISSION_FIELDS.map((pf) => (
                              <label
                                key={pf.key}
                                className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={editUserPerms[pf.key]}
                                  onChange={(e) =>
                                    setEditUserPerms((prev) => ({
                                      ...prev,
                                      [pf.key]: e.target.checked,
                                    }))
                                  }
                                  className="rounded border-slate-300 text-[#6D28D9]"
                                />
                                <span>{pf.label}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={savingUser}
                            onClick={() => void handleSaveEditedPerms(u)}
                            className={PRIMARY_BTN_CLASS}
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingUser ? 'Saving...' : 'Save Permissions & Scopes'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. Student Teacher Assignments */}
      {tab === 'assignments' && (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Assign &amp; Co-Assign Students to Teachers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Reassignment automatically propagates teacher access across lesson plans, class
              documentation, AI reports, homework, resources, and monthly reports.
            </p>
          </div>

          {allStudents.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No students created yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {allStudents.map((student) => {
                const draft = getAssignmentDraft(student);
                const otherStaff = staffAccounts.filter(
                  (st) => st.uid !== draft.primaryTeacherId
                );

                return (
                  <div key={student.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {student.fullName}
                          </p>
                          {student.teacherId === 'platform_owner' && (
                            <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                              Online Enrolment · Assign Teacher
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {student.subjects.join(' · ')}
                          {student.grade ? ` · ${student.grade}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 w-full lg:w-auto">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                            Primary Teacher:
                          </span>
                          <select
                            value={draft.primaryTeacherId}
                            onChange={(e) => {
                              const nextPrimary = e.target.value;
                              setAssignmentDrafts((prev) => ({
                                ...prev,
                                [student.id]: {
                                  primaryTeacherId: nextPrimary,
                                  assignedTeacherIds: draft.assignedTeacherIds.filter(
                                    (id) => id !== nextPrimary
                                  ),
                                },
                              }));
                            }}
                            className={`${FILTER_INPUT_CLASS} w-full sm:w-52`}
                          >
                            {staffAccounts.map((st) => (
                              <option key={st.uid} value={st.uid}>
                                {st.displayName} ({st.role})
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          disabled={savingStudentId === student.id}
                          onClick={() => void handleSaveStudentAssignment(student)}
                          className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingStudentId === student.id ? 'Syncing...' : 'Save Assignment'}
                        </button>
                      </div>
                    </div>

                    {otherStaff.length > 0 && (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Co-Teachers:
                        </span>
                        {otherStaff.map((co) => {
                          const checked = draft.assignedTeacherIds.includes(co.uid);
                          return (
                            <label
                              key={co.uid}
                              className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer min-h-[32px]"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const nextCo = e.target.checked
                                    ? [...draft.assignedTeacherIds, co.uid]
                                    : draft.assignedTeacherIds.filter(
                                        (id) => id !== co.uid
                                      );
                                  setAssignmentDrafts((prev) => ({
                                    ...prev,
                                    [student.id]: {
                                      primaryTeacherId: draft.primaryTeacherId,
                                      assignedTeacherIds: nextCo,
                                    },
                                  }));
                                }}
                                className="rounded border-slate-300 text-[#6D28D9]"
                              />
                              <span>{co.displayName}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. Learner Link Requests Queue */}
      {tab === 'requests' && (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Learner &amp; Parent Link Requests
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {pendingLinkRequests.length} pending · {linkRequests.length} total
            </span>
          </div>

          {linkRequests.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No learner link requests submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {linkRequests.map((req) => {
                const defaultMatch = allStudents.find(
                  (s) =>
                    s.fullName.trim().toLowerCase() ===
                    req.requestedStudentName.trim().toLowerCase()
                );
                const selectedTargetId =
                  requestTargetMap[req.id] ?? defaultMatch?.id ?? allStudents[0]?.id ?? '';

                return (
                  <div
                    key={req.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {req.requesterName} ({req.requesterRole})
                        </p>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md border ${
                            req.status === LearnerLinkRequestStatus.APPROVED
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30'
                              : req.status === LearnerLinkRequestStatus.REJECTED
                              ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30'
                              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                          }`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                        <span className="break-all">{req.requesterEmail}</span> · Requested student:{' '}
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          {req.requestedStudentName}
                        </span>
                        {req.reviewNote ? ` · ${req.reviewNote}` : ''}
                      </p>
                    </div>

                    {req.status === LearnerLinkRequestStatus.PENDING && (
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 w-full lg:w-auto">
                        <select
                          value={selectedTargetId}
                          onChange={(e) =>
                            setRequestTargetMap((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          aria-label="Select target student profile"
                          className={`${FILTER_INPUT_CLASS} w-full sm:w-52`}
                        >
                          {allStudents.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.fullName}
                            </option>
                          ))}
                        </select>
                        <div className="grid grid-cols-2 sm:flex items-center gap-2">
                          <button
                            type="button"
                            disabled={reviewingReqId === req.id || !selectedTargetId}
                            onClick={() => void handleReviewRequest(req, 'approved')}
                            className="inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={reviewingReqId === req.id}
                            onClick={() => void handleReviewRequest(req, 'rejected')}
                            className="inline-flex items-center justify-center gap-1 min-h-[44px] sm:min-h-[36px] px-3 py-2 sm:py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 rounded-xl disabled:opacity-60"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 5. Platform Settings */}
      {tab === 'settings' && (
        <form
          onSubmit={handleSavePlatformSettings}
          className={`${CARD_CLASS} p-6 max-w-3xl space-y-5`}
        >
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Global Platform Branding &amp; Access Settings
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Platform Name *
              </label>
              <input
                type="text"
                required
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Support Contact Email
              </label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Public Portal Tagline
            </label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Global Announcement Banner (optional, shown on Public &amp; Learner Portals)
            </label>
            <input
              type="text"
              value={globalBanner}
              onChange={(e) => setGlobalBanner(e.target.value)}
              placeholder="e.g., Summer Coding Intensive opens next Monday!"
              className={INPUT_CLASS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Learner Registration Policy
              </label>
              <select
                value={registrationMode}
                onChange={(e) =>
                  setRegistrationMode(
                    e.target.value as 'open_learner_signup' | 'invite_only'
                  )
                }
                className={INPUT_CLASS}
              >
                <option value="open_learner_signup">
                  Open Learner Registration + Link Requests
                </option>
                <option value="invite_only">
                  Invite-Only (Require Student Access Code)
                </option>
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                Active Platform Subjects
              </span>
              <div className="flex items-center gap-4 pt-1">
                {[Subject.MATHEMATICS, Subject.TECHNOLOGY].map((subj) => (
                  <label
                    key={subj}
                    className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={defaultSubjects.includes(subj)}
                      onChange={() => toggleDefaultSubject(subj)}
                      className="rounded border-slate-300 text-[#6D28D9]"
                    />
                    <span>{subj}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Default Country / Academic Region
              </label>
              <input
                type="text"
                value={defaultCountry}
                onChange={(e) => setDefaultCountry(e.target.value)}
                placeholder="Nigeria"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Default Academic Curriculum Framework
              </label>
              <select
                value={defaultCurriculumFrameworkId}
                onChange={(e) =>
                  setDefaultCurriculumFrameworkId(e.target.value as CurriculumFrameworkId)
                }
                className={INPUT_CLASS}
              >
                {Object.values(CURRICULUM_FRAMEWORKS).map((fw) => (
                  <option key={fw.id} value={fw.id}>
                    {fw.shortLabel} — {fw.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className={ACCENT_BTN_CLASS}
            >
              <Save className="w-4 h-4" />
              {savingSettings ? 'Saving Settings...' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      )}

      {/* 6. Security & Activity Audit Log */}
      {tab === 'audit' && (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F97316] shrink-0" />
              <h2 className="text-base font-semibold text-[#172033] dark:text-white">
                Platform Activity &amp; Access Audit Log
              </h2>
            </div>
            <input
              type="search"
              value={auditQuery}
              onChange={(e) => setAuditQuery(e.target.value)}
              placeholder="Filter by email or action..."
              className={`${FILTER_INPUT_CLASS} w-full sm:w-64`}
            />
          </div>

          {filteredAuditLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching audit log events recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredAuditLogs.slice(0, 80).map((log) => (
                <div
                  key={log.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                        {log.action}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white break-all">
                        {log.actorEmail}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                        ({log.actorRole})
                      </span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                      {log.summary}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-400 dark:text-slate-500 shrink-0">
                    {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString() : 'Recent'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Learner Access Codes Management */}
      {tab === 'access-codes' && firebaseUser && (
        <AccessCodeManagementView
          firebaseUser={firebaseUser}
          staffUser={owner}
          students={allStudents}
          accessCodes={accessCodes}
        />
      )}

      {/* Payment & Pricing Setup */}
      {tab === 'pricing' && firebaseUser && (
        <AdminPricingManagementView
          firebaseUser={firebaseUser}
          owner={owner}
          courses={allCourses}
          pricingList={pricingList}
          pricingHistory={pricingHistory}
          gatewayConfigDoc={gatewayConfigDoc}
        />
      )}

      {/* Payments, Balances & Refunds Dashboard */}
      {tab === 'payments' && firebaseUser && (
        <AdminPaymentsDashboardView
          firebaseUser={firebaseUser}
          owner={owner}
          transactions={paymentTransactions}
          agreements={paymentAgreements}
          platformName={platformSettings.platformName || 'ZetaHub Acad'}
        />
      )}

      {/* Teacher Applications & Security Notifications */}
      {tab === 'notifications' && firebaseUser && (
        <StaffNotificationsPanel
          firebaseUser={firebaseUser}
          currentUser={owner}
          notifications={staffNotifications}
          teacherApplications={teacherApplications}
          canReviewTeachers
        />
      )}
    </div>
  );
}
