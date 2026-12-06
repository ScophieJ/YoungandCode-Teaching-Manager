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
  GraduationCap,
  KeyRound,
  Layers,
  Sparkles,
  Users,
  Wallet,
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
  type StudentEnrollment,
  type StudentResource,
} from '../../types/teaching';
import { todayIsoDate } from '../../lib/firestoreService';
import { useTimeAwareGreeting } from '../../lib/greeting';
import {
  claimLearnerAccessCodeApi,
  submitLearnerLinkRequest,
  validateLearnerAccessCodeApi,
} from '../../lib/platformService';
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
import { DashboardHero } from '../DashboardHero';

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
  loading: boolean;
  onNavigate: (tab: LearnerNavTab) => void;
  onSelectStudentId?: (studentId: string) => void;
  claimBanner?: { type: 'success' | 'error'; text: string } | null;
  onDismissClaimBanner?: () => void;
}

export function LearnerDashboardView({
  firebaseUser,
  platformUser,
  linkedStudents,
  lessonPlans,
  homework,
  aiReports,
  monthlyReports,
  announcements,
  linkRequests,
  enrollments = [],
  loading,
  onNavigate,
  onSelectStudentId,
  claimBanner,
  onDismissClaimBanner,
}: LearnerDashboardViewProps) {
  const [inviteCode, setInviteCode] = useState('');
  const [studentNameReq, setStudentNameReq] = useState('');
  const [linkStatusMsg, setLinkStatusMsg] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const isParent = platformUser.role === PlatformRole.PARENT;
  const today = todayIsoDate();
  const { headline, formattedDate } = useTimeAwareGreeting(
    platformUser.displayName,
    platformUser.timezone
  );

  const upcomingLessons = lessonPlans
    .filter((p) => isScheduledLessonStatus(p.status) && p.scheduledDate >= today)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

  const pendingHomework = homework
    .filter((h) => {
      const eff = getEffectiveHomeworkStatus(h, today);
      return eff === 'assigned' || eff === 'overdue';
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const handleClaimCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    setLinkStatusMsg(null);
    setLinking(true);
    try {
      const check = await validateLearnerAccessCodeApi(firebaseUser, inviteCode);
      if (!check.canClaim) {
        throw new Error(check.message || 'This learner access code cannot be claimed.');
      }
      const res = await claimLearnerAccessCodeApi(firebaseUser, inviteCode);
      setInviteCode('');
      setLinkStatusMsg(
        `Linked to ${res.studentName} (${res.maskedCode}). Lessons, homework, and approved reports are now synced.`
      );
    } catch (err) {
      setLinkError(err instanceof Error ? err.message : 'Unable to verify learner access code.');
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

  const openChildSection = (childId: string, tab: LearnerNavTab) => {
    onSelectStudentId?.(childId);
    onNavigate(tab);
  };

  const portalFeatures: Array<{
    tab: LearnerNavTab;
    title: string;
    description: string;
    icon: typeof CalendarClock;
    iconWrapClass: string;
  }> = [
    ...(isParent
      ? [
          {
            tab: 'enrol' as LearnerNavTab,
            title: 'Online Programme Enrolment',
            description: 'Add a child, explore courses, and complete online tuition enrolment',
            icon: GraduationCap,
            iconWrapClass:
              'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C]',
          },
          {
            tab: 'payments' as LearnerNavTab,
            title: 'Payments & Receipts',
            description: 'Manage monthly payment dates, balances, and official receipts',
            icon: Wallet,
            iconWrapClass:
              'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
          },
        ]
      : []),
    {
      tab: 'schedule',
      title: 'Class Schedule',
      description: 'View upcoming sessions, times, and lesson history',
      icon: CalendarClock,
      iconWrapClass:
        'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD]',
    },
    {
      tab: 'homework',
      title: 'Homework & Tasks',
      description: 'Check assigned exercises, due dates, and feedback',
      icon: CheckSquare,
      iconWrapClass:
        'bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C]',
    },
    {
      tab: 'curriculum',
      title: 'Courses & Schemes',
      description: 'Explore enrolled courses and weekly learning topics',
      icon: Layers,
      iconWrapClass:
        'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300',
    },
    {
      tab: 'reports',
      title: 'Approved Reports',
      description: 'Read approved class summaries and monthly PDF reports',
      icon: FileBarChart2,
      iconWrapClass:
        'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
    },
    {
      tab: 'resources',
      title: 'Learning Resources',
      description: 'Open worksheets, guides, and shared study boards',
      icon: FolderOpen,
      iconWrapClass: 'bg-[#172033] dark:bg-white/10 text-white',
    },
    {
      tab: 'achievements',
      title: 'History & Milestones',
      description: 'Review completed learning milestones and achievements',
      icon: Award,
      iconWrapClass:
        'bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE]',
    },
  ];

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-36 rounded-2xl bg-white dark:bg-[#14192B] border border-[#6D28D9]/10 dark:border-white/10 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2].map((i) => (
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
      {claimBanner && (
        <div
          role="status"
          className={`p-3.5 sm:p-4 rounded-xl border text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 ${
            claimBanner.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{claimBanner.text}</span>
          {onDismissClaimBanner && (
            <button
              type="button"
              onClick={onDismissClaimBanner}
              className="text-xs font-semibold underline shrink-0 self-end sm:self-center min-h-[36px] px-1"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Personalized Role-Specific Welcome Hero */}
      <DashboardHero
        eyebrow={isParent ? 'PARENT PORTAL' : 'STUDENT STUDIO'}
        mainHeading={`${headline}.`}
        supportingHeading={
          isParent
            ? "Stay connected with every step of your family's learning journey."
            : "Let's make steady progress across today's lessons and goals."
        }
        description={
          linkedStudents.length > 0
            ? isParent
              ? `Your family portal is ready for ${linkedStudents
                  .map((s) => s.fullName)
                  .join(', ')}. Review upcoming classes, homework updates, programmes and approved progress reports.`
              : `Your learning studio is ready, ${linkedStudents
                  .map((s) => s.fullName)
                  .join(', ')}. Stay on top of upcoming classes, complete homework tasks and explore your course materials.`
            : 'Link your student profile with an instructor access code or request teacher approval to unlock schedules, coursework and progress reports.'
        }
        dateLabel={formattedDate}
        roleLabel={isParent ? 'Parent & Guardian' : 'Student Learner'}
        visual={isParent ? VISUAL_ASSETS.mentorshipSession : VISUAL_ASSETS.programmingLab}
        visualTitle={isParent ? 'Family Academic Space' : 'Personal Learning Studio'}
        actions={
          linkedStudents.length > 0 || isParent ? (
            <>
              {isParent && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('enrol')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 text-sm font-semibold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl shadow-sm transition-colors sm:whitespace-nowrap sm:shrink-0 max-w-full"
                  >
                    <GraduationCap className="w-4 h-4 shrink-0" />
                    Enrol a Child
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('payments')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 text-sm font-semibold bg-white/12 hover:bg-white/20 text-white border border-white/20 rounded-xl transition-colors sm:whitespace-nowrap sm:shrink-0 max-w-full backdrop-blur-xs"
                  >
                    <Wallet className="w-4 h-4 shrink-0" />
                    Payments &amp; Receipts
                  </button>
                </>
              )}
              {linkedStudents.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('homework')}
                    className={
                      isParent
                        ? 'inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 text-sm font-semibold bg-white/12 hover:bg-white/20 text-white border border-white/20 rounded-xl transition-colors sm:whitespace-nowrap sm:shrink-0 max-w-full backdrop-blur-xs'
                        : 'inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 text-sm font-semibold bg-[#F97316] hover:bg-[#EA580C] text-white rounded-xl shadow-sm transition-colors sm:whitespace-nowrap sm:shrink-0 max-w-full'
                    }
                  >
                    <CheckSquare className="w-4 h-4 shrink-0" />
                    Open Homework
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('curriculum')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 text-sm font-semibold bg-white/12 hover:bg-white/20 text-white border border-white/20 rounded-xl transition-colors sm:whitespace-nowrap sm:shrink-0 max-w-full backdrop-blur-xs"
                  >
                    <Layers className="w-4 h-4 shrink-0" />
                    Courses &amp; Schemes
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('reports')}
                    className="inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-[42px] px-3.5 sm:px-4 py-2 text-sm font-semibold bg-white/12 hover:bg-white/20 text-white border border-white/20 rounded-xl transition-colors sm:whitespace-nowrap sm:shrink-0 max-w-full backdrop-blur-xs"
                  >
                    <FileBarChart2 className="w-4 h-4 shrink-0" />
                    Progress Reports
                  </button>
                </>
              )}
            </>
          ) : undefined
        }
      />

      {/* Parent Authorized Children Quick Access (No numeric counts or percentages) */}
      {isParent && linkedStudents.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
            <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
              Authorized Children
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {linkedStudents.map((child) => (
              <div key={child.id} className={`${ELEVATED_CARD_CLASS} p-4 sm:p-5 space-y-4`}>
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

                <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 pt-2 border-t border-[#6D28D9]/10 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => openChildSection(child.id, 'schedule')}
                    className="px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/20 hover:bg-[#F3E8FF] rounded-lg transition-colors text-center"
                  >
                    Schedule
                  </button>
                  <button
                    type="button"
                    onClick={() => openChildSection(child.id, 'homework')}
                    className="px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-[#C2410C] dark:text-[#FDBA74] bg-[#FFF7ED] dark:bg-[#F97316]/20 hover:bg-orange-100 rounded-lg transition-colors text-center"
                  >
                    Homework
                  </button>
                  <button
                    type="button"
                    onClick={() => openChildSection(child.id, 'reports')}
                    className="px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/20 hover:bg-emerald-100 rounded-lg transition-colors text-center"
                  >
                    Reports
                  </button>
                </div>
              </div>
            ))}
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

            <div className="lg:col-span-8 p-4 sm:p-6 lg:p-7 space-y-5">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[#172033] dark:text-white flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0" />
                  {isParent ? 'Add a Child or Connect Existing Profile' : 'Activate Student Access'}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {isParent
                    ? 'Register your child directly for online programme enrolment, or link an existing profile using an instructor access code.'
                    : 'For student privacy, records appear only after linking via an instructor access code or approved teacher request.'}
                </p>
              </div>

              {isParent && (
                <div className="p-4 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/15 border border-[#F97316]/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#172033] dark:text-white">
                      New to ZetaHub Acad? Enrol your child online
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Add your child&apos;s profile, choose a technology or academic programme, and select one-time or monthly tuition.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('enrol')}
                    className={`${ACCENT_BTN_CLASS} w-full sm:w-auto shrink-0`}
                  >
                    <GraduationCap className="w-4 h-4" />
                    Add Child &amp; Enrol
                  </button>
                </div>
              )}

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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                <form onSubmit={handleClaimCode} className={`${LAVENDER_PANEL_CLASS} p-4 sm:p-5 space-y-3`}>
                  <h3 className="text-sm font-bold text-[#172033] dark:text-white">
                    Option 1: Enter Learner Access Code
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Paste the single-use access code shared by your ZetaHub Acad administrator (e.g., ZHA-XXXX-XXXX-XXXX).
                  </p>
                  <input
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="ZHA-XXXX-XXXX-XXXX"
                    className={`${INPUT_CLASS} font-mono uppercase`}
                  />
                  <button type="submit" disabled={linking} className={`w-full ${ACCENT_BTN_CLASS}`}>
                    {linking ? 'Verifying & Linking...' : 'Claim Access Code'}
                  </button>
                </form>

                <form
                  onSubmit={handleSubmitLinkRequest}
                  className={`${SUBTLE_SURFACE_CLASS} p-4 sm:p-5 space-y-3`}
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
                      className={`${SUBTLE_SURFACE_CLASS} flex flex-wrap items-center justify-between gap-2 text-xs p-3`}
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

      {/* Feature Navigation Cards (No sensitive statistics or percentages on welcome screen) */}
      <section aria-label="Portal sections" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-2">
          <h2 className="text-sm font-bold uppercase tracking-[0.08em] text-slate-600 dark:text-slate-300">
            Explore Your Learning Portal
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Detailed progress &amp; metrics are available inside each section
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {portalFeatures.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className={`group text-left ${ELEVATED_CARD_CLASS} p-4 sm:p-5 hover:border-[#6D28D9]/40 transition-all flex items-start justify-between gap-3`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform ${item.iconWrapClass}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#172033] dark:text-white group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] transition-colors">
                      {item.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#6D28D9] dark:group-hover:text-[#C4B5FD] shrink-0 mt-1 transition-colors" />
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Upcoming Class Schedule
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('schedule')}
                className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1 min-h-[36px]"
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
                  <div key={plan.id} className="p-4 sm:px-5 flex flex-col min-[420px]:flex-row min-[420px]:items-start justify-between gap-2 min-[420px]:gap-3">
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
                      className={`px-2 py-0.5 text-[11px] font-medium rounded-md border shrink-0 self-start ${getLessonStatusClass(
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
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckSquare className="w-4 h-4 text-[#F97316]" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Assigned Homework
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('homework')}
                className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1 min-h-[36px]"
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
                    <div key={hw.id} className="p-4 sm:px-5 flex flex-col min-[420px]:flex-row min-[420px]:items-center justify-between gap-2 min-[420px]:gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                          {hw.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          {hw.studentName} · {hw.subject} · Due {hw.dueDate}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border shrink-0 self-start min-[420px]:self-center ${getHomeworkStatusClass(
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
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Announcements &amp; Reminders
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline min-h-[36px] inline-flex items-center"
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
                    <div className="flex flex-wrap items-center justify-between gap-2">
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

          <div className={`${CARD_CLASS} p-4 sm:p-5 space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-base font-bold text-[#172033] dark:text-white">
                  Recent Feedback &amp; Reports
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('achievements')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline min-h-[36px]"
              >
                <Award className="w-3.5 h-3.5" />
                Milestones
              </button>
            </div>

            {monthlyReports[0] ? (
              <div className="p-4 rounded-xl bg-emerald-50/75 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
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
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:underline min-h-[36px] inline-flex items-center"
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
                  className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline min-h-[36px] inline-flex items-center"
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
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
                  <h2 className="text-base font-bold text-[#172033] dark:text-white">
                    Enrolled Courses
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('curriculum')}
                  className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline inline-flex items-center gap-1 min-h-[36px]"
                >
                  Open schemes
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                {enrollments.slice(0, 4).map((enr) => (
                  <button
                    key={enr.id}
                    type="button"
                    onClick={() => onNavigate('curriculum')}
                    className="w-full text-left p-4 sm:px-5 flex items-center justify-between gap-3 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#172033] dark:text-white truncate">
                        {enr.courseTitle}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {enr.studentName} · {enr.gradeOrLevel}
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
