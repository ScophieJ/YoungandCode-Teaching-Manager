import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Crown,
  FileCheck,
  GraduationCap,
  Layers,
  Plus,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ClassReportStatus,
  EnrollmentStatus,
  formatHomeworkStatusLabel,
  getEffectiveHomeworkStatus,
  HomeworkStatus,
  isScheduledLessonStatus,
  LessonPlanStatus,
  localTodayIso,
  StudentStatus,
  Subject,
  UnderstandingLevel,
  type CanonicalHomeworkStatus,
  type ClassReport,
  type Homework,
  type LessonPlan,
  type NavTab,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
} from '../types/teaching';
import {
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  getHomeworkStatusClass,
  getStudentAvatarGradient,
  getStudentInitials,
  getSubjectBadgeClass,
  getUnderstandingBadgeClass,
  LAVENDER_PANEL_CLASS,
  NAVY_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../lib/uiTokens';
import { VISUAL_ASSETS } from '../lib/visualAssets';
import type { HomeworkDueDateFilter } from './HomeworkView';

type DashboardHwBucket = 'pending' | 'submitted' | 'overdue' | 'upcoming';

interface DashboardViewProps {
  teacherName?: string;
  isOwner?: boolean;
  students: Student[];
  lessonPlans: LessonPlan[];
  classReports: ClassReport[];
  homework: Homework[];
  enrollments?: StudentEnrollment[];
  curricula?: StudentCurriculum[];
  loading: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenStudent: (studentId: string) => void;
  onStartClassFromPlan: (plan: LessonPlan) => void;
  onQuickHomeworkStatus: (item: Homework, nextStatus: HomeworkStatus) => Promise<void>;
  onOpenHomework: (item: Homework) => void;
  onOpenHomeworkFilter: (opts: {
    status?: 'all' | CanonicalHomeworkStatus;
    dueDatePreset?: HomeworkDueDateFilter;
  }) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardView({
  teacherName = 'Teacher',
  isOwner = false,
  students,
  lessonPlans,
  classReports,
  homework,
  enrollments = [],
  curricula = [],
  loading,
  onNavigate,
  onOpenStudent,
  onStartClassFromPlan,
  onQuickHomeworkStatus,
  onOpenHomework,
  onOpenHomeworkFilter,
}: DashboardViewProps) {
  const [hwBucket, setHwBucket] = useState<DashboardHwBucket>('pending');
  const today = localTodayIso();
  const firstName = teacherName.trim().split(/\s+/)[0] || 'Teacher';

  const activeStudents = students.filter((s) => s.status === StudentStatus.ACTIVE);
  const archivedCount = students.length - activeStudents.length;

  const completedClasses = classReports.filter(
    (r) => r.status === ClassReportStatus.COMPLETED
  );
  const liveClass = classReports.find((r) => r.status === ClassReportStatus.IN_PROGRESS);

  // Real session attendance / completion rate from lessonPlans
  const completedLessonsCount = lessonPlans.filter(
    (p) => p.status === LessonPlanStatus.COMPLETED
  ).length;
  const cancelledLessonsCount = lessonPlans.filter(
    (p) => p.status === LessonPlanStatus.CANCELLED
  ).length;
  const attendanceDenominator = completedLessonsCount + cancelledLessonsCount;
  const sessionAttendanceRate =
    attendanceDenominator > 0
      ? Math.round((completedLessonsCount / attendanceDenominator) * 100)
      : null;

  const upcomingLessons = lessonPlans
    .filter((p) => isScheduledLessonStatus(p.status))
    .slice(0, 6);
  const upcomingCount = lessonPlans.filter(
    (p) => isScheduledLessonStatus(p.status)
  ).length;

  // Real enrollment & curriculum completion metrics
  const activeEnrollments = enrollments.filter(
    (e) => e.status === EnrollmentStatus.ACTIVE
  );
  const avgCurriculumProgress =
    curricula.length > 0
      ? Math.round(
          curricula.reduce((sum, cur) => sum + cur.progressPercent, 0) / curricula.length
        )
      : activeEnrollments.length > 0
        ? Math.round(
            activeEnrollments.reduce((sum, e) => sum + e.progressPercent, 0) /
              activeEnrollments.length
          )
        : 0;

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

  const recentReports = completedClasses.slice(0, 5);

  // Real Analytics: Subject breakdown across completed classes
  const mathCompletedCount = completedClasses.filter(
    (r) => r.subject === Subject.MATHEMATICS
  ).length;
  const techCompletedCount = completedClasses.filter(
    (r) => r.subject === Subject.TECHNOLOGY
  ).length;
  const totalCompleted = completedClasses.length;
  const mathPercent =
    totalCompleted > 0 ? Math.round((mathCompletedCount / totalCompleted) * 100) : 0;
  const techPercent = totalCompleted > 0 ? 100 - mathPercent : 0;

  const understandingCounts = [
    {
      level: UnderstandingLevel.MASTERED,
      label: 'Mastered',
      count: completedClasses.filter(
        (r) => r.understandingLevel === UnderstandingLevel.MASTERED
      ).length,
      barClass: 'bg-emerald-500',
      dotClass: 'bg-emerald-500',
    },
    {
      level: UnderstandingLevel.STRONG,
      label: 'Strong',
      count: completedClasses.filter(
        (r) => r.understandingLevel === UnderstandingLevel.STRONG
      ).length,
      barClass: 'bg-[#6D28D9]',
      dotClass: 'bg-[#6D28D9]',
    },
    {
      level: UnderstandingLevel.STEADY,
      label: 'Steady',
      count: completedClasses.filter(
        (r) => r.understandingLevel === UnderstandingLevel.STEADY
      ).length,
      barClass: 'bg-[#4C1D95]',
      dotClass: 'bg-[#4C1D95]',
    },
    {
      level: UnderstandingLevel.DEVELOPING,
      label: 'Developing',
      count: completedClasses.filter(
        (r) => r.understandingLevel === UnderstandingLevel.DEVELOPING
      ).length,
      barClass: 'bg-[#F97316]',
      dotClass: 'bg-[#F97316]',
    },
  ];

  // Real Analytics: Homework completion breakdown
  const hwAssignedCount = homework.filter(
    (h) => getEffectiveHomeworkStatus(h, today) === 'assigned'
  ).length;
  const hwSubmittedCount = recentlySubmittedHomework.length;
  const hwOverdueCount = overdueHomework.length;
  const hwCompletedCount = homework.filter(
    (h) => getEffectiveHomeworkStatus(h, today) === 'completed'
  ).length;
  const totalHwCount = homework.length;
  const hwCompletedPct =
    totalHwCount > 0 ? Math.round((hwCompletedCount / totalHwCount) * 100) : 0;
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference - (hwCompletedPct / 100) * ringCircumference;

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date());

  return (
    <div className="space-y-6">
      {/* Executive Welcome Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#172033] via-[#2E195B] to-[#4C1D95] text-white p-6 sm:p-7 shadow-[0_18px_42px_-14px_rgba(23,32,51,0.45)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 w-80 h-80 rounded-full bg-[#6D28D9]/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 w-72 h-72 rounded-full bg-[#F97316]/20 blur-3xl"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#FDBA74] tabular-nums">
                {formattedDate} · {isOwner ? 'Owner & Lead Instructor' : 'Instructor Workspace'}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {getGreeting()}, {firstName}
              </h1>
              <p className="text-sm text-slate-200 max-w-2xl leading-relaxed">
                {loading
                  ? 'Syncing your students, courses, and session records...'
                  : `Teaching ${activeStudents.length} active ${
                      activeStudents.length === 1 ? 'student' : 'students'
                    } across ${activeEnrollments.length} active course ${
                      activeEnrollments.length === 1 ? 'enrollment' : 'enrollments'
                    }, with ${upcomingCount} upcoming ${
                      upcomingCount === 1 ? 'lesson' : 'lessons'
                    } and ${pendingHomework.length} pending homework ${
                      pendingHomework.length === 1 ? 'task' : 'tasks'
                    }.`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('class-sessions')}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                <ClipboardCheck className="w-4 h-4" />
                {liveClass ? 'Resume Active Class' : 'Start a Class'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('lesson-plans')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <Plus className="w-4 h-4" />
                Plan Lesson
              </button>
              <button
                type="button"
                onClick={() => onNavigate('homework')}
                className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap shrink-0 backdrop-blur-xs"
              >
                <CheckSquare className="w-4 h-4" />
                Assign Homework
              </button>
              {isOwner && (
                <button
                  type="button"
                  onClick={() => onNavigate('owner-admin')}
                  className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 text-sm font-semibold text-[#FDBA74] bg-white/8 hover:bg-white/15 border border-[#FDBA74]/30 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <Crown className="w-4 h-4" />
                  Institution Overview
                </button>
              )}
            </div>
          </div>

          <div className="hidden lg:block lg:col-span-4">
            <div className={`relative aspect-video rounded-xl overflow-hidden ring-1 ring-white/20 shadow-lg bg-gradient-to-br ${VISUAL_ASSETS.educatorAnalytics.fallbackGradient}`}>
              <img
                src={VISUAL_ASSETS.educatorAnalytics.src}
                alt={VISUAL_ASSETS.educatorAnalytics.alt}
                loading="eager"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/75 via-transparent to-transparent" />
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-semibold text-white">
                <span className="truncate">{avgCurriculumProgress}% Avg Scheme Progress</span>
                <span className="font-mono tabular-nums text-[#FDBA74]">
                  {completedClasses.length} Done
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live class banner */}
      {liveClass && (
        <div className={`${LAVENDER_PANEL_CLASS} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3`}>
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
            className={`${PRIMARY_BTN_CLASS} self-start sm:self-center`}
          >
            Open Class Session
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-column Scoped KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('students')}
          className={`group text-left ${ELEVATED_CARD_CLASS} p-5 hover:border-[#6D28D9]/35 transition-all`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Assigned Students
            </span>
            <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center group-hover:scale-105 transition-transform">
              <Users className="w-5 h-5" />
            </div>
          </div>
          {loading ? (
            <div className="h-9 w-16 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
          ) : (
            <p className="text-3xl font-bold text-[#172033] dark:text-white tabular-nums font-mono">
              {activeStudents.length}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            {archivedCount > 0 ? `${archivedCount} archived profiles` : 'Active teaching roster'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('courses')}
          className={`group text-left ${CARD_CLASS} p-5 hover:border-[#6D28D9]/35 transition-all`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Courses &amp; Curricula
            </span>
            <div className="w-10 h-10 rounded-xl bg-[#172033] dark:bg-white/10 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
              <Layers className="w-5 h-5" />
            </div>
          </div>
          {loading ? (
            <div className="h-9 w-16 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
          ) : (
            <p className="text-3xl font-bold text-[#172033] dark:text-white tabular-nums font-mono">
              {activeEnrollments.length}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
            {avgCurriculumProgress}% avg scheme completion
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('class-sessions')}
          className={`group text-left ${CARD_CLASS} p-5 hover:border-emerald-400/50 transition-all`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Sessions &amp; Attendance
            </span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center group-hover:scale-105 transition-transform">
              <ClipboardCheck className="w-5 h-5" />
            </div>
          </div>
          {loading ? (
            <div className="h-9 w-16 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
          ) : (
            <p className="text-3xl font-bold text-[#172033] dark:text-white tabular-nums font-mono">
              {completedClasses.length}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
            {sessionAttendanceRate !== null
              ? `${sessionAttendanceRate}% session completion rate`
              : `${upcomingCount} scheduled upcoming`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('homework')}
          className={`group text-left ${CARD_CLASS} p-5 hover:border-[#F97316]/40 transition-all`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Pending Homework
            </span>
            <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center group-hover:scale-105 transition-transform">
              <CheckSquare className="w-5 h-5" />
            </div>
          </div>
          {loading ? (
            <div className="h-9 w-16 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
          ) : (
            <p className="text-3xl font-bold text-[#172033] dark:text-white tabular-nums font-mono">
              {pendingHomework.length}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
            {hwOverdueCount > 0
              ? `${hwOverdueCount} overdue · ${hwSubmittedCount} submitted`
              : `${hwSubmittedCount} awaiting teacher review`}
          </p>
        </button>
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className={`lg:col-span-7 ${CARD_CLASS} p-5 sm:p-6`}>
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Learning Understanding &amp; Subject Balance
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Computed from your completed class documentation
                </p>
              </div>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300">
              {totalCompleted} {totalCompleted === 1 ? 'session' : 'sessions'}
            </span>
          </div>

          {loading ? (
            <div className="space-y-4">
              <div className="h-8 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse" />
            </div>
          ) : totalCompleted === 0 ? (
            <div className={`${SUBTLE_SURFACE_CLASS} p-6 flex flex-col sm:flex-row items-center gap-5`}>
              <div className={`w-full sm:w-40 aspect-video rounded-xl overflow-hidden shrink-0 bg-gradient-to-br ${VISUAL_ASSETS.heroCodingMath.fallbackGradient}`}>
                <img
                  src={VISUAL_ASSETS.heroCodingMath.src}
                  alt={VISUAL_ASSETS.heroCodingMath.alt}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="text-center sm:text-left">
                <TrendingUp className="w-5 h-5 text-[#6D28D9] dark:text-[#C4B5FD] mx-auto sm:mx-0 mb-1.5" />
                <p className="text-sm font-bold text-[#172033] dark:text-white">
                  No completed classes documented yet
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-3">
                  Complete your first Mathematics or Technology class report to visualize student understanding trends.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('class-sessions')}
                  className={PRIMARY_BTN_CLASS}
                >
                  Start a Class
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
                  <span>Student Understanding Breakdown</span>
                  <span className="font-mono tabular-nums">{totalCompleted} rated</span>
                </div>
                <div className="h-3.5 w-full rounded-full bg-[#F8F7FC] dark:bg-slate-800 overflow-hidden flex gap-0.5 p-0.5">
                  {understandingCounts.map((item) => {
                    if (item.count === 0) return null;
                    const widthPct = (item.count / totalCompleted) * 100;
                    return (
                      <div
                        key={item.level}
                        style={{ width: `${widthPct}%` }}
                        className={`h-full first:rounded-l-full last:rounded-r-full ${item.barClass} transition-all`}
                        title={`${item.label}: ${item.count}`}
                      />
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3">
                  {understandingCounts.map((item) => (
                    <div
                      key={item.level}
                      className={`${SUBTLE_SURFACE_CLASS} flex items-center justify-between px-3 py-2`}
                    >
                      <span className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span className={`w-2.5 h-2.5 rounded-full ${item.dotClass}`} />
                        {item.label}
                      </span>
                      <span className="text-xs font-bold font-mono tabular-nums text-[#172033] dark:text-white">
                        {item.count}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#6D28D9]/10 dark:border-white/10">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-[#4C1D95] dark:text-[#DDD6FE]">
                      Mathematics
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {mathCompletedCount} ({mathPercent}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#F3E8FF] dark:bg-[#6D28D9]/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] transition-all"
                      style={{ width: `${mathPercent}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-[#C2410C] dark:text-[#FDBA74]">
                      Technology
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {techCompletedCount} ({techPercent}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#FFF7ED] dark:bg-[#F97316]/20 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#F97316] to-[#EA580C] transition-all"
                      style={{ width: `${techPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Homework Ring + Session Volume */}
        <section className={`lg:col-span-5 ${CARD_CLASS} p-5 sm:p-6 flex flex-col justify-between gap-5`}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Homework Completion
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Reviewed vs active assignments
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('homework')}
              className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
            >
              View all
            </button>
          </div>

          <div className="flex items-center gap-5">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg className="w-24 h-24 -rotate-90" viewBox="0 0 84 84" aria-hidden="true">
                <circle
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="8"
                  className="stroke-[#F3E8FF] dark:stroke-slate-800"
                />
                <circle
                  cx="42"
                  cy="42"
                  r={ringRadius}
                  fill="none"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  className="stroke-[#6D28D9] transition-all duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-bold font-mono tabular-nums text-[#172033] dark:text-white">
                  {hwCompletedPct}%
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Completed
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2">
              <button
                type="button"
                onClick={() => onOpenHomeworkFilter({ status: 'assigned' })}
                className="w-full flex items-center justify-between text-xs hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] transition-colors"
              >
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#6D28D9]" />
                  Assigned
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#172033] dark:text-white">
                  {hwAssignedCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenHomeworkFilter({ status: 'submitted' })}
                className="w-full flex items-center justify-between text-xs hover:text-[#F97316] transition-colors"
              >
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" />
                  Submitted / Review
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#172033] dark:text-white">
                  {hwSubmittedCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenHomeworkFilter({ status: 'overdue' })}
                className="w-full flex items-center justify-between text-xs hover:text-rose-600 transition-colors"
              >
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  Overdue
                </span>
                <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                  {hwOverdueCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenHomeworkFilter({ status: 'completed' })}
                className="w-full flex items-center justify-between text-xs hover:text-emerald-600 transition-colors"
              >
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  Completed
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#172033] dark:text-white">
                  {hwCompletedCount}
                </span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-[#6D28D9]/10 dark:border-white/10">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
              Sessions per active student
            </p>
            {activeStudents.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500">
                No active students yet.
              </p>
            ) : (
              <div className="space-y-2">
                {activeStudents.slice(0, 3).map((st) => {
                  const stDone = completedClasses.filter(
                    (c) => c.studentId === st.id
                  ).length;
                  const maxDone = Math.max(
                    1,
                    ...activeStudents.map(
                      (s) => completedClasses.filter((c) => c.studentId === s.id).length
                    )
                  );
                  const barPct =
                    stDone > 0 ? Math.max(12, Math.round((stDone / maxDone) * 100)) : 0;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => onOpenStudent(st.id)}
                      className="w-full text-left group"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-[#172033] dark:text-slate-200 group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] truncate">
                          {st.fullName}
                        </span>
                        <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                          {stDone} {stDone === 1 ? 'class' : 'classes'}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#F3E8FF] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#F97316] transition-all"
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Main two-column operational grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Upcoming Lessons */}
          <section className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Upcoming Lessons
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('lesson-plans')}
                className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
              >
                View all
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
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors"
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
                        <button
                          type="button"
                          onClick={() => onOpenStudent(plan.studentId)}
                          className="font-semibold text-[#172033] dark:text-slate-200 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                        >
                          {plan.studentName}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {plan.scheduledDate}
                          {plan.scheduledTime ? ` ${plan.scheduledTime}` : ''}
                        </span>
                        {plan.durationMinutes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{plan.durationMinutes}m</span>
                          </>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onStartClassFromPlan(plan)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[36px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      Start Class
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Assigned Curricula & Schemes Progress */}
          <section className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#172033] dark:bg-white/10 text-white flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Assigned Curricula &amp; Course Progress
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
              >
                Catalogue
              </button>
            </div>

            {activeEnrollments.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Enroll students in courses to track weekly curriculum progression here.
              </div>
            ) : (
              <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                {activeEnrollments.slice(0, 5).map((enr) => (
                  <button
                    key={enr.id}
                    type="button"
                    onClick={() => onOpenStudent(enr.studentId)}
                    className="w-full text-left px-5 py-4 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                          {enr.courseTitle}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {enr.studentName} · {enr.gradeOrLevel} ·{' '}
                          <span className="font-mono tabular-nums">
                            {enr.completedTopicsCount}/{enr.totalTopicsCount} topics
                          </span>
                        </p>
                      </div>
                      <span className="text-xs font-bold font-mono tabular-nums text-[#6D28D9] dark:text-[#C4B5FD] shrink-0">
                        {enr.progressPercent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#F3E8FF] dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#F97316]"
                        style={{ width: `${enr.progressPercent}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right: Homework Hub & Recent Class Reports */}
        <div className="lg:col-span-5 space-y-6">
          <section className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center">
                  <CheckSquare className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Homework Hub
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
                    count: pendingHomework.length,
                    icon: Clock,
                    accent: 'text-[#6D28D9] dark:text-[#C4B5FD]',
                  },
                  {
                    id: 'submitted',
                    label: 'Submitted',
                    count: recentlySubmittedHomework.length,
                    icon: FileCheck,
                    accent: 'text-[#F97316] dark:text-[#FB923C]',
                  },
                  {
                    id: 'overdue',
                    label: 'Overdue',
                    count: overdueHomework.length,
                    icon: AlertTriangle,
                    accent: 'text-rose-600 dark:text-rose-400',
                  },
                  {
                    id: 'upcoming',
                    label: 'Upcoming',
                    count: upcomingDeadlinesHomework.length,
                    icon: Calendar,
                    accent: 'text-emerald-600 dark:text-emerald-400',
                  },
                ] as Array<{
                  id: DashboardHwBucket;
                  label: string;
                  count: number;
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
                    className={`text-left px-2.5 py-2 rounded-xl border transition-all ${
                      active
                        ? 'bg-white dark:bg-[#171E35] border-[#6D28D9]/35 dark:border-[#A78BFA]/45 shadow-xs'
                        : 'bg-transparent border-transparent hover:bg-white/70 dark:hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Icon className={`w-3.5 h-3.5 ${bucket.accent}`} />
                      <span className="text-sm font-bold font-mono tabular-nums text-[#172033] dark:text-white">
                        {bucket.count}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mt-1 truncate">
                      {bucket.label}
                    </p>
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
                        className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors"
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
                        <div className="flex items-center gap-1.5 shrink-0">
                          {effectiveStatus === 'assigned' || effectiveStatus === 'overdue' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void onQuickHomeworkStatus(item, HomeworkStatus.SUBMITTED)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#172033] dark:text-slate-200 bg-[#F3E8FF]/80 dark:bg-white/8 hover:bg-[#F3E8FF] rounded-lg transition-colors whitespace-nowrap"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-500/20 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap"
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
                <div className="px-5 py-2.5 bg-[#F8F7FC] dark:bg-[#0F1526] border-t border-[#6D28D9]/10 dark:border-white/8 flex items-center justify-between text-xs">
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
                    className="font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1"
                  >
                    Open filtered view
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Recent Class Reports
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('class-sessions')}
                className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
              >
                All reports
              </button>
            </div>

            {recentReports.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                Completed class reports will appear here after your first session.
              </div>
            ) : (
              <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                {recentReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="px-5 py-3.5 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                        {rep.topic}
                      </p>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium capitalize rounded-md border shrink-0 ${getUnderstandingBadgeClass(
                          rep.understandingLevel
                        )}`}
                      >
                        {rep.understandingLevel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStudent(rep.studentId)}
                        className="font-semibold text-[#172033] dark:text-slate-200 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD]"
                      >
                        {rep.studentName}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>{rep.subject}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{rep.sessionDate}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{rep.durationMinutes}m</span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Active Roster Cards */}
      <section className={`${NAVY_PANEL_CLASS} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#6D28D9] text-white flex items-center justify-center">
              <GraduationCap className="w-4 h-4" />
            </div>
            <h2 className="text-base font-bold text-white">
              Active Students Roster
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('students')}
            className="text-sm font-semibold text-[#FDBA74] hover:text-white whitespace-nowrap"
          >
            Manage students →
          </button>
        </div>

        {activeStudents.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-300">
            No active students found. Add a student to get started.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10">
            {activeStudents.slice(0, 6).map((student) => {
              const studentClasses = completedClasses.filter(
                (c) => c.studentId === student.id
              ).length;
              const studentPendingHw = pendingHomework.filter(
                (h) => h.studentId === student.id
              ).length;
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => onOpenStudent(student.id)}
                  className="text-left p-5 hover:bg-white/[0.04] transition-colors flex items-start gap-3.5"
                >
                  <div
                    className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getStudentAvatarGradient(
                      student.fullName
                    )} text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-xs`}
                  >
                    {getStudentInitials(student.fullName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-white truncate">
                      {student.fullName}
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5 truncate">
                      {student.subjects.join(' · ')}
                      {student.grade ? ` · ${student.grade}` : ''}
                    </p>
                    <p className="text-xs text-[#FDBA74] mt-2 tabular-nums">
                      {studentClasses} {studentClasses === 1 ? 'class' : 'classes'} completed
                      {' · '}
                      {studentPendingHw} pending hw
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
