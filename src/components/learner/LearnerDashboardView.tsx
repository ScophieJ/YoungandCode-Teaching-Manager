import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  FileBarChart2,
  FolderOpen,
  KeyRound,
  Layers,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  formatHomeworkStatusLabel,
  formatLessonStatusLabel,
  getEffectiveHomeworkStatus,
  isScheduledLessonStatus,
  LessonPlanStatus,
  PlatformRole,
  type ApprovedAiReport,
  type Homework,
  type IntegrationResource,
  type LearnerLinkRequest,
  type LearnerNavTab,
  type LessonPlan,
  type MonthlyReport,
  type PlatformAnnouncement,
  type PlatformUser,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type StudentResource,
} from '../../types/teaching';
import { todayIsoDate } from '../../lib/firestoreService';
import { claimStudentInviteCode, submitLearnerLinkRequest } from '../../lib/platformService';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  getHomeworkStatusClass,
  getLessonStatusClass,
  getStudentAvatarGradient,
  getStudentInitials,
  getSubjectBadgeClass,
  INPUT_CLASS,
  LAVENDER_PANEL_CLASS,
  SECONDARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
} from '../../lib/uiTokens';
import { VISUAL_ASSETS } from '../../lib/visualAssets';

interface LearnerDashboardViewProps {
  firebaseUser: User;
  platformUser: PlatformUser;
  linkedStudents: Student[];
  lessonPlans: LessonPlan[];
  homework: Homework[];
  resources: StudentResource[];
  integrationResources: IntegrationResource[];
  aiReports: ApprovedAiReport[];
  monthlyReports: MonthlyReport[];
  announcements: PlatformAnnouncement[];
  linkRequests: LearnerLinkRequest[];
  enrollments?: StudentEnrollment[];
  curricula?: StudentCurriculum[];
  loading: boolean;
  onNavigate: (tab: LearnerNavTab) => void;
}

