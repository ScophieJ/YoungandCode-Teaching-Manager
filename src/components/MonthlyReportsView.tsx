import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  Eye,
  FileBarChart2,
  FileCheck2,
  FilterX,
  Layers,
  Loader2,
  Printer,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  ClassReportStatus,
  EnrollmentStatus,
  getEffectiveHomeworkStatus,
  isScheduledLessonStatus,
  LessonPlanStatus,
  localTodayIso,
  MonthlyReportStatus,
  StudentStatus,
  Subject,
  UnderstandingLevel,
  type ApprovedAiReport,
  type ClassReport,
  type Homework,
  type LessonPlan,
  type MonthlyReport,
  type MonthlyReportDraft,
  type NavTab,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
} from '../types/teaching';
import { generateAiMonthlyReport } from '../lib/aiReportService';
import { deleteMonthlyReport } from '../lib/firestoreService';
import {
  compileMonthlyStudentRecords,
  formatMonthKey,
  getStudentAvailableMonths,
  MONTH_NAMES,
} from '../lib/monthlyReportCompiler';
import { downloadMonthlyReportPdf } from '../lib/monthlyReportPdf';
import {
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  getMonthlyReportStatusClass,
  getStudentAvatarGradient,
  getStudentInitials,
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  PRIMARY_BTN_CLASS,
  SUBTLE_SURFACE_CLASS,
  TAB_STRIP_CLASS,
} from '../lib/uiTokens';
import { VISUAL_ASSETS } from '../lib/visualAssets';
import { ConfirmDialog } from './ConfirmDialog';
import { MonthlyReportEditor } from './MonthlyReportEditor';

export type ReportsSectionTab = 'reports' | 'analytics';

interface MonthlyReportsViewProps {
  teacherId: string;
  teacherName: string;
  students: Student[];
  lessonPlans: LessonPlan[];
  classReports: ClassReport[];
  aiReports: ApprovedAiReport[];
  homework: Homework[];
  monthlyReports: MonthlyReport[];
  enrollments?: StudentEnrollment[];
  curricula?: StudentCurriculum[];
  loading: boolean;
  initialStudentId?: string | null;
  onClearInitialStudentId?: () => void;
  initialReportId?: string | null;
  onClearInitialReportId?: () => void;
  initialSection?: ReportsSectionTab | null;
  onClearInitialSection?: () => void;
  onOpenStudent?: (studentId: string) => void;
  onNavigate?: (tab: NavTab) => void;
}

