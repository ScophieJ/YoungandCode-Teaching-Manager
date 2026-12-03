import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  Bell,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  FileBarChart2,
  FolderOpen,
  KeyRound,
  Sparkles,
} from 'lucide-react';
import {
  formatHomeworkStatusLabel,
  formatLessonStatusLabel,
  getEffectiveHomeworkStatus,
  isScheduledLessonStatus,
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
  type StudentResource,
} from '../../types/teaching';
import { todayIsoDate } from '../../lib/firestoreService';
import { claimStudentInviteCode, submitLearnerLinkRequest } from '../../lib/platformService';
import {
  CARD_CLASS,
  getHomeworkStatusClass,
  getLessonStatusClass,
  getSubjectBadgeClass,
  INPUT_CLASS,
} from '../../lib/uiTokens';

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
  loading,
  onNavigate,
}: LearnerDashboardViewProps) {
  const [inviteCode, setInviteCode] = useState('');
  const [studentNameReq, setStudentNameReq] = useState('');
  const [linkStatusMsg, setLinkStatusMsg] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const today = todayIsoDate();
  const upcomingLessons = lessonPlans
    .filter((p) => isScheduledLessonStatus(p.status) && p.scheduledDate >= today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const completedLessonsCount = lessonPlans.filter((p) => p.status === 'completed').length;

  const pendingHomework = homework
    .filter((h) => {
      const eff = getEffectiveHomeworkStatus(h, today);
      return eff === 'assigned' || eff === 'overdue';
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const approvedReportsCount = monthlyReports.length + aiReports.length;
  const totalResourcesCount = resources.length + integrationResources.length;

  const handleClaimCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    setLinkStatusMsg(null);
    setLinking(true);
    try {
      const role =
        platformUser.role === PlatformRole.PARENT
          ? PlatformRole.PARENT
          : PlatformRole.STUDENT;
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
      const role =
        platformUser.role === PlatformRole.PARENT
          ? PlatformRole.PARENT
          : PlatformRole.STUDENT;
      await submitLearnerLinkRequest(firebaseUser, role, studentNameReq);
      setStudentNameReq('');
      setLinkStatusMsg(
        'Link request sent to YoungAndCode staff for approval.'
      );
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Unable to submit link request.');
    } finally {
      setLinking(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-32 rounded-2xl bg-white dark:bg-[#131D33] border border-slate-200 dark:border-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl bg-white dark:bg-[#131D33] border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Personalized Greeting Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0B2545] via-[#0369A1] to-[#0D9488] text-white p-6 sm:p-7 shadow-lg shadow-sky-900/10">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
              {platformUser.role === PlatformRole.PARENT
                ? 'Family Learning Overview'
                : 'Student Learning Studio'}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {platformUser.displayName}
            </h1>
            <p className="text-sm text-sky-100/90 max-w-2xl">
              {linkedStudents.length > 0
                ? `Connected to ${linkedStudents.map((s) => s.fullName).join(', ')}. Review upcoming sessions, submit homework, and download approved academic progress reports.`
                : 'Link your student profile with an instructor access code or request teacher approval to unlock schedules, homework, and reports.'}
            </p>
          </div>
          {linkedStudents.length > 0 && (
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate('homework')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-white text-sky-900 hover:bg-sky-50 rounded-xl transition-colors"
              >
                <CheckSquare className="w-4 h-4" />
                Homework ({pendingHomework.length})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/20 rounded-xl transition-colors"
              >
                <FileBarChart2 className="w-4 h-4" />
                Progress Reports
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty-state Student Linking Card if no linked students */}
      {linkedStudents.length === 0 && (
        <div className={`${CARD_CLASS} p-6 sm:p-8 space-y-6`}>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              Connect to Your Student Profile
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              For student privacy, accounts only display records after linking via an instructor
              access code or approved request.
            </p>
          </div>

          {linkError && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300">
              {linkError}
            </div>
          )}
          {linkStatusMsg && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{linkStatusMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form
              onSubmit={handleClaimCode}
              className="p-5 rounded-xl bg-slate-50/90 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Option 1: Enter Student Access Code
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Paste the invite code shared by your YoungAndCode teacher (e.g., YC-TAHIR-4829).
              </p>
              <input
                type="text"
                required
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="YC-STUDENT-1234"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
              <button
                type="submit"
                disabled={linking}
                className="w-full px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-emerald-600 hover:from-sky-700 hover:to-emerald-700 rounded-xl disabled:opacity-60 transition-all"
              >
                {linking ? 'Linking...' : 'Claim Access Code'}
              </button>
            </form>

            <form
              onSubmit={handleSubmitLinkRequest}
              className="p-5 rounded-xl bg-slate-50/90 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Option 2: Request Instructor Approval
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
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
                className="w-full px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl disabled:opacity-60 transition-colors"
              >
                Send Link Request
              </button>
            </form>
          </div>

          {linkRequests.length > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Your Link Requests
              </p>
              {linkRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between text-xs p-3 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    Student: {req.requestedStudentName}
                  </span>
                  <span className="font-semibold capitalize text-sky-700 dark:text-sky-300">
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('schedule')}
          className={`${CARD_CLASS} p-5 text-left hover:border-sky-300 dark:hover:border-sky-600 transition-colors`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Upcoming Classes
            </span>
            <CalendarClock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {upcomingLessons.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {completedLessonsCount} completed lessons
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('homework')}
          className={`${CARD_CLASS} p-5 text-left hover:border-orange-300 dark:hover:border-orange-600 transition-colors`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Pending Homework
            </span>
            <CheckSquare className="w-4 h-4 text-orange-600 dark:text-orange-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {pendingHomework.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {homework.length} total assigned
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('reports')}
          className={`${CARD_CLASS} p-5 text-left hover:border-emerald-300 dark:hover:border-emerald-600 transition-colors`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Approved Reports
            </span>
            <FileBarChart2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {approvedReportsCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {monthlyReports.length} monthly · {aiReports.length} class
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('resources')}
          className={`${CARD_CLASS} p-5 text-left hover:border-indigo-300 dark:hover:border-indigo-600 transition-colors`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Learning Resources
            </span>
            <FolderOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {totalResourcesCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Worksheets &amp; linked boards
          </p>
        </button>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upcoming Classes & Pending Homework */}
        <div className="lg:col-span-7 space-y-6">
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Upcoming Class Schedule
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-1"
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
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingLessons.slice(0, 4).map((plan) => (
                  <div key={plan.id} className="p-4 sm:px-5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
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
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Assigned Homework
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('homework')}
                className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-1"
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
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingHomework.slice(0, 4).map((hw) => {
                  const eff = getEffectiveHomeworkStatus(hw, today);
                  return (
                    <div key={hw.id} className="p-4 sm:px-5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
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

        {/* Announcements & Approved Progress Highlights */}
        <div className="lg:col-span-5 space-y-6">
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Announcements
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline"
              >
                View updates
              </button>
            </div>
            {announcements.length === 0 ? (
              <div className="p-6 text-sm text-slate-500 dark:text-slate-400 text-center">
                No new announcements posted yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {announcements.slice(0, 3).map((ann) => (
                  <div key={ann.id} className="p-4 sm:px-5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ann.title}
                      </p>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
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
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Latest Approved Progress
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
              >
                <Award className="w-3.5 h-3.5" />
                Milestones
              </button>
            </div>

            {monthlyReports[0] ? (
              <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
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
              <div className="p-4 rounded-xl bg-sky-50/70 dark:bg-sky-500/10 border border-sky-200/70 dark:border-sky-500/20 space-y-2">
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  {aiReports[0].lessonTopic}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {aiReports[0].demonstratedUnderstanding || aiReports[0].teacherObservations}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline"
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
        </div>
      </div>
    </div>
  );
}