export function LearnerDashboardView({
  firebaseUser,
  platformUser,
  linkedStudents,
  lessonPlans,
  homework,
  resources,
  integrationResources,
  aiReports,
  monthlyReports,
  announcements,
  linkRequests,
  enrollments = [],
  curricula = [],
  loading,
  onNavigate,
}: LearnerDashboardViewProps) {
  const [inviteCode, setInviteCode] = useState('');
  const [studentNameReq, setStudentNameReq] = useState('');
  const [linkStatusMsg, setLinkStatusMsg] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const isParent = platformUser.role === PlatformRole.PARENT;
  const today = todayIsoDate();

  const upcomingLessons = lessonPlans
    .filter((p) => isScheduledLessonStatus(p.status) && p.scheduledDate >= today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const completedLessonsCount = lessonPlans.filter(
    (p) => p.status === LessonPlanStatus.COMPLETED
  ).length;
  const cancelledLessonsCount = lessonPlans.filter(
    (p) => p.status === LessonPlanStatus.CANCELLED
  ).length;
  const attendanceTotal = completedLessonsCount + cancelledLessonsCount;
  const attendanceRate =
    attendanceTotal > 0 ? Math.round((completedLessonsCount / attendanceTotal) * 100) : null;

  const pendingHomework = homework
    .filter((h) => {
      const eff = getEffectiveHomeworkStatus(h, today);
      return eff === 'assigned' || eff === 'overdue';
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const approvedReportsCount = monthlyReports.length + aiReports.length;
  const totalResourcesCount = resources.length + integrationResources.length;

  const avgCourseProgress =
    enrollments.length > 0
      ? Math.round(
          enrollments.reduce((sum, e) => sum + e.progressPercent, 0) / enrollments.length
        )
      : 0;

  const handleClaimCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    setLinkStatusMsg(null);
    setLinking(true);
    try {
      const role = isParent ? PlatformRole.PARENT : PlatformRole.STUDENT;
      const res = await claimStudentInviteCode(firebaseUser, inviteCode, role);
      setInviteCode('');
      setLinkStatusMsg(
        `Linked to ${res.studentName}. Lessons, homework, and approved reports are now synced.`
      );
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Unable to verify invite code.');
    } finally {
      setLinking(false);
    }
  };

  const handleSubmitLinkRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    setLinkStatusMsg(null);
    setLinking(true);
    try {
      const role = isParent ? PlatformRole.PARENT : PlatformRole.STUDENT;
      await submitLearnerLinkRequest(firebaseUser, role, studentNameReq);
      setStudentNameReq('');
      setLinkStatusMsg('Link request sent to ZetaHub Acad staff for approval.');
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Unable to submit link request.');
    } finally {
      setLinking(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-36 rounded-2xl bg-white dark:bg-[#14192B] border border-[#6D28D9]/10 dark:border-white/10 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-white dark:bg-[#14192B] border border-[#6D28D9]/10 dark:border-white/10 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Personalized Role-Specific Greeting Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#172033] via-[#341A6D] to-[#4C1D95] text-white p-6 sm:p-7 shadow-[0_18px_42px_-14px_rgba(23,32,51,0.42)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 w-72 h-72 rounded-full bg-[#6D28D9]/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 w-64 h-64 rounded-full bg-[#F97316]/20 blur-3xl"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
                {isParent ? 'Parent & Guardian Portal' : 'Student Learning Studio'}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Welcome back, {platformUser.displayName}
              </h1>
              <p className="text-sm text-slate-200 max-w-2xl leading-relaxed">
                {linkedStudents.length > 0
                  ? isParent
                    ? `Monitoring academic progress, session attendance, homework completion, and approved reports for ${linkedStudents
                        .map((s) => s.fullName)
                        .join(', ')}.`
                    : `Connected to ${linkedStudents
                        .map((s) => s.fullName)
                        .join(', ')}. Review your enrolled courses, upcoming sessions, homework, and approved academic reports.`
                  : 'Link your student profile with an instructor access code or request teacher approval to unlock schedules, coursework, and progress reports.'}
              </p>
            </div>

            {linkedStudents.length > 0 && (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('homework')}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl shadow-sm transition-colors whitespace-nowrap"
                >
                  <CheckSquare className="w-4 h-4" />
                  Homework ({pendingHomework.length})
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('curriculum')}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold bg-white/12 hover:bg-white/20 text-white border border-white/20 rounded-xl transition-colors whitespace-nowrap"
                >
                  <Layers className="w-4 h-4" />
                  Courses ({enrollments.length})
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold bg-white/12 hover:bg-white/20 text-white border border-white/20 rounded-xl transition-colors whitespace-nowrap"
                >
                  <FileBarChart2 className="w-4 h-4" />
                  Progress Reports
                </button>
              </div>
            )}
          </div>

          <div className="hidden lg:block lg:col-span-4">
            <div
              className={`relative aspect-video rounded-xl overflow-hidden ring-1 ring-white/20 shadow-lg bg-gradient-to-br ${VISUAL_ASSETS.mentorshipSession.fallbackGradient}`}
            >
              <img
                src={VISUAL_ASSETS.mentorshipSession.src}
                alt={VISUAL_ASSETS.mentorshipSession.alt}
                loading="eager"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/75 via-transparent to-transparent" />
              <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-semibold text-white">
                <span>
                  {enrollments.length > 0
                    ? `${avgCourseProgress}% Course Progress`
                    : `${completedLessonsCount} Completed Classes`}
                </span>
                {attendanceRate !== null && (
                  <span className="font-mono tabular-nums text-[#FDBA74]">
                    {attendanceRate}% Attendance
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Parent Multi-Child Academic Summary Strip (shown for Parents with linked children) */}
      {isParent && linkedStudents.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
            <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
              Authorized Children Overview
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {linkedStudents.map((child) => {
              const childEnrollments = enrollments.filter((e) => e.studentId === child.id);
              const childDoneClasses = lessonPlans.filter(
                (p) => p.studentId === child.id && p.status === LessonPlanStatus.COMPLETED
              ).length;
              const childPendingHw = pendingHomework.filter(
                (h) => h.studentId === child.id
              ).length;
              const childReports =
                monthlyReports.filter((r) => r.studentId === child.id).length +
                aiReports.filter((r) => r.studentId === child.id).length;
              const childProgress =
                childEnrollments.length > 0
                  ? Math.round(
                      childEnrollments.reduce((s, e) => s + e.progressPercent, 0) /
                        childEnrollments.length
                    )
                  : 0;

              return (
                <div key={child.id} className={`${ELEVATED_CARD_CLASS} p-5 space-y-3`}>
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getStudentAvatarGradient(
                        child.fullName
                      )} text-white text-xs font-bold flex items-center justify-center shrink-0`}
                    >
                      {getStudentInitials(child.fullName)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172033] dark:text-white truncate">
                        {child.fullName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {child.grade ? `${child.grade} · ` : ''}
                        {child.subjects.join(', ')}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                    <div className={`${SUBTLE_SURFACE_CLASS} py-2 px-1`}>
                      <p className="text-xs font-bold font-mono tabular-nums text-[#172033] dark:text-white">
                        {childDoneClasses}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Classes</p>
                    </div>
                    <div className={`${SUBTLE_SURFACE_CLASS} py-2 px-1`}>
                      <p className="text-xs font-bold font-mono tabular-nums text-[#F97316]">
                        {childPendingHw}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Pending HW</p>
                    </div>
                    <div className={`${SUBTLE_SURFACE_CLASS} py-2 px-1`}>
                      <p className="text-xs font-bold font-mono tabular-nums text-[#6D28D9] dark:text-[#C4B5FD]">
                        {childReports}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">Reports</p>
                    </div>
                  </div>
                  {childEnrollments.length > 0 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600 dark:text-slate-300 font-medium">
                          {childEnrollments.length} enrolled{' '}
                          {childEnrollments.length === 1 ? 'course' : 'courses'}
                        </span>
                        <span className="font-mono tabular-nums font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
                          {childProgress}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#F3E8FF] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#F97316]"
                          style={{ width: `${childProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Empty-state Student Linking Card */}
      {linkedStudents.length === 0 && (
        <div className={`${ELEVATED_CARD_CLASS} overflow-hidden`}>
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-4 relative min-h-[180px] bg-gradient-to-br from-[#172033] via-[#4C1D95] to-[#6D28D9]">
              <img
                src={VISUAL_ASSETS.mathematicsStudy.src}
                alt={VISUAL_ASSETS.mathematicsStudy.alt}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/85 via-[#172033]/35 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
                  Verified Family Privacy
                </p>
                <p className="text-base font-bold">Connect to Your Student Profile</p>
              </div>
            </div>

            <div className="lg:col-span-8 p-6 sm:p-7 space-y-5">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#172033] dark:text-white flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#6D28D9] dark:text-[#C4B5FD]" />
                  Activate Student Access
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  For student privacy, records appear only after linking via an instructor access
                  code or approved teacher request.
                </p>
              </div>

              {linkError && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-sm text-rose-700 dark:text-rose-300">
                  {linkError}
                </div>
              )}
              {linkStatusMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{linkStatusMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <form onSubmit={handleClaimCode} className={`${LAVENDER_PANEL_CLASS} p-5 space-y-3`}>
                  <h3 className="text-sm font-bold text-[#172033] dark:text-white">
                    Option 1: Enter Student Access Code
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Paste the invite code shared by your ZetaHub Acad instructor (e.g., YC-TAHIR-4829).
                  </p>
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="YC-STUDENT-1234"
                    className={`${INPUT_CLASS} font-mono uppercase`}
                  />
                  <button type="submit" disabled={linking} className={`w-full ${ACCENT_BTN_CLASS}`}>
                    {linking ? 'Linking...' : 'Claim Access Code'}
                  </button>
                </form>

                <form
                  onSubmit={handleSubmitLinkRequest}
                  className={`${SUBTLE_SURFACE_CLASS} p-5 space-y-3`}
                >
                  <h3 className="text-sm font-bold text-[#172033] dark:text-white">
                    Option 2: Request Instructor Approval
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    No invite code handy? Submit the student&apos;s full name for your teacher to approve.
                  </p>
                  <input
                    type="text"
                    required
                    value={studentNameReq}
                    onChange={(e) => setStudentNameReq(e.target.value)}
                    placeholder="Student full name"
                    className={INPUT_CLASS}
                  />
                  <button
                    type="submit"
                    disabled={linking}
                    className={`w-full ${SECONDARY_BTN_CLASS}`}
                  >
                    Send Link Request
                  </button>
                </form>
              </div>

              {linkRequests.length > 0 && (
                <div className="pt-2 border-t border-[#6D28D9]/10 dark:border-white/10 space-y-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Your Link Requests
                  </p>
                  {linkRequests.map((req) => (
                    <div
                      key={req.id}
                      className={`${SUBTLE_SURFACE_CLASS} flex items-center justify-between text-xs p-3`}
                    >
                      <span className="font-medium text-[#172033] dark:text-slate-200">
                        Student: {req.requestedStudentName}
                      </span>
                      <span className="font-semibold capitalize text-[#6D28D9] dark:text-[#C4B5FD]">
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className={`${ELEVATED_CARD_CLASS} p-5 text-left hover:border-[#6D28D9]/40 transition-colors`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Schedule &amp; Attendance
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#172033] dark:text-white">
            {upcomingLessons.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {completedLessonsCount} completed{attendanceRate !== null ? ` · ${attendanceRate}% rate` : ''}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('homework')}
          className={`${CARD_CLASS} p-5 text-left hover:border-[#F97316]/40 transition-colors`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Pending Homework
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center">
              <CheckSquare className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#172033] dark:text-white">
            {pendingHomework.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {homework.length} total assigned
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className={`${CARD_CLASS} p-5 text-left hover:border-emerald-400/50 transition-colors`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Approved Reports
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <FileBarChart2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#172033] dark:text-white">
            {approvedReportsCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
            {monthlyReports.length} monthly · {aiReports.length} class
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('resources')}
          className={`${CARD_CLASS} p-5 text-left hover:border-[#6D28D9]/35 transition-colors`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
              Learning Resources
            </span>
            <div className="w-9 h-9 rounded-xl bg-[#172033] dark:bg-white/10 text-white flex items-center justify-center">
              <FolderOpen className="w-4 h-4" />
            </div>
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-[#172033] dark:text-white">
            {totalResourcesCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Worksheets &amp; study boards
          </p>
        </button>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Upcoming Class Schedule
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1"
              >
                Full schedule
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {upcomingLessons.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                No upcoming classes scheduled right now.
              </div>
            ) : (
              <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                {upcomingLessons.slice(0, 4).map((plan) => (
                  <div key={plan.id} className="p-4 sm:px-5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[#172033] dark:text-white">
                          {plan.topic}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                            plan.subject
                          )}`}
                        >
                          {plan.subject}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                        {plan.studentName} · {plan.scheduledDate}
                        {plan.scheduledTime ? ` at ${plan.scheduledTime}` : ''}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-medium rounded-md border shrink-0 ${getLessonStatusClass(
                        plan.status
                      )}`}
                    >
                      {formatLessonStatusLabel(plan.status)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-[#F97316]" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Assigned Homework
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('homework')}
                className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1"
              >
                Open all homework
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {pendingHomework.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                All homework is submitted or completed.
              </div>
            ) : (
              <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                {pendingHomework.slice(0, 4).map((hw) => {
                  const eff = getEffectiveHomeworkStatus(hw, today);
                  return (
                    <div key={hw.id} className="p-4 sm:px-5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                          {hw.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          {hw.studentName} · {hw.subject} · Due {hw.dueDate}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border shrink-0 ${getHomeworkStatusClass(
                          eff
                        )}`}
                      >
                        {formatHomeworkStatusLabel(eff)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Announcements
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
              >
                View updates
              </button>
            </div>
            {announcements.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                No new announcements posted yet.
              </div>
            ) : (
              <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                {announcements.slice(0, 3).map((ann) => (
                  <div key={ann.id} className="p-4 sm:px-5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#172033] dark:text-white">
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

          <div className={`${CARD_CLASS} p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Latest Approved Progress
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
              >
                <Award className="w-3.5 h-3.5" />
                Milestones
              </button>
            </div>

            {monthlyReports[0] ? (
              <div className="p-4 rounded-xl bg-emerald-50/75 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#172033] dark:text-white">
                    {monthlyReports[0].studentName} · {monthlyReports[0].reportingMonthLabel}
                  </p>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Approved
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
                  {monthlyReports[0].overallMonthlyAssessment ||
                    monthlyReports[0].progressMadeDuringMonth ||
                    monthlyReports[0].conclusion}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                >
                  Open full monthly report →
                </button>
              </div>
            ) : aiReports[0] ? (
              <div className={`${LAVENDER_PANEL_CLASS} p-4 space-y-2`}>
                <p className="text-sm font-bold text-[#172033] dark:text-white">
                  {aiReports[0].lessonTopic}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {aiReports[0].demonstratedUnderstanding || aiReports[0].teacherObservations}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                >
                  Read full report →
                </button>
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Approved class and monthly progress reports published by your teacher will appear here.
              </p>
            )}
          </div>

          {enrollments.length > 0 && (
            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
                  <h2 className="text-base font-bold text-[#172033] dark:text-white">
                    Enrolled Courses &amp; Progress
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('curriculum')}
                  className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1"
                >
                  Open schemes
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                {enrollments.slice(0, 4).map((enr) => {
                  const cur = curricula.find((c) => c.enrollmentId === enr.id);
                  return (
                    <div key={enr.id} className="p-4 sm:px-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                          {enr.courseTitle}
                        </p>
                        <span className="text-xs font-mono tabular-nums font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
                          {enr.progressPercent}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#F3E8FF] dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#F97316]"
                          style={{ width: `${enr.progressPercent}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {enr.gradeOrLevel} · {enr.completedTopicsCount}/{enr.totalTopicsCount} topics
                        {cur ? ` · ${cur.paceStatus.replace('_', ' ')}` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
