import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Crown,
  FileBarChart2,
  FileCheck,
  GraduationCap,
  KeyRound,
  Layers,
  Megaphone,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useTimeAwareGreeting } from '../lib/greeting';
import {
  ClassReportStatus,
  DEFAULT_TEACHER_PERMISSIONS,
  EnrollmentStatus,
  formatHomeworkStatusLabel,
  getEffectiveHomeworkStatus,
  HomeworkStatus,
  isScheduledLessonStatus,
  localTodayIso,
  StudentStatus,
  type CanonicalHomeworkStatus,
  type ClassReport,
  type Homework,
  type LessonPlan,
  type NavTab,
  type PlatformAnnouncement,
  type Student,
  type StudentEnrollment,
  type TeacherPermissions,
} from '../types/teaching';
import {
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  getHomeworkStatusClass,
  getStudentAvatarGradient,
  getStudentInitials,
  getSubjectBadgeClass,
  LAVENDER_PANEL_CLASS,
  NAVY_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../lib/uiTokens';
import { VISUAL_ASSETS } from '../lib/visualAssets';
import { DashboardHero } from './DashboardHero';
import type { HomeworkDueDateFilter } from './HomeworkView';

type DashboardHwBucket = 'pending' | 'submitted' | 'overdue' | 'upcoming';

interface DashboardViewProps {
  teacherName?: string;
  timezone?: string;
  isOwner?: boolean;
  isAdmin?: boolean;
  canManageAccessCodes?: boolean;
  permissions?: TeacherPermissions;
  students: Student[];
  lessonPlans: LessonPlan[];
  classReports: ClassReport[];
  homework: Homework[];
  enrollments?: StudentEnrollment[];
  announcements?: PlatformAnnouncement[];
  pendingLinkRequestsCount?: number;
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenAnalytics?: () => void;
  onOpenStudent: (studentId: string) => void;
  onStartClassFromPlan: (plan: LessonPlan) => void;
  onQuickHomeworkStatus: (item: Homework, nextStatus: HomeworkStatus) => Promise<void>;
  onOpenHomework: (item: Homework) => void;
  onOpenHomeworkFilter: (opts: {
    status?: 'all' | CanonicalHomeworkStatus;
    dueDatePreset?: HomeworkDueDateFilter;
  }) => void;
}

export function DashboardView({
  teacherName = 'Teacher',
  timezone,
  isOwner = false,
  isAdmin = false,
  canManageAccessCodes = false,
  permissions = DEFAULT_TEACHER_PERMISSIONS,
  students,
  lessonPlans,
  classReports,
  homework,
  enrollments = [],
  announcements = [],
  pendingLinkRequestsCount = 0,
  loading,
  onNavigate,
  onOpenAnalytics,
  onOpenStudent,
  onStartClassFromPlan,
  onQuickHomeworkStatus,
  onOpenHomework,
  onOpenHomeworkFilter,
}: DashboardViewProps) {
  const [hwBucket, setHwBucket] = useState<DashboardHwBucket>('pending');
  const today = localTodayIso();
  const { headline, formattedDate } = useTimeAwareGreeting(teacherName, timezone);

  const canStudents = isOwner || permissions.canManageStudents;
  const canLessonPlans = isOwner || permissions.canManageLessonPlans;
  const canClassReports = isOwner || permissions.canManageClassReports;
  const canHomework = isOwner || permissions.canManageHomework;
  const canMonthlyReports = isOwner || permissions.canManageMonthlyReports;
  const canCourses = canStudents || canLessonPlans;

  const activeStudents = students.filter((s) => s.status === StudentStatus.ACTIVE);
  const completedClasses = classReports.filter(
    (r) => r.status === ClassReportStatus.COMPLETED
  );
  const liveClass = canClassReports
    ? classReports.find((r) => r.status === ClassReportStatus.IN_PROGRESS)
    : undefined;

  const upcomingLessons = canLessonPlans
    ? lessonPlans
        .filter((p) => isScheduledLessonStatus(p.status) && p.scheduledDate >= today)
        .slice(0, 5)
    : [];

  const activeEnrollments = canCourses
    ? enrollments.filter((e) => e.status === EnrollmentStatus.ACTIVE)
    : [];

  const pendingHomework = homework.filter(
    (h) => getEffectiveHomeworkStatus(h, today) !== 'completed'
  );
  const recentlySubmittedHomework = homework
    .filter((h) => {
      const st = getEffectiveHomeworkStatus(h, today);
      return st === 'submitted' || st === 'under_review';
    })
    .sort((a, b) => {
      const subCmp = (b.submittedDate || '').localeCompare(a.submittedDate || '');
      if (subCmp !== 0) return subCmp;
      return (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0);
    });
  const overdueHomework = homework
    .filter((h) => getEffectiveHomeworkStatus(h, today) === 'overdue')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const upcomingDeadlinesHomework = homework
    .filter((h) => {
      const st = getEffectiveHomeworkStatus(h, today);
      return st === 'assigned' && h.dueDate >= today;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const activeBucketItems =
    hwBucket === 'submitted'
      ? recentlySubmittedHomework
      : hwBucket === 'overdue'
        ? overdueHomework
        : hwBucket === 'upcoming'
          ? upcomingDeadlinesHomework
          : pendingHomework;

  const recentReports = canClassReports ? completedClasses.slice(0, 5) : [];

  const featureShortcuts: Array<{
    id: string;
    title: string;
    description: string;
    icon: typeof Users;
    iconWrapClass: string;
    onClick: () => void;
    visible: boolean;
  }> = [
    {
      id: 'students',
      title: 'Student Management',
      description: 'Profiles, roster records, and family access',
      icon: Users,
      iconWrapClass:
        'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD]',
      onClick: () => onNavigate('students'),
      visible: canStudents,
    },
    {
      id: 'courses',
      title: 'Courses & Curriculum',
      description: 'Course catalogue, enrollments, and weekly schemes',
      icon: Layers,
      iconWrapClass:
        'bg-[#172033] dark:bg-white/10 text-white',
      onClick: () => onNavigate('courses'),
      visible: canCourses,
    },
    {
      id: 'lesson-plans',
      title: 'Lesson Planning',
      description: 'Prepare sessions, objectives, and schedules',
      icon: CalendarClock,
      iconWrapClass:
        'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300',
      onClick: () => onNavigate('lesson-plans'),
      visible: canLessonPlans,
    },
    {
      id: 'class-sessions',
      title: 'Class Documentation',
      description: 'Live session tracking, attendance, and notes',
      icon: ClipboardCheck,
      iconWrapClass:
        'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
      onClick: () => onNavigate('class-sessions'),
      visible: canClassReports,
    },
    {
      id: 'homework',
      title: 'Homework & Grading',
      description: 'Assign tasks, review work, and record feedback',
      icon: CheckSquare,
      iconWrapClass:
        'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C]',
      onClick: () => onNavigate('homework'),
      visible: canHomework,
    },
    {
      id: 'analytics-reports',
      title: 'Analytics & Reports',
      description: 'Performance metrics, charts, and monthly PDFs',
      icon: BarChart3,
      iconWrapClass:
        'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE]',
      onClick: () =>
        onOpenAnalytics ? onOpenAnalytics() : onNavigate('monthly-reports'),
      visible: canMonthlyReports,
    },
    {
      id: 'admin-console',
      title: 'Admin Console',
      description: 'Role-scoped operations, link requests, and catalogue management',
      icon: ShieldCheck,
      iconWrapClass:
        'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD]',
      onClick: () => onNavigate('admin-console'),
      visible: isAdmin || isOwner,
    },
    {
      id: 'access-codes',
      title: 'Learner Access Codes',
      description: 'Generate, export, monitor, and revoke single-use learner codes',
      icon: KeyRound,
      iconWrapClass:
        'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C]',
      onClick: () => onNavigate('access-codes'),
      visible: canManageAccessCodes || isOwner,
    },
  ].filter((item) => item.visible);

  return (
    <div className="space-y-6">
      {/* Executive Welcome Hero */}
      <DashboardHero
        eyebrow={
          isOwner
            ? 'OWNER WORKSPACE'
            : isAdmin
              ? 'ADMIN WORKSPACE'
              : 'INSTRUCTOR WORKSPACE'
        }
        mainHeading={`${headline}.`}
        supportingHeading={
          isOwner
            ? "Let's make today a productive learning day."
            : isAdmin
              ? 'Keep daily operations and learner access running smoothly.'
              : "Let's make today an inspiring learning session."
        }
        description={
          loading
            ? 'Preparing your ZetaHub Acad workspace...'
            : isOwner
              ? 'Your academic workspace is ready. Manage your programmes, stay on top of lessons and keep track of learning progress.'
              : isAdmin
                ? 'Your administration workspace is ready. Manage authorised students, learner access codes, family requests and programmes.'
                : 'Your teaching workspace is ready. Prepare upcoming lessons, document live sessions, review homework and share progress updates.'
        }
        dateLabel={formattedDate}
        roleLabel={
          isOwner
            ? 'Owner & Lead Instructor'
            : isAdmin
              ? 'Administrator'
              : 'Instructor'
        }
        visual={
          isOwner
            ? VISUAL_ASSETS.educatorAnalytics
            : isAdmin
              ? VISUAL_ASSETS.heroClassroom
              : VISUAL_ASSETS.heroWorkspace
        }
        visualTitle={
          isOwner
            ? 'Executive Academic Studio'
            : isAdmin
              ? 'Operations & Enrolment'
              : 'Mathematics & Technology Studio'
        }
        actions={
          <>
            {canClassReports && (
              <button
                type="button"
                onClick={() => onNavigate('class-sessions')}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <ClipboardCheck className="w-4 h-4" />
                {liveClass ? 'Resume Active Class' : 'Start a Class'}
              </button>
            )}
            {canLessonPlans && (
              <button
                type="button"
                onClick={() => onNavigate('lesson-plans')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <Plus className="w-4 h-4" />
                Plan Lesson
              </button>
            )}
            {canHomework && (
              <button
                type="button"
                onClick={() => onNavigate('homework')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <CheckSquare className="w-4 h-4" />
                Assign Homework
              </button>
            )}
            {canMonthlyReports && (
              <button
                type="button"
                onClick={() =>
                  onOpenAnalytics ? onOpenAnalytics() : onNavigate('monthly-reports')
                }
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <FileBarChart2 className="w-4 h-4" />
                Analytics &amp; Reports
              </button>
            )}
            {(isAdmin || isOwner) && (
              <button
                type="button"
                onClick={() => onNavigate('admin-console')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <ShieldCheck className="w-4 h-4" />
                Admin Console
              </button>
            )}
            {(canManageAccessCodes || isOwner) && (
              <button
                type="button"
                onClick={() => onNavigate('access-codes')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <KeyRound className="w-4 h-4" />
                Access Codes
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={() => onNavigate('owner-admin')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-[#FDBA74] bg-white/8 hover:bg-white/15 border border-[#FDBA74]/30 rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Crown className="w-4 h-4" />
                Owner Console
              </button>
            )}
          </>
        }
      />

      {/* Live class banner */}
      {liveClass && (
        <div
          className={`${LAVENDER_PANEL_CLASS} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F97316] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#172033] dark:text-white">
                Class in progress: {liveClass.studentName} · {liveClass.subject}
              </p>
              <p className="text-sm text-[#4C1D95] dark:text-[#DDD6FE] mt-0.5">
                Topic: {liveClass.topic}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('class-sessions')}
            className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto sm:self-center`}
          >
            Open Class Session
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Shortcuts to Main Features (Privacy-First: No numerical KPIs) */}
      {featureShortcuts.length > 0 && (
        <section aria-label="Workspace navigation" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0" />
              <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
                Workspace Modules
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Open any section to view detailed statistics and records
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {featureShortcuts.map((shortcut) => {
              const Icon = shortcut.icon;
              return (
                <button
                  key={shortcut.id}
                  type="button"
                  onClick={shortcut.onClick}
                  className={`group text-left ${ELEVATED_CARD_CLASS} p-4 sm:p-5 hover:border-[#6D28D9]/40 transition-all flex items-start justify-between gap-3`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${shortcut.iconWrapClass}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172033] dark:text-white group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] transition-colors">
                        {shortcut.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {shortcut.description}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] shrink-0 mt-1 transition-colors" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Two-Column Operational Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Upcoming Lessons */}
          {canLessonPlans && (
            <section className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
                    <CalendarClock className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-[#172033] dark:text-white truncate">
                    Upcoming Lessons
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('lesson-plans')}
                  className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
                >
                  View schedule
                </button>
              </div>

              {loading ? (
                <div className="p-5 space-y-3">
                  <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                  <div className="h-12 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                </div>
              ) : upcomingLessons.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">
                    No upcoming lesson plans scheduled yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('lesson-plans')}
                    className={PRIMARY_BTN_CLASS}
                  >
                    <Plus className="w-4 h-4" />
                    Create Lesson Plan
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                  {upcomingLessons.map((plan) => (
                    <div
                      key={plan.id}
                      className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                            {plan.topic}
                          </p>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                              plan.subject
                            )}`}
                          >
                            {plan.subject}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                          {canStudents ? (
                            <button
                              type="button"
                              onClick={() => onOpenStudent(plan.studentId)}
                              className="font-semibold text-[#172033] dark:text-slate-200 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                            >
                              {plan.studentName}
                            </button>
                          ) : (
                            <span className="font-semibold text-[#172033] dark:text-slate-200">
                              {plan.studentName}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {plan.scheduledDate}
                            {plan.scheduledTime ? ` ${plan.scheduledTime}` : ''}
                          </span>
                          {plan.durationMinutes && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {plan.durationMinutes}m
                              </span>
                            </>
                          )}
                        </p>
                      </div>

                      {canClassReports && (
                        <button
                          type="button"
                          onClick={() => onStartClassFromPlan(plan)}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[42px] sm:min-h-[36px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors whitespace-nowrap shrink-0 w-full sm:w-auto sm:self-center"
                        >
                          Start Class
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Recent Class Activity (Qualitative feed without performance scores) */}
          {canClassReports && (
            <section className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                    <ClipboardCheck className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-[#172033] dark:text-white">
                    Recent Class Activity
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('class-sessions')}
                  className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
                >
                  Open class docs
                </button>
              </div>

              {recentReports.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  Completed class sessions will appear here after your first documented class.
                </div>
              ) : (
                <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                  {recentReports.map((rep) => (
                    <div
                      key={rep.id}
                      className="px-5 py-3.5 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                          {rep.topic}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                          {canStudents ? (
                            <button
                              type="button"
                              onClick={() => onOpenStudent(rep.studentId)}
                              className="font-semibold text-[#172033] dark:text-slate-200 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                            >
                              {rep.studentName}
                            </button>
                          ) : (
                            <span className="font-semibold text-[#172033] dark:text-slate-200">
                              {rep.studentName}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{rep.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{rep.sessionDate}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('class-sessions')}
                        className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline shrink-0"
                      >
                        Review
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Active Courses & Curricula Quick Access (No percentage/topic counts) */}
          {canCourses && (
            <section className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#172033] dark:bg-white/10 text-white flex items-center justify-center">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-[#172033] dark:text-white">
                    Active Courses &amp; Curricula
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
                >
                  Open catalogue
                </button>
              </div>

              {activeEnrollments.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  Enroll students in courses inside Courses &amp; Curriculum to view assigned learning tracks.
                </div>
              ) : (
                <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                  {activeEnrollments.slice(0, 4).map((enr) => (
                    <button
                      key={enr.id}
                      type="button"
                      onClick={() =>
                        canStudents ? onOpenStudent(enr.studentId) : onNavigate('courses')
                      }
                      className="w-full text-left px-5 py-3.5 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                          {enr.courseTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {enr.studentName} · {enr.gradeOrLevel}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column: Notifications, Reminders, and Homework Tasks */}
        <div className="lg:col-span-5 space-y-6">
          {/* Important Notifications & Reminders */}
          <section className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Notifications &amp; Reminders
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('announcements')}
                className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
              >
                All updates
              </button>
            </div>

            <div className="p-4 space-y-3">
              {pendingLinkRequestsCount > 0 && canStudents && (
                <div className={`${LAVENDER_PANEL_CLASS} p-3.5 flex items-start justify-between gap-3`}>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#4C1D95] dark:text-[#DDD6FE]">
                      Learner Access Requests Waiting
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Student or parent link requests are ready for review.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate(isOwner ? 'owner-admin' : 'students')
                    }
                    className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline shrink-0"
                  >
                    Review
                  </button>
                </div>
              )}

              {announcements.length === 0 ? (
                <div className={`${SUBTLE_SURFACE_CLASS} p-4 text-center space-y-2`}>
                  <Megaphone className="w-5 h-5 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No announcements posted yet. Share reminders or updates with students and parents anytime.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('announcements')}
                    className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                  >
                    Post an announcement
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                  {announcements.slice(0, 3).map((ann) => (
                    <div key={ann.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                          {ann.title}
                        </p>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                          {ann.publishedAtIso.slice(0, 10)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {ann.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Homework Tasks (Clean bucket switcher without numeric counts) */}
          {canHomework && (
            <section className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center shrink-0">
                    <CheckSquare className="w-4 h-4" />
                  </div>
                  <h2 className="text-base font-bold text-[#172033] dark:text-white truncate">
                    Homework Tasks
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('homework')}
                  className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
                >
                  Manage all
                </button>
              </div>

              <div className="p-3 bg-[#F8F7FC] dark:bg-[#0F1526] border-b border-[#6D28D9]/10 dark:border-white/8 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    {
                      id: 'pending',
                      label: 'Pending',
                      icon: Clock,
                      accent: 'text-[#6D28D9] dark:text-[#C4B5FD]',
                    },
                    {
                      id: 'submitted',
                      label: 'Submitted',
                      icon: FileCheck,
                      accent: 'text-[#F97316] dark:text-[#FB923C]',
                    },
                    {
                      id: 'overdue',
                      label: 'Overdue',
                      icon: AlertTriangle,
                      accent: 'text-rose-600 dark:text-rose-400',
                    },
                    {
                      id: 'upcoming',
                      label: 'Upcoming',
                      icon: Calendar,
                      accent: 'text-emerald-600 dark:text-emerald-400',
                    },
                  ] as Array<{
                    id: DashboardHwBucket;
                    label: string;
                    icon: typeof Clock;
                    accent: string;
                  }>
                ).map((bucket) => {
                  const Icon = bucket.icon;
                  const active = hwBucket === bucket.id;
                  return (
                    <button
                      key={bucket.id}
                      type="button"
                      onClick={() => setHwBucket(bucket.id)}
                      className={`flex items-center justify-center gap-1.5 px-2.5 py-2 min-h-[44px] sm:min-h-[38px] rounded-xl border transition-all ${
                        active
                          ? 'bg-white dark:bg-[#171E35] border-[#6D28D9]/35 dark:border-[#A78BFA]/45 shadow-xs text-[#172033] dark:text-white'
                          : 'bg-transparent border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/5'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${bucket.accent}`} />
                      <span className="text-xs font-semibold truncate">{bucket.label}</span>
                    </button>
                  );
                })}
              </div>

              {loading ? (
                <div className="p-5 space-y-3">
                  <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                  <div className="h-11 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
                </div>
              ) : activeBucketItems.length === 0 ? (
                <div className="p-6 text-center">
                  <p className="text-sm text-slate-600 dark:text-slate-300 mb-3">
                    {hwBucket === 'overdue'
                      ? 'No overdue homework assignments.'
                      : hwBucket === 'submitted'
                        ? 'No recently submitted homework awaiting review.'
                        : hwBucket === 'upcoming'
                          ? 'No upcoming homework deadlines.'
                          : 'No pending homework assignments.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('homework')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#6D28D9] dark:text-[#DDD6FE] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 hover:bg-[#E9D5FF] rounded-xl transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Assign Homework
                  </button>
                </div>
              ) : (
                <div>
                  <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                    {activeBucketItems.slice(0, 5).map((item) => {
                      const effectiveStatus = getEffectiveHomeworkStatus(item, today);
                      return (
                        <div
                          key={item.id}
                          className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenHomework(item)}
                            className="min-w-0 flex-1 text-left group"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-semibold text-[#172033] dark:text-white group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] truncate">
                                {item.title}
                              </p>
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${getHomeworkStatusClass(
                                  effectiveStatus
                                )}`}
                              >
                                {formatHomeworkStatusLabel(effectiveStatus)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                              <span>{item.studentName}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.subject}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-mono tabular-nums ${
                                  effectiveStatus === 'overdue'
                                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                    : ''
                                }`}
                              >
                                Due {item.dueDate}
                              </span>
                            </p>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0 self-start sm:self-center">
                            {effectiveStatus === 'assigned' || effectiveStatus === 'overdue' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void onQuickHomeworkStatus(item, HomeworkStatus.SUBMITTED)
                                }
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-semibold text-[#172033] dark:text-slate-200 bg-[#F3E8FF]/80 dark:bg-white/8 hover:bg-[#F3E8FF] rounded-lg transition-colors whitespace-nowrap"
                              >
                                <FileCheck className="w-3.5 h-3.5 text-[#6D28D9] dark:text-[#C4B5FD]" />
                                Submitted
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void onQuickHomeworkStatus(item, HomeworkStatus.COMPLETED)
                                }
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:px-2.5 sm:py-1.5 min-h-[40px] sm:min-h-0 text-xs font-semibold text-emerald-700 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-500/20 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Complete
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <div className="px-4 sm:px-5 py-2.5 bg-[#F8F7FC] dark:bg-[#0F1526] border-t border-[#6D28D9]/10 dark:border-white/8 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      Click any assignment to review or grade
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (hwBucket === 'overdue') {
                          onOpenHomeworkFilter({ status: 'overdue' });
                        } else if (hwBucket === 'submitted') {
                          onOpenHomeworkFilter({ status: 'submitted' });
                        } else if (hwBucket === 'upcoming') {
                          onOpenHomeworkFilter({ dueDatePreset: 'next_7_days' });
                        } else {
                          onOpenHomeworkFilter({ status: 'all' });
                        }
                      }}
                      className="font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1 min-h-[36px] sm:min-h-0"
                    >
                      Open filtered view
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Quick Student Access Strip (No per-student numerical class/homework totals) */}
      {canStudents && (
        <section className={`${NAVY_PANEL_CLASS} overflow-hidden`}>
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#6D28D9] text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-4 h-4" />
              </div>
              <h2 className="text-base font-bold text-white truncate">
                Student Profiles Quick Access
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="text-sm font-semibold text-[#FDBA74] hover:text-white whitespace-nowrap"
            >
              Open Student Management →
            </button>
          </div>

          {activeStudents.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-300">
              No active student profiles yet. Open Student Management to add your first student.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10">
              {activeStudents.slice(0, 6).map((student) => (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => onOpenStudent(student.id)}
                  className="text-left p-5 hover:bg-white/[0.04] transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getStudentAvatarGradient(
                        student.fullName
                      )} text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs`}
                    >
                      {getStudentInitials(student.fullName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {student.fullName}
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5 truncate">
                        {student.subjects.join(' · ')}
                        {student.grade ? ` · ${student.grade}` : ''}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