export function MonthlyReportsView({
  teacherId,
  teacherName,
  students,
  lessonPlans,
  classReports,
  aiReports,
  homework,
  monthlyReports,
  enrollments = [],
  curricula = [],
  loading,
  initialStudentId,
  onClearInitialStudentId,
  initialReportId,
  onClearInitialReportId,
  initialSection,
  onClearInitialSection,
  onOpenStudent,
  onNavigate,
}: MonthlyReportsViewProps) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  const today = localTodayIso();

  const activeStudents = students.filter((s) => s.status === StudentStatus.ACTIVE);
  const archivedCount = students.length - activeStudents.length;
  const selectableStudents = activeStudents.length > 0 ? activeStudents : students;

  const [sectionTab, setSectionTab] = useState<ReportsSectionTab>('reports');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonth);

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Active editor session (either an unsaved AI draft or a saved MonthlyReport ID)
  const [editorState, setEditorState] = useState<{
    studentId: string;
    savedReportId: string | null;
    draft: MonthlyReportDraft;
    sourceYear: number;
    sourceMonth: number;
  } | null>(null);

  // History filters
  const [search, setSearch] = useState('');
  const [filterStudentId, setFilterStudentId] = useState('all');
  const [filterYear, setFilterYear] = useState('all');
  const [filterMonth, setFilterMonth] = useState('all');
  const [filterStatus, setFilterStatus] = useState<'all' | MonthlyReportStatus>('all');

  const [deleteTarget, setDeleteTarget] = useState<MonthlyReport | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Default student selection once loaded
  useEffect(() => {
    if (!selectedStudentId && selectableStudents.length > 0) {
      setSelectedStudentId(selectableStudents[0].id);
    }
  }, [selectableStudents, selectedStudentId]);

  // Deep-link preselected student from Student Profile
  useEffect(() => {
    if (!initialStudentId) return;
    if (students.some((s) => s.id === initialStudentId)) {
      setSelectedStudentId(initialStudentId);
      setFilterStudentId(initialStudentId);
      setSectionTab('reports');
      setEditorState(null);
      setGenError(null);
    }
    onClearInitialStudentId?.();
  }, [initialStudentId, students, onClearInitialStudentId]);

  // Deep-link to open a specific saved MonthlyReport
  useEffect(() => {
    if (!initialReportId) return;
    const match = monthlyReports.find((r) => r.id === initialReportId);
    if (match) {
      setSectionTab('reports');
      setEditorState({
        studentId: match.studentId,
        savedReportId: match.id,
        draft: match,
        sourceYear: match.reportYear,
        sourceMonth: match.reportMonth,
      });
      setGenError(null);
      onClearInitialReportId?.();
    }
  }, [initialReportId, monthlyReports, onClearInitialReportId]);

  // Deep-link to open Teaching Analytics tab directly from dashboard navigation
  useEffect(() => {
    if (!initialSection) return;
    setSectionTab(initialSection);
    if (initialSection === 'analytics') {
      setEditorState(null);
    }
    onClearInitialSection?.();
  }, [initialSection, onClearInitialSection]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId) ?? null;

  const yearOptions = Array.from(
    new Set([
      currentYear - 1,
      currentYear,
      currentYear + 1,
      ...classReports.map((r) => Number(r.sessionDate.slice(0, 4))).filter((y) => y >= 2020),
      ...monthlyReports.map((r) => r.reportYear).filter((y) => y >= 2020),
    ])
  ).sort((a, b) => b - a);

  const compiledPreview = selectedStudent
    ? compileMonthlyStudentRecords({
        student: selectedStudent,
        year: selectedYear,
        month: selectedMonth,
        classReports,
        approvedAiReports: aiReports,
        lessonPlans,
        homework,
        enrollments,
        curricula,
      })
    : null;

  const studentActiveMonths = selectedStudent
    ? getStudentAvailableMonths(selectedStudent.id, classReports, aiReports, homework)
    : [];

  const currentMonthKey = formatMonthKey(selectedYear, selectedMonth);
  const existingForSelection = selectedStudent
    ? monthlyReports.find(
        (r) => r.studentId === selectedStudent.id && r.monthKey === currentMonthKey
      ) ?? null
    : null;

  const runGenerate = async (studentObj: Student, year: number, month: number, existingSavedId: string | null = null) => {
    setGenError(null);
    setGenerating(true);
    try {
      const compiled = compileMonthlyStudentRecords({
        student: studentObj,
        year,
        month,
        classReports,
        approvedAiReports: aiReports,
        lessonPlans,
        homework,
        enrollments,
        curricula,
      });
      const generatedDraft = await generateAiMonthlyReport(compiled);
      setEditorState({
        studentId: studentObj.id,
        savedReportId: existingSavedId,
        draft: generatedDraft,
        sourceYear: year,
        sourceMonth: month,
      });
    } catch (err) {
      setGenError(
        err instanceof Error
          ? err.message
          : 'Unable to generate the monthly progress report right now.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenSaved = (rep: MonthlyReport) => {
    setGenError(null);
    setActionError(null);
    setEditorState({
      studentId: rep.studentId,
      savedReportId: rep.id,
      draft: rep,
      sourceYear: rep.reportYear,
      sourceMonth: rep.reportMonth,
    });
  };

  const handlePrintSaved = (rep: MonthlyReport) => {
    handleOpenSaved(rep);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteMonthlyReport(deleteTarget.id);
      if (editorState?.savedReportId === deleteTarget.id) {
        setEditorState(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete monthly progress report.'
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  // Active Report Review / Edit / Document View
  if (editorState) {
    const liveSaved = editorState.savedReportId
      ? monthlyReports.find((r) => r.id === editorState.savedReportId) ?? null
      : null;
    const editorStudent = students.find((s) => s.id === editorState.studentId);

    return (
      <MonthlyReportEditor
        teacherId={teacherId}
        teacherName={teacherName}
        studentId={editorState.studentId}
        savedReport={liveSaved}
        initialDraft={editorState.draft}
        regenerating={generating}
        onRegenerate={
          editorStudent
            ? () =>
                runGenerate(
                  editorStudent,
                  editorState.sourceYear,
                  editorState.sourceMonth,
                  liveSaved?.status === MonthlyReportStatus.DRAFT ? liveSaved.id : null
                )
            : undefined
        }
        onSavedReport={(reportId) =>
          setEditorState((prev) =>
            prev ? { ...prev, savedReportId: reportId } : null
          )
        }
        onDeleted={() => setEditorState(null)}
        onBack={() => setEditorState(null)}
        onOpenStudent={onOpenStudent}
      />
    );
  }

  // History filtering
  const normalizedSearch = search.trim().toLowerCase();
  const filteredHistory = monthlyReports.filter((rep) => {
    if (filterStudentId !== 'all' && rep.studentId !== filterStudentId) return false;
    if (filterYear !== 'all' && String(rep.reportYear) !== filterYear) return false;
    if (filterMonth !== 'all' && String(rep.reportMonth) !== filterMonth) return false;
    if (filterStatus !== 'all' && rep.status !== filterStatus) return false;
    if (normalizedSearch) {
      const hay = `${rep.studentName} ${rep.reportingMonthLabel} ${rep.subjectsCovered} ${rep.topicsCovered} ${rep.conclusion}`.toLowerCase();
      if (!hay.includes(normalizedSearch)) return false;
    }
    return true;
  });

  const approvedCount = monthlyReports.filter(
    (r) => r.status === MonthlyReportStatus.APPROVED
  ).length;
  const draftCount = monthlyReports.filter(
    (r) => r.status === MonthlyReportStatus.DRAFT
  ).length;

  const hasFilters =
    Boolean(search.trim()) ||
    filterStudentId !== 'all' ||
    filterYear !== 'all' ||
    filterMonth !== 'all' ||
    filterStatus !== 'all';

  // Scoped Teaching Analytics computations (available deliberately in Analytics & Insights)
  const completedClasses = classReports.filter(
    (r) => r.status === ClassReportStatus.COMPLETED
  );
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
  const upcomingCount = lessonPlans.filter((p) =>
    isScheduledLessonStatus(p.status)
  ).length;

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

  const totalCompleted = completedClasses.length;
  const mathCompletedCount = completedClasses.filter(
    (r) => r.subject === Subject.MATHEMATICS
  ).length;
  const techCompletedCount = completedClasses.filter(
    (r) => r.subject === Subject.TECHNOLOGY
  ).length;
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

  const hwAssignedCount = homework.filter(
    (h) => getEffectiveHomeworkStatus(h, today) === 'assigned'
  ).length;
  const hwSubmittedCount = homework.filter((h) => {
    const st = getEffectiveHomeworkStatus(h, today);
    return st === 'submitted' || st === 'under_review';
  }).length;
  const hwOverdueCount = homework.filter(
    (h) => getEffectiveHomeworkStatus(h, today) === 'overdue'
  ).length;
  const hwCompletedCount = homework.filter(
    (h) => getEffectiveHomeworkStatus(h, today) === 'completed'
  ).length;
  const pendingHwCount = homework.length - hwCompletedCount;
  const hwCompletedPct =
    homework.length > 0 ? Math.round((hwCompletedCount / homework.length) * 100) : 0;
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference - (hwCompletedPct / 100) * ringCircumference;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#4C1D95] text-white flex items-center justify-center shadow-sm shadow-[#6D28D9]/20">
              {sectionTab === 'analytics' ? (
                <BarChart3 className="w-5 h-5" />
              ) : (
                <FileBarChart2 className="w-5 h-5" />
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              {sectionTab === 'analytics'
                ? 'Teaching Analytics & Performance'
                : 'Monthly Academic Progress Reports'}
            </h1>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {sectionTab === 'analytics'
              ? 'Review student understanding trends, session attendance, homework completion, and curriculum progression across your assigned students.'
              : 'Compile individual student progress from completed classes, approved AI reports, and homework records, then review, approve, and export as PDF.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3 shrink-0 max-w-full">
          <div className={`${TAB_STRIP_CLASS} max-w-full`}>
            <button
              type="button"
              onClick={() => setSectionTab('reports')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial ${
                sectionTab === 'reports'
                  ? 'bg-[#6D28D9] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#172033] dark:hover:text-white'
              }`}
            >
              <FileBarChart2 className="w-3.5 h-3.5" />
              Monthly Reports
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('analytics')}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 flex-1 sm:flex-initial ${
                sectionTab === 'analytics'
                  ? 'bg-[#6D28D9] text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#172033] dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Teaching Analytics
            </button>
          </div>

          {sectionTab === 'reports' && (
            <div className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#14192B] border border-slate-200 dark:border-slate-800 text-xs text-center sm:text-left">
              <span className="text-slate-500 dark:text-slate-400">Saved: </span>
              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                {approvedCount} approved
              </span>
              <span className="text-slate-300 dark:text-slate-600 mx-1.5">·</span>
              <span className="font-mono tabular-nums font-semibold text-[#F97316] dark:text-[#FB923C]">
                {draftCount} {draftCount === 1 ? 'draft' : 'drafts'}
              </span>
            </div>
          )}
        </div>
      </div>

      {sectionTab === 'analytics' ? (
        <div className="space-y-6">
          {/* 4-column Scoped KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className={`${ELEVATED_CARD_CLASS} p-5`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  Assigned Students
                </span>
                <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#172033] dark:text-white tabular-nums font-mono">
                {activeStudents.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                {archivedCount > 0 ? `${archivedCount} archived profiles` : 'Active teaching roster'}
              </p>
            </div>

            <div className={`${CARD_CLASS} p-5`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  Courses &amp; Curricula
                </span>
                <div className="w-10 h-10 rounded-xl bg-[#172033] dark:bg-white/10 text-white flex items-center justify-center">
                  <Layers className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#172033] dark:text-white tabular-nums font-mono">
                {activeEnrollments.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
                {avgCurriculumProgress}% avg scheme completion
              </p>
            </div>

            <div className={`${CARD_CLASS} p-5`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  Sessions &amp; Attendance
                </span>
                <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#172033] dark:text-white tabular-nums font-mono">
                {completedClasses.length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
                {sessionAttendanceRate !== null
                  ? `${sessionAttendanceRate}% session completion rate`
                  : `${upcomingCount} scheduled upcoming`}
              </p>
            </div>

            <div className={`${CARD_CLASS} p-5`}>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400">
                  Pending Homework
                </span>
                <div className="w-10 h-10 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center">
                  <CheckSquare className="w-5 h-5" />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#172033] dark:text-white tabular-nums font-mono">
                {pendingHwCount}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
                {hwOverdueCount > 0
                  ? `${hwOverdueCount} overdue · ${hwSubmittedCount} submitted`
                  : `${hwSubmittedCount} awaiting teacher review`}
              </p>
            </div>
          </div>

          {/* Analytics Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className={`lg:col-span-7 ${CARD_CLASS} p-4 sm:p-6`}>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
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
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => onNavigate('class-sessions')}
                        className={PRIMARY_BTN_CLASS}
                      >
                        Start a Class
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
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
            <section className={`lg:col-span-5 ${CARD_CLASS} p-4 sm:p-6 flex flex-col justify-between gap-5`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#FFF7ED] dark:bg-[#F97316]/20 text-[#F97316] dark:text-[#FB923C] flex items-center justify-center shrink-0">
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
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate('homework')}
                    className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap min-h-[36px] inline-flex items-center"
                  >
                    Open Homework
                  </button>
                )}
              </div>

              <div className="flex flex-col min-[380px]:flex-row items-center gap-4 sm:gap-5">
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

                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#6D28D9]" />
                      Assigned
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#172033] dark:text-white">
                      {hwAssignedCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" />
                      Submitted / Review
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#172033] dark:text-white">
                      {hwSubmittedCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                      Overdue
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                      {hwOverdueCount}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                      Completed
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#172033] dark:text-white">
                      {hwCompletedCount}
                    </span>
                  </div>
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
                    {activeStudents.slice(0, 6).map((st) => {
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
                          onClick={() => onOpenStudent?.(st.id)}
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

          {/* Curriculum Progression Overview */}
          <section className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-4 sm:px-5 py-4 border-b border-[#6D28D9]/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#172033] dark:bg-white/10 text-white flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#172033] dark:text-white">
                    Course &amp; Curriculum Progress Breakdown
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Detailed scheme-of-work completion across active student enrollments
                  </p>
                </div>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="text-sm font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline whitespace-nowrap self-start sm:self-center min-h-[36px] inline-flex items-center"
                >
                  Open Catalogue
                </button>
              )}
            </div>

            {activeEnrollments.length === 0 ? (
              <div className="p-5 sm:p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No active course enrollments yet. Assign courses in Courses &amp; Curriculum to track completion analytics here.
              </div>
            ) : (
              <div className="divide-y divide-[#6D28D9]/8 dark:divide-white/8">
                {activeEnrollments.map((enr) => (
                  <button
                    key={enr.id}
                    type="button"
                    onClick={() => onOpenStudent?.(enr.studentId)}
                    className="w-full text-left px-4 sm:px-5 py-4 hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors space-y-2"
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
      ) : (
        <>

      {/* Generator Studio Card */}
      <section className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#F3E8FF]/90 via-purple-50/60 to-orange-50/40 dark:from-[#6D28D9]/20 dark:via-[#4C1D95]/15 dark:to-[#F97316]/10 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              1. Generate Individual Monthly Report
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Reports are generated independently per student. Cancelled lessons and uncompleted class drafts are excluded automatically.
            </p>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-5">
          {students.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Add a student profile first to generate monthly academic progress reports.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                <div className="md:col-span-5">
                  <label
                    htmlFor="monthly-student-select"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5"
                  >
                    Student *
                  </label>
                  <select
                    id="monthly-student-select"
                    value={selectedStudentId}
                    onChange={(e) => {
                      setSelectedStudentId(e.target.value);
                      setGenError(null);
                    }}
                    className={INPUT_CLASS}
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.subjects.join(' & ')})
                        {s.status === StudentStatus.ARCHIVED ? ' — Archived' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <label
                    htmlFor="monthly-month-select"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5"
                  >
                    Reporting Month *
                  </label>
                  <select
                    id="monthly-month-select"
                    value={selectedMonth}
                    onChange={(e) => {
                      setSelectedMonth(Number(e.target.value));
                      setGenError(null);
                    }}
                    className={INPUT_CLASS}
                  >
                    {MONTH_NAMES.map((name, idx) => (
                      <option key={name} value={idx + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label
                    htmlFor="monthly-year-select"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5"
                  >
                    Year *
                  </label>
                  <select
                    id="monthly-year-select"
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(Number(e.target.value));
                      setGenError(null);
                    }}
                    className={INPUT_CLASS}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <button
                    type="button"
                    disabled={generating || !selectedStudent}
                    onClick={() =>
                      selectedStudent && void runGenerate(selectedStudent, selectedYear, selectedMonth)
                    }
                    className={`w-full ${PRIMARY_BTN_CLASS}`}
                  >
                    {generating ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Generate
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Quick-jump chips for months that actually have records for this student */}
              {studentActiveMonths.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Months with records for {selectedStudent?.fullName}:
                  </span>
                  {studentActiveMonths.slice(0, 6).map((m) => {
                    const isSelected = m.year === selectedYear && m.month === selectedMonth;
                    return (
                      <button
                        key={m.monthKey}
                        type="button"
                        onClick={() => {
                          setSelectedYear(m.year);
                          setSelectedMonth(m.month);
                          setGenError(null);
                        }}
                        className={`px-2.5 py-1.5 min-h-[36px] sm:min-h-[30px] text-xs font-medium rounded-lg border transition-colors ${
                          isSelected
                            ? 'bg-[#6D28D9] text-white border-[#6D28D9]'
                            : 'bg-slate-50 dark:bg-[#0B0F1C] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#6D28D9]/50'
                        }`}
                      >
                        {m.label} ({m.completedClassesCount}c · {m.homeworkCount}hw)
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Compiled Source Preview Strip */}
              {compiledPreview && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8F7FC] dark:bg-[#0B0F1C] p-3.5 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Compiled Records Preview · {compiledPreview.student.fullName} ·{' '}
                      {compiledPreview.reportingMonthLabel}
                    </p>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Subjects: {compiledPreview.subjectsCoveredText}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                    <div className={`p-3 rounded-lg ${ELEVATED_CARD_CLASS}`}>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Completed Classes
                      </p>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {compiledPreview.stats.completedClassesCount}
                      </p>
                    </div>
                    <div className={`p-3 rounded-lg ${ELEVATED_CARD_CLASS}`}>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Approved AI Class Reports
                      </p>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {compiledPreview.stats.approvedAiReportsCount}
                      </p>
                    </div>
                    <div className={`p-3 rounded-lg ${ELEVATED_CARD_CLASS}`}>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Instruction Time
                      </p>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {compiledPreview.stats.totalInstructionMinutes} min
                      </p>
                    </div>
                    <div className={`p-3 rounded-lg ${ELEVATED_CARD_CLASS}`}>
                      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Homework Records
                      </p>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                        {compiledPreview.stats.homeworkCompletedCount}/
                        {compiledPreview.stats.homeworkAssignedCount} done
                      </p>
                    </div>
                  </div>

                  {compiledPreview.curriculumComparison.activeCurriculaCount > 0 && (
                    <div className="p-3 rounded-lg bg-white/80 dark:bg-[#111827] border border-slate-200/80 dark:border-slate-800 text-xs space-y-1">
                      <p className="font-semibold text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
                        <span>Individual Curriculum Alignment ({compiledPreview.reportingMonthLabel})</span>
                        <span className="font-mono text-[11px] text-violet-700 dark:text-violet-300">
                          {compiledPreview.curriculumComparison.overallCompletedInMonthCount}/
                          {compiledPreview.curriculumComparison.overallPlannedInMonthCount} scheduled topic(s) completed
                        </span>
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line">
                        {compiledPreview.curriculumComparisonSummary}
                      </p>
                    </div>
                  )}

                  {(compiledPreview.stats.excludedCancelledPlansCount > 0 ||
                    compiledPreview.stats.excludedDraftOrLiveClassesCount > 0) && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Excluded automatically:{' '}
                      {compiledPreview.stats.excludedDraftOrLiveClassesCount} incomplete/in-progress class{' '}
                      {compiledPreview.stats.excludedDraftOrLiveClassesCount === 1 ? 'record' : 'records'} and{' '}
                      {compiledPreview.stats.excludedCancelledPlansCount} cancelled lesson{' '}
                      {compiledPreview.stats.excludedCancelledPlansCount === 1 ? 'plan' : 'plans'}.
                    </p>
                  )}

                  {compiledPreview.stats.completedClassesCount === 0 && (
                    <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        No completed classes were documented for{' '}
                        <strong>{compiledPreview.student.fullName}</strong> in{' '}
                        <strong>{compiledPreview.reportingMonthLabel}</strong>.
                        {compiledPreview.stats.homeworkAssignedCount > 0
                          ? ` ${compiledPreview.stats.homeworkAssignedCount} homework record(s) exist for this month and can still be summarized factually.`
                          : ' You can pick a month with documented classes above or generate a factual no-classes summary.'}
                      </span>
                    </div>
                  )}

                  {existingForSelection && (
                    <div className="p-3.5 rounded-lg bg-[#F3E8FF]/80 dark:bg-[#6D28D9]/20 border border-[#6D28D9]/25 dark:border-[#8B5CF6]/30 text-xs text-[#4C1D95] dark:text-[#DDD6FE] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <span>
                        A{' '}
                        <strong>
                          {existingForSelection.status === MonthlyReportStatus.APPROVED
                            ? 'saved approved'
                            : 'saved draft'}
                        </strong>{' '}
                        report already exists for {compiledPreview.student.fullName} (
                        {compiledPreview.reportingMonthLabel}).
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenSaved(existingForSelection)}
                        className="w-full sm:w-auto min-h-[40px] sm:min-h-[32px] px-3 py-1.5 text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors text-center"
                      >
                        {existingForSelection.status === MonthlyReportStatus.APPROVED
                          ? 'Open Approved Report'
                          : 'Resume Editing Draft'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {generating && (
                <div className="p-4 sm:p-5 rounded-xl bg-violet-50/70 dark:bg-violet-500/10 border border-violet-200 dark:border-violet-500/30 flex items-center gap-3">
                  <Loader2 className="w-5 h-5 text-violet-600 dark:text-violet-400 animate-spin shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Synthesizing {selectedStudent?.fullName}&apos;s monthly academic records...
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Evaluating completed classes, subject performance, and homework evidence across {compiledPreview?.reportingMonthLabel}.
                    </p>
                  </div>
                </div>
              )}

              {genError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{genError}</span>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Report History Section */}
      <section className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-4 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              2. Monthly Report History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Filter by student, month, year, or approval status to edit drafts or view and download approved PDF reports.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {filteredHistory.length} of {monthlyReports.length}{' '}
            {monthlyReports.length === 1 ? 'report' : 'reports'}
          </span>
        </div>

        {/* Filters */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0E1629]">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student, month, topics..."
                aria-label="Search monthly reports"
                className={`${FILTER_INPUT_CLASS} pl-9`}
              />
            </div>

            <div className="lg:col-span-3">
              <select
                value={filterStudentId}
                onChange={(e) => setFilterStudentId(e.target.value)}
                aria-label="Filter by student"
                className={FILTER_INPUT_CLASS}
              >
                <option value="all">All students</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                aria-label="Filter by month"
                className={FILTER_INPUT_CLASS}
              >
                <option value="all">All months</option>
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={String(idx + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-1">
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                aria-label="Filter by year"
                className={FILTER_INPUT_CLASS}
              >
                <option value="all">Year</option>
                {yearOptions.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2 flex items-center gap-2">
              <select
                value={filterStatus}
                onChange={(e) =>
                  setFilterStatus(e.target.value as 'all' | MonthlyReportStatus)
                }
                aria-label="Filter by status"
                className={FILTER_INPUT_CLASS}
              >
                <option value="all">All statuses</option>
                <option value={MonthlyReportStatus.DRAFT}>Drafts</option>
                <option value={MonthlyReportStatus.APPROVED}>Approved</option>
              </select>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilterStudentId('all');
                    setFilterMonth('all');
                    setFilterYear('all');
                    setFilterStatus('all');
                  }}
                  title="Clear filters"
                  aria-label="Clear filters"
                  className={`${ICON_BTN_MOBILE_CLASS} text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0`}
                >
                  <FilterX className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {actionError && (
          <div
            role="alert"
            className="m-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-sm text-red-700 dark:text-red-300"
          >
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="p-4 sm:p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-2">
            <Award className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              {monthlyReports.length === 0
                ? 'No monthly progress reports generated yet'
                : 'No monthly reports match your current filters'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select a student, month, and year above to generate your first monthly academic progress report.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredHistory.map((rep) => {
              const isApproved = rep.status === MonthlyReportStatus.APPROVED;
              const approvedDate = rep.approvedAt?.toDate
                ? rep.approvedAt.toDate().toLocaleDateString()
                : undefined;

              return (
                <div
                  key={rep.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5 sm:gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start gap-3 sm:gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getStudentAvatarGradient(
                        rep.studentName
                      )} text-white text-xs font-bold flex items-center justify-center shrink-0`}
                    >
                      {getStudentInitials(rep.studentName)}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenSaved(rep)}
                          className="text-left text-sm font-semibold text-slate-900 dark:text-white hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] transition-colors"
                        >
                          {rep.studentName} · {rep.reportingMonthLabel}
                        </button>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md border ${getMonthlyReportStatusClass(
                            rep.status
                          )}`}
                        >
                          {isApproved ? 'Approved' : 'Draft'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {rep.subjectsCovered}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          {rep.completedClassesCount}{' '}
                          {rep.completedClassesCount === 1 ? 'class' : 'classes'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          {rep.totalInstructionMinutes} min
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <FileCheck2 className="w-3.5 h-3.5" />
                          {rep.homeworkCompletedCount}/{rep.homeworkAssignedCount} homework
                        </span>
                        {approvedDate && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approved {approvedDate}
                          </span>
                        )}
                      </div>

                      {rep.conclusion?.trim() && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 pt-0.5">
                          {rep.conclusion}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenSaved(rep)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 hover:bg-[#E9D5FF] dark:hover:bg-[#6D28D9]/30 rounded-lg transition-colors whitespace-nowrap"
                    >
                      {isApproved ? (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          View Report
                        </>
                      ) : (
                        <>
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit Draft
                        </>
                      )}
                    </button>

                    {isApproved && (
                      <>
                        <button
                          type="button"
                          onClick={() => downloadMonthlyReportPdf(rep, teacherName)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintSaved(rep)}
                          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(rep)}
                      className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-red-600 dark:hover:text-red-400 ml-auto sm:ml-0`}
                      aria-label={`Delete ${rep.studentName} ${rep.reportingMonthLabel} report`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete monthly progress report?"
        description={`Delete the monthly academic progress report for ${deleteTarget?.studentName ?? ''} (${deleteTarget?.reportingMonthLabel ?? ''})? Original class records and homework remain untouched.`}
        confirmLabel="Delete Report"
        busy={deleting}
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
