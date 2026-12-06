import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ACADEMIC_GRADES,
  CURRICULUM_FRAMEWORKS,
  DEFAULT_DURATION_MONTH_OPTIONS,
  getCourseDurationConfig,
  getGradeDisplayLabel,
  inferNormalizedGrade,
  isCourseAvailableForEnrollment,
  TECH_CATEGORIES_ORDER,
  TECH_SKILL_LEVELS,
} from '../lib/courseCatalogueData';
import { addMonthsIso, isValidIsoDate } from '../lib/curriculumGenerator';
import {
  addCustomCurriculumTopic,
  assignTemplateToExistingEnrollment,
  changeCurriculumDuration,
  createCurriculumTemplate,
  enrollStudentInCourse,
  findMatchingCurriculumTemplate,
  rescheduleCurriculumFutureTopics,
  resolveGradeChangeKeepCurrent,
  updateCurriculumPaceAndNotes,
  updateEnrollmentStatus,
  updateTopicProgress,
} from '../lib/curriculumService';
import { todayIsoDate } from '../lib/firestoreService';
import {
  CARD_CLASS,
  FILTER_INPUT_CLASS,
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
} from '../lib/uiTokens';
import {
  CurriculumFrameworkId,
  EnrollmentStatus,
  UnderstandingLevel,
  type CatalogCourse,
  type CourseDivision,
  type CurriculumPaceStatus,
  type CurriculumTemplate,
  type CurriculumTopic,
  type PlatformSettings,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type StudentTopicProgress,
  type TopicProgressStatus,
} from '../types/teaching';
import { ConfirmDialog } from './ConfirmDialog';

interface StudentCurriculumPanelProps {
  staffUid: string;
  isOwner: boolean;
  student: Student;
  courses: CatalogCourse[];
  templates: CurriculumTemplate[];
  enrollments: StudentEnrollment[];
  curricula: StudentCurriculum[];
  platformSettings?: PlatformSettings;
  onOpenCatalogue?: () => void;
}

const PACE_LABELS: Record<CurriculumPaceStatus, string> = {
  on_track: 'On Track',
  accelerated: 'Accelerated',
  needs_reinforcement: 'Needs Reinforcement',
};

const PACE_BADGE_CLASSES: Record<CurriculumPaceStatus, string> = {
  on_track:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  accelerated:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  needs_reinforcement:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
};

const STATUS_BADGE_CLASSES: Record<EnrollmentStatus, string> = {
  [EnrollmentStatus.ACTIVE]:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  [EnrollmentStatus.PAUSED]:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  [EnrollmentStatus.COMPLETED]:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
  [EnrollmentStatus.ARCHIVED]:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
};

export function StudentCurriculumPanel({
  staffUid,
  student,
  courses,
  templates,
  enrollments,
  curricula,
  platformSettings,
  onOpenCatalogue,
}: StudentCurriculumPanelProps) {
  const defaultFramework =
    student.curriculumFrameworkId ??
    platformSettings?.defaultCurriculumFrameworkId ??
    CurriculumFrameworkId.NG_NERDC;

  const inferredStudentGrade = inferNormalizedGrade(student.grade);

  const studentEnrollments = useMemo(
    () =>
      enrollments
        .filter((e) => e.studentId === student.id)
        .sort((a, b) => a.courseTitle.localeCompare(b.courseTitle)),
    [enrollments, student.id]
  );

  const [statusFilter, setStatusFilter] = useState<'active_paused' | 'completed' | 'archived' | 'all'>(
    'active_paused'
  );
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string>('');
  const [actionBanner, setActionBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // Enroll Form State
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollDivision, setEnrollDivision] = useState<CourseDivision>('technology');
  const [enrollCategory, setEnrollCategory] = useState<string>('all');
  const [enrollLevel, setEnrollLevel] = useState<string>('Beginner');
  const [enrollFramework, setEnrollFramework] = useState<CurriculumFrameworkId>(defaultFramework);
  const [enrollCourseId, setEnrollCourseId] = useState<string>('');
  const [enrollDurationMonths, setEnrollDurationMonths] = useState<number>(3);
  const [enrollStartDateIso, setEnrollStartDateIso] = useState<string>(todayIsoDate());
  const [enrollSessionsPerWeek, setEnrollSessionsPerWeek] = useState<number>(2);
  const [enrollHoursPerWeek, setEnrollHoursPerWeek] = useState<number>(3);
  const [showIneligible, setShowIneligible] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  // Selected Curriculum Editing State
  const [expandedTopicId, setExpandedTopicId] = useState<string | null>(null);
  const [topicDrafts, setTopicDrafts] = useState<
    Record<
      string,
      {
        status: TopicProgressStatus;
        targetDateIso: string;
        taughtDateIso: string;
        lessonNotes: string;
        understandingLevel: UnderstandingLevel | '';
        customActivities: string;
        assessmentScore: string;
        assessmentOutcome: string;
      }
    >
  >({});
  const [savingTopicId, setSavingTopicId] = useState<string | null>(null);

  const [paceStatusDraft, setPaceStatusDraft] = useState<CurriculumPaceStatus>('on_track');
  const [paceNotesDraft, setPaceNotesDraft] = useState<string>('');
  const [savingPace, setSavingPace] = useState(false);

  // Schedule Duration / Pace Adjustment State
  const [editDurationMonths, setEditDurationMonths] = useState<number>(3);
  const [editSessionsPerWeek, setEditSessionsPerWeek] = useState<number>(2);
  const [editHoursPerWeek, setEditHoursPerWeek] = useState<number>(3);
  const [changingDuration, setChangingDuration] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);

  // Add Custom Topic Modal
  const [customTopicOpen, setCustomTopicOpen] = useState(false);
  const [customTopicForm, setCustomTopicForm] = useState({
    moduleTitle: 'Custom Extension Unit',
    termLabel: 'Extension',
    weekNumber: 1,
    targetDateIso: todayIsoDate(),
    isSupplementary: true,
    title: '',
    subtopicsText: '',
    learningObjectives: '',
    practicalActivities: '',
    projects: '',
    classwork: '',
    homework: '',
    assessmentTasks: '',
    expectedOutcomes: '',
  });
  const [addingCustomTopic, setAddingCustomTopic] = useState(false);

  // Quick Create & Assign Template Modal for Missing-Template Enrollments
  const [quickTemplateTarget, setQuickTemplateTarget] = useState<StudentEnrollment | null>(null);
  const [quickTplTitle, setQuickTplTitle] = useState('');
  const [quickTplTerm, setQuickTplTerm] = useState('Term 1 / Phase 1');
  const [quickTplObjectives, setQuickTplObjectives] = useState('');
  const [quickTplOutcomes, setQuickTplOutcomes] = useState('');
  const [quickTplTopics, setQuickTplTopics] = useState<
    Array<{
      weekNumber: number;
      termLabel: string;
      moduleTitle: string;
      title: string;
      learningObjectives: string;
      practicalActivities: string;
      homework: string;
      expectedOutcomes: string;
    }>
  >([]);
  const [savingQuickTemplate, setSavingQuickTemplate] = useState(false);

  // Assign Existing Template Picker Modal
  const [assignExistingOpen, setAssignExistingOpen] = useState(false);
  const [chosenExistingTplId, setChosenExistingTplId] = useState('');
  const [assigningExisting, setAssigningExisting] = useState(false);

  // Confirm Re-sync Dialog
  const [resyncConfirmOpen, setResyncConfirmOpen] = useState(false);
  const [resyncing, setResyncing] = useState(false);

  const filteredEnrollments = useMemo(() => {
    return studentEnrollments.filter((e) => {
      if (statusFilter === 'active_paused') {
        return e.status === EnrollmentStatus.ACTIVE || e.status === EnrollmentStatus.PAUSED;
      }
      if (statusFilter === 'completed') return e.status === EnrollmentStatus.COMPLETED;
      if (statusFilter === 'archived') return e.status === EnrollmentStatus.ARCHIVED;
      return true;
    });
  }, [studentEnrollments, statusFilter]);

  useEffect(() => {
    if (
      filteredEnrollments.length > 0 &&
      !filteredEnrollments.some((e) => e.id === selectedEnrollmentId)
    ) {
      setSelectedEnrollmentId(filteredEnrollments[0].id);
    } else if (filteredEnrollments.length === 0) {
      setSelectedEnrollmentId('');
    }
  }, [filteredEnrollments, selectedEnrollmentId]);

  const selectedEnrollment = useMemo(
    () => studentEnrollments.find((e) => e.id === selectedEnrollmentId) ?? null,
    [studentEnrollments, selectedEnrollmentId]
  );

  const selectedCurriculum = useMemo(() => {
    if (!selectedEnrollment) return null;
    return (
      curricula.find(
        (c) => c.id === selectedEnrollment.curriculumId || c.enrollmentId === selectedEnrollment.id
      ) ?? null
    );
  }, [curricula, selectedEnrollment]);

  useEffect(() => {
    if (selectedCurriculum) {
      setPaceStatusDraft(selectedCurriculum.paceStatus);
      setPaceNotesDraft(selectedCurriculum.paceAdjustmentNotes ?? '');
      setEditDurationMonths(selectedCurriculum.durationMonths ?? 3);
      setEditSessionsPerWeek(selectedCurriculum.sessionsPerWeek ?? 2);
      setEditHoursPerWeek(selectedCurriculum.hoursPerWeek ?? 3);
    }
  }, [selectedCurriculum]);

  useEffect(() => {
    setEnrollFramework(defaultFramework);
  }, [defaultFramework]);

  const handleOpenEnrollForm = () => {
    const nextDiv: CourseDivision =
      student.subjects.includes('Mathematics' as Student['subjects'][number]) &&
      !student.subjects.includes('Technology' as Student['subjects'][number])
        ? 'academic'
        : 'technology';
    setEnrollDivision(nextDiv);
    setEnrollCategory('all');
    setEnrollLevel(nextDiv === 'academic' ? inferredStudentGrade || 'Primary 5' : 'Beginner');
    setEnrollFramework(defaultFramework);
    setEnrollCourseId('');
    setEnrollOpen((prev) => !prev);
  };

  const enrollDivisionCategories = useMemo(() => {
    if (enrollDivision === 'technology') {
      return TECH_CATEGORIES_ORDER as string[];
    }
    const cats = Array.from(
      new Set(courses.filter((c) => c.division === 'academic').map((c) => c.category))
    );
    return cats;
  }, [courses, enrollDivision]);

  const evaluatedEnrollCourses = useMemo(() => {
    return courses
      .filter((c) => c.division === enrollDivision)
      .filter((c) => (enrollCategory === 'all' ? true : c.category === enrollCategory))
      .map((course) => {
        const duplicate = studentEnrollments.find(
          (e) =>
            e.courseId === course.id &&
            (e.status === EnrollmentStatus.ACTIVE || e.status === EnrollmentStatus.PAUSED)
        );
        const eligibility = isCourseAvailableForEnrollment(course, enrollLevel, enrollFramework);
        const match = findMatchingCurriculumTemplate(
          templates,
          course.id,
          enrollLevel,
          enrollFramework
        );
        return {
          course,
          duplicate,
          eligibility,
          hasTemplate: Boolean(match.template),
          matchReason: match.matchReason,
        };
      })
      .filter((item) => showIneligible || (item.eligibility.available && !item.duplicate));
  }, [
    courses,
    enrollDivision,
    enrollCategory,
    enrollLevel,
    enrollFramework,
    studentEnrollments,
    templates,
    showIneligible,
  ]);

  const selectedCourseEval = useMemo(
    () => evaluatedEnrollCourses.find((x) => x.course.id === enrollCourseId) ?? null,
    [evaluatedEnrollCourses, enrollCourseId]
  );

  const handleEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseEval) {
      setActionBanner({ type: 'error', text: 'Select an eligible course first.' });
      return;
    }
    setEnrolling(true);
    setActionBanner(null);
    try {
      const res = await enrollStudentInCourse({
        staffUid,
        student,
        course: selectedCourseEval.course,
        gradeOrLevel: enrollLevel,
        frameworkId: enrollFramework,
        templates,
        existingEnrollments: studentEnrollments,
        durationMonths: enrollDurationMonths,
        startDateIso: enrollStartDateIso,
        sessionsPerWeek: enrollSessionsPerWeek,
        hoursPerWeek: enrollHoursPerWeek,
      });
      setActionBanner({
        type: res.hasMatchingTemplate ? 'success' : 'warning',
        text: res.message,
      });
      setStatusFilter('active_paused');
      setSelectedEnrollmentId(res.enrollmentId);
      setEnrollOpen(false);
      setEnrollCourseId('');
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to enroll student.',
      });
    } finally {
      setEnrolling(false);
    }
  };

  const getTopicDraft = (topic: StudentTopicProgress) => {
    return (
      topicDrafts[topic.topicId] ?? {
        status: topic.status ?? (topic.completed ? 'completed' : 'pending'),
        targetDateIso: topic.targetDateIso ?? '',
        taughtDateIso: topic.taughtDateIso ?? '',
        lessonNotes: topic.lessonNotes ?? '',
        understandingLevel: topic.understandingLevel ?? '',
        customActivities: topic.customActivities ?? '',
        assessmentScore: topic.assessmentScore ?? '',
        assessmentOutcome: topic.assessmentOutcome ?? '',
      }
    );
  };

  const handleToggleTopicCompleted = async (topic: StudentTopicProgress) => {
    if (!selectedCurriculum) return;
    setActionBanner(null);
    setSavingTopicId(topic.topicId);
    try {
      const nextDone = !topic.completed;
      await updateTopicProgress(selectedCurriculum, topic.topicId, {
        completed: nextDone,
        status: nextDone ? 'completed' : 'pending',
        taughtDateIso: nextDone && !topic.taughtDateIso ? todayIsoDate() : topic.taughtDateIso ?? '',
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update topic progress.',
      });
    } finally {
      setSavingTopicId(null);
    }
  };

  const handleSaveTopicDetails = async (topic: StudentTopicProgress) => {
    if (!selectedCurriculum) return;
    const draft = getTopicDraft(topic);
    setSavingTopicId(topic.topicId);
    setActionBanner(null);
    try {
      await updateTopicProgress(selectedCurriculum, topic.topicId, {
        status: draft.status,
        completed: draft.status === 'completed',
        targetDateIso: draft.targetDateIso,
        taughtDateIso:
          draft.status === 'completed' && !draft.taughtDateIso
            ? todayIsoDate()
            : draft.taughtDateIso,
        lessonNotes: draft.lessonNotes,
        understandingLevel: draft.understandingLevel,
        customActivities: draft.customActivities,
        assessmentScore: draft.assessmentScore,
        assessmentOutcome: draft.assessmentOutcome,
      });
      setActionBanner({ type: 'success', text: `Saved progress & observations for "${topic.title}".` });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save topic notes.',
      });
    } finally {
      setSavingTopicId(null);
    }
  };

  const handleSavePace = async () => {
    if (!selectedCurriculum) return;
    setSavingPace(true);
    setActionBanner(null);
    try {
      await updateCurriculumPaceAndNotes(selectedCurriculum, {
        paceStatus: paceStatusDraft,
        paceAdjustmentNotes: paceNotesDraft,
      });
      setActionBanner({ type: 'success', text: 'Curriculum pace and notes updated.' });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save pace update.',
      });
    } finally {
      setSavingPace(false);
    }
  };

  const handleApplyDurationChange = async () => {
    if (!selectedCurriculum) return;
    setChangingDuration(true);
    setActionBanner(null);
    try {
      const res = await changeCurriculumDuration({
        curriculum: selectedCurriculum,
        newDurationMonths: editDurationMonths,
        newSessionsPerWeek: editSessionsPerWeek,
        newHoursPerWeek: editHoursPerWeek,
      });
      setActionBanner({
        type: 'success',
        text: `Updated schedule to ${editDurationMonths} months (${editSessionsPerWeek}x/wk · ${editHoursPerWeek}h/wk). Remaining uncompleted topics recalculated; expected completion: ${res.expectedCompletionDateIso}. Completed history preserved.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to recalculate curriculum duration.',
      });
    } finally {
      setChangingDuration(false);
    }
  };

  const handleRescheduleFutureTopics = async () => {
    if (!selectedCurriculum) return;
    setRescheduling(true);
    setActionBanner(null);
    try {
      await rescheduleCurriculumFutureTopics({
        curriculum: selectedCurriculum,
        shiftDays: 7,
      });
      setActionBanner({
        type: 'success',
        text: 'Shifted upcoming uncompleted topics by +7 days while keeping completed and in-progress lessons untouched.',
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to shift future topics.',
      });
    } finally {
      setRescheduling(false);
    }
  };

  const handleAddCustomTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCurriculum) return;
    setAddingCustomTopic(true);
    setActionBanner(null);
    try {
      const subtopics = customTopicForm.subtopicsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const newTopic: Omit<CurriculumTopic, 'topicId'> & {
        targetDateIso?: string;
        isSupplementary?: boolean;
      } = {
        moduleTitle: customTopicForm.moduleTitle.trim() || 'Custom Extension Unit',
        termLabel: customTopicForm.termLabel.trim() || 'Extension',
        weekNumber: Math.max(1, Number(customTopicForm.weekNumber) || 1),
        title: customTopicForm.title.trim(),
        subtopics: subtopics.length > 0 ? subtopics : ['Guided practice'],
        learningObjectives: customTopicForm.learningObjectives.trim(),
        practicalActivities: customTopicForm.practicalActivities.trim(),
        projects: customTopicForm.projects.trim(),
        classwork: customTopicForm.classwork.trim(),
        homework: customTopicForm.homework.trim(),
        assessmentTasks: customTopicForm.assessmentTasks.trim(),
        expectedOutcomes: customTopicForm.expectedOutcomes.trim(),
        targetDateIso: customTopicForm.targetDateIso,
        isSupplementary: customTopicForm.isSupplementary,
      };
      await addCustomCurriculumTopic(selectedCurriculum, newTopic);
      setCustomTopicOpen(false);
      setCustomTopicForm({
        moduleTitle: 'Custom Extension Unit',
        termLabel: 'Extension',
        weekNumber: (selectedCurriculum.topics.length || 0) + 1,
        targetDateIso: todayIsoDate(),
        isSupplementary: true,
        title: '',
        subtopicsText: '',
        learningObjectives: '',
        practicalActivities: '',
        projects: '',
        classwork: '',
        homework: '',
        assessmentTasks: '',
        expectedOutcomes: '',
      });
      setActionBanner({ type: 'success', text: 'Added supplementary topic to student scheme of work.' });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to add custom topic.',
      });
    } finally {
      setAddingCustomTopic(false);
    }
  };

  const handleOpenQuickTemplateBuilder = (enrollment: StudentEnrollment) => {
    setQuickTemplateTarget(enrollment);
    setQuickTplTitle(`${enrollment.courseTitle} — ${enrollment.gradeOrLevel}`);
    setQuickTplTerm(enrollment.division === 'technology' ? 'Phase 1 (10 Weeks)' : 'Term 1–3');
    setQuickTplObjectives(
      `Deliver structured mastery in ${enrollment.courseTitle} tailored for ${enrollment.gradeOrLevel}.`
    );
    setQuickTplOutcomes(
      `Learner completes applied exercises, formative checkpoints, and capstone tasks for ${enrollment.courseTitle}.`
    );
    setQuickTplTopics([
      {
        weekNumber: 1,
        termLabel: enrollment.division === 'technology' ? 'Phase 1' : 'Term 1',
        moduleTitle: 'Foundations & Core Principles',
        title: `Introduction to ${enrollment.courseTitle}`,
        learningObjectives: `Establish core vocabulary and baseline readiness for ${enrollment.gradeOrLevel}.`,
        practicalActivities: 'Guided lab demonstration and diagnostic warm-up.',
        homework: 'Concept reflection and foundational exercises.',
        expectedOutcomes: 'Student explains key principles accurately.',
      },
      {
        weekNumber: 2,
        termLabel: enrollment.division === 'technology' ? 'Phase 1' : 'Term 1',
        moduleTitle: 'Applied Practice',
        title: `Core Techniques in ${enrollment.courseTitle}`,
        learningObjectives: 'Apply structured problem-solving steps independently.',
        practicalActivities: 'Hands-on mini-project and guided review.',
        homework: 'Structured practice sheet.',
        expectedOutcomes: 'Student solves multi-step tasks with minimal scaffolding.',
      },
    ]);
  };

  const handleSaveAndAssignQuickTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTemplateTarget) return;
    setSavingQuickTemplate(true);
    setActionBanner(null);
    try {
      const topics: CurriculumTopic[] = quickTplTopics.map((t, idx) => ({
        topicId: `custom_tpl_top_${idx + 1}`,
        moduleTitle: t.moduleTitle.trim() || 'Core Module',
        termLabel: t.termLabel.trim() || 'Term 1',
        weekNumber: Math.max(1, Number(t.weekNumber) || idx + 1),
        title: t.title.trim() || `Week ${idx + 1} Lesson`,
        subtopics: ['Core concept walkthrough', 'Guided application'],
        learningObjectives: t.learningObjectives.trim(),
        practicalActivities: t.practicalActivities.trim(),
        projects: '',
        classwork: 'In-class guided exercises',
        homework: t.homework.trim(),
        assessmentTasks: 'Formative check',
        expectedOutcomes: t.expectedOutcomes.trim(),
      }));

      const tplId = await createCurriculumTemplate(staffUid, {
        courseId: quickTemplateTarget.courseId,
        courseTitle: quickTemplateTarget.courseTitle,
        division: quickTemplateTarget.division,
        category: quickTemplateTarget.category,
        gradeOrLevel: quickTemplateTarget.gradeOrLevel,
        frameworkId:
          quickTemplateTarget.division === 'technology'
            ? 'universal'
            : quickTemplateTarget.frameworkId,
        termOrDuration: quickTplTerm.trim() || 'Term 1',
        learningObjectives: quickTplObjectives.trim(),
        expectedOutcomes: quickTplOutcomes.trim(),
        modules: [],
        topics,
      });

      const createdTpl: CurriculumTemplate = {
        id: tplId,
        courseId: quickTemplateTarget.courseId,
        courseTitle: quickTemplateTarget.courseTitle,
        division: quickTemplateTarget.division,
        category: quickTemplateTarget.category,
        gradeOrLevel: quickTemplateTarget.gradeOrLevel,
        frameworkId:
          quickTemplateTarget.division === 'technology'
            ? 'universal'
            : quickTemplateTarget.frameworkId,
        termOrDuration: quickTplTerm.trim() || 'Term 1',
        learningObjectives: quickTplObjectives.trim(),
        expectedOutcomes: quickTplOutcomes.trim(),
        modules: [],
        topics,
        status: 'active',
        version: 1,
        visibility: 'catalog',
        createdByUid: staffUid,
      };

      await assignTemplateToExistingEnrollment({
        enrollment: quickTemplateTarget,
        template: createdTpl,
        existingCurriculum: selectedCurriculum ?? undefined,
        preserveCompletedTopics: true,
      });

      setQuickTemplateTarget(null);
      setActionBanner({
        type: 'success',
        text: `Created template "${quickTplTitle}" and assigned scheme of work to ${student.fullName}.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create and assign template.',
      });
    } finally {
      setSavingQuickTemplate(false);
    }
  };

  const handleAssignMatchingNow = async (enrollment: StudentEnrollment) => {
    setActionBanner(null);
    const match = findMatchingCurriculumTemplate(
      templates,
      enrollment.courseId,
      enrollment.gradeOrLevel,
      enrollment.frameworkId
    );
    if (!match.template) {
      setActionBanner({
        type: 'warning',
        text: `Still no active template for ${enrollment.courseTitle} (${enrollment.gradeOrLevel}). Build one or pick an existing template below.`,
      });
      return;
    }
    try {
      await assignTemplateToExistingEnrollment({
        enrollment,
        template: match.template,
        existingCurriculum: selectedCurriculum ?? undefined,
        preserveCompletedTopics: true,
      });
      setActionBanner({
        type: 'success',
        text: `Matched and assigned template (${match.template.gradeOrLevel}) to ${student.fullName}.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to assign template.',
      });
    }
  };

  const handleAssignChosenExistingTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnrollment || !chosenExistingTplId) return;
    const tpl = templates.find((t) => t.id === chosenExistingTplId);
    if (!tpl) return;
    setAssigningExisting(true);
    setActionBanner(null);
    try {
      await assignTemplateToExistingEnrollment({
        enrollment: selectedEnrollment,
        template: tpl,
        existingCurriculum: selectedCurriculum ?? undefined,
        preserveCompletedTopics: true,
      });
      setAssignExistingOpen(false);
      setActionBanner({
        type: 'success',
        text: `Assigned "${tpl.courseTitle} (${tpl.gradeOrLevel})" to ${student.fullName}.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to assign selected template.',
      });
    } finally {
      setAssigningExisting(false);
    }
  };

  const handleApplyNewGradeScheme = async (enrollment: StudentEnrollment) => {
    setActionBanner(null);
    const targetGrade =
      enrollment.division === 'academic'
        ? inferredStudentGrade || enrollment.gradeOrLevel
        : enrollment.gradeOrLevel;
    const targetFw = student.curriculumFrameworkId ?? enrollment.frameworkId;
    const match = findMatchingCurriculumTemplate(
      templates,
      enrollment.courseId,
      targetGrade,
      targetFw
    );

    if (!match.template) {
      setActionBanner({
        type: 'warning',
        text: `No matching template exists for ${enrollment.courseTitle} at ${targetGrade} (${
          CURRICULUM_FRAMEWORKS[targetFw]?.shortLabel ?? targetFw
        }). Build or assign one manually so progress is not lost.`,
      });
      return;
    }

    try {
      await assignTemplateToExistingEnrollment({
        enrollment,
        template: match.template,
        existingCurriculum: selectedCurriculum ?? undefined,
        preserveCompletedTopics: true,
        newGradeOrLevel: targetGrade,
        newFrameworkId: targetFw,
      });
      setActionBanner({
        type: 'success',
        text: `Updated ${enrollment.courseTitle} to ${targetGrade} while preserving matching completed topics.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to apply updated grade scheme.',
      });
    }
  };

  const handleKeepCurrentScheme = async (enrollment: StudentEnrollment) => {
    setActionBanner(null);
    try {
      await resolveGradeChangeKeepCurrent(enrollment);
      setActionBanner({
        type: 'success',
        text: `Kept existing ${enrollment.gradeOrLevel} scheme for ${enrollment.courseTitle}.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to dismiss grade-change review.',
      });
    }
  };

  const handleResyncTemplate = async () => {
    if (!selectedEnrollment || !selectedCurriculum) return;
    const tpl =
      templates.find((t) => t.id === selectedCurriculum.templateId) ??
      findMatchingCurriculumTemplate(
        templates,
        selectedEnrollment.courseId,
        selectedEnrollment.gradeOrLevel,
        selectedEnrollment.frameworkId
      ).template;
    if (!tpl) {
      setResyncConfirmOpen(false);
      setActionBanner({
        type: 'warning',
        text: 'Original curriculum template could not be found.',
      });
      return;
    }
    setResyncing(true);
    try {
      await assignTemplateToExistingEnrollment({
        enrollment: selectedEnrollment,
        template: tpl,
        existingCurriculum: selectedCurriculum,
        preserveCompletedTopics: true,
      });
      setResyncConfirmOpen(false);
      setActionBanner({
        type: 'success',
        text: `Re-synced "${tpl.courseTitle}" v${tpl.version} and preserved matching completed topics.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to re-sync template.',
      });
    } finally {
      setResyncing(false);
    }
  };

  const handleChangeEnrollmentStatus = async (
    enrollment: StudentEnrollment,
    nextStatus: EnrollmentStatus
  ) => {
    setActionBanner(null);
    try {
      await updateEnrollmentStatus(enrollment, nextStatus);
      setActionBanner({
        type: 'success',
        text: `${enrollment.courseTitle} marked as ${nextStatus}. History is preserved.`,
      });
    } catch (err) {
      setActionBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to change enrollment status.',
      });
    }
  };

  const candidateExistingTemplates = useMemo(() => {
    if (!selectedEnrollment) return [];
    const sameCourse = templates.filter(
      (t) => t.status === 'active' && t.courseId === selectedEnrollment.courseId
    );
    const sameDivision = templates.filter(
      (t) =>
        t.status === 'active' &&
        t.courseId !== selectedEnrollment.courseId &&
        t.division === selectedEnrollment.division
    );
    return [...sameCourse, ...sameDivision];
  }, [templates, selectedEnrollment]);

  return (
    <div className="space-y-6">
      {/* Header & Quick Enroll Bar */}
      <div className={`${CARD_CLASS} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4`}>
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0" />
            Courses, Schemes of Work &amp; Curriculum Progress
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Each enrolled course maintains its own independent scheme of work and topic completion history.
          </p>
        </div>
        <div className="flex flex-col min-[380px]:flex-row flex-wrap items-stretch min-[380px]:items-center gap-2 shrink-0">
          {onOpenCatalogue && (
            <button
              type="button"
              onClick={onOpenCatalogue}
              className="inline-flex items-center justify-center px-3.5 py-2 min-h-[44px] sm:min-h-[38px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              Browse Catalogue
            </button>
          )}
          <button
            type="button"
            onClick={handleOpenEnrollForm}
            className={`${PRIMARY_BTN_CLASS} w-full min-[380px]:w-auto`}
          >
            <Plus className="w-3.5 h-3.5" />
            {enrollOpen ? 'Close Enrollment Form' : 'Enroll in Course'}
          </button>
        </div>
      </div>

      {actionBanner && (
        <div
          role={actionBanner.type === 'error' ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
            actionBanner.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
              : actionBanner.type === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {actionBanner.type === 'warning' || actionBanner.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{actionBanner.text}</span>
        </div>
      )}

      {/* Course Enrollment & Automatic Curriculum Assignment Form */}
      {enrollOpen && (
        <form
          onSubmit={handleEnrollSubmit}
          className={`${CARD_CLASS} p-4 sm:p-5 space-y-4 border-[#6D28D9]/25 dark:border-[#8B5CF6]/30`}
        >
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Enroll {student.fullName} in a Course
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Grade and curriculum eligibility are checked automatically before assigning a scheme of work.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEnrollOpen(false)}
              className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0`}
              aria-label="Close enrollment form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Division
              </label>
              <select
                value={enrollDivision}
                onChange={(e) => {
                  const next = e.target.value as CourseDivision;
                  setEnrollDivision(next);
                  setEnrollCategory('all');
                  setEnrollCourseId('');
                  setEnrollLevel(
                    next === 'academic' ? inferredStudentGrade || 'Primary 5' : 'Beginner'
                  );
                }}
                className={INPUT_CLASS}
              >
                <option value="technology">Technology &amp; Digital Skills</option>
                <option value="academic">Academic Subjects</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={enrollCategory}
                onChange={(e) => {
                  setEnrollCategory(e.target.value);
                  setEnrollCourseId('');
                }}
                className={INPUT_CLASS}
              >
                <option value="all">All Categories</option>
                {enrollDivisionCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {enrollDivision === 'technology' ? 'Skill Track / Grade' : 'Grade Level'}
              </label>
              <select
                value={enrollLevel}
                onChange={(e) => {
                  setEnrollLevel(e.target.value);
                  setEnrollCourseId('');
                }}
                className={INPUT_CLASS}
              >
                {enrollDivision === 'technology' && (
                  <optgroup label="Technology Skill Tracks">
                    {TECH_SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Academic Grades">
                  {ACADEMIC_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {getGradeDisplayLabel(g, enrollFramework)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Curriculum Framework
              </label>
              <select
                value={enrollFramework}
                onChange={(e) => {
                  setEnrollFramework(e.target.value as CurriculumFrameworkId);
                  setEnrollCourseId('');
                }}
                className={INPUT_CLASS}
              >
                {Object.values(CURRICULUM_FRAMEWORKS).map((fw) => (
                  <option key={fw.id} value={fw.id}>
                    {fw.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Select Course ({evaluatedEnrollCourses.length} shown)
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showIneligible}
                  onChange={(e) => setShowIneligible(e.target.checked)}
                  className="rounded border-slate-300 text-[#6D28D9] accent-[#6D28D9]"
                />
                <span>Show restricted / already-enrolled courses</span>
              </label>
            </div>

            <select
              value={enrollCourseId}
              onChange={(e) => {
                const nextId = e.target.value;
                setEnrollCourseId(nextId);
                const c = courses.find((x) => x.id === nextId);
                if (c) {
                  const cfg = getCourseDurationConfig(c);
                  setEnrollDurationMonths(cfg.defaultDurationMonths);
                  setEnrollSessionsPerWeek(cfg.recommendedSessionsPerWeek);
                  setEnrollHoursPerWeek(cfg.expectedHoursPerWeek);
                }
              }}
              required
              className={INPUT_CLASS}
            >
              <option value="">-- Choose a course --</option>
              {evaluatedEnrollCourses.map((item) => {
                const blocked = !item.eligibility.available || Boolean(item.duplicate);
                const statusTag = item.duplicate
                  ? '[Already Enrolled]'
                  : !item.eligibility.available
                  ? '[Not Eligible]'
                  : item.hasTemplate
                  ? '[Auto Scheme Ready]'
                  : '[Needs Template]';
                return (
                  <option key={item.course.id} value={item.course.id} disabled={blocked}>
                    {item.course.title} ({item.course.code}) — {statusTag}
                  </option>
                );
              })}
            </select>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Learning Duration
                </label>
                <select
                  value={enrollDurationMonths}
                  onChange={(e) => setEnrollDurationMonths(Number(e.target.value) || 3)}
                  className={INPUT_CLASS}
                >
                  {(selectedCourseEval
                    ? getCourseDurationConfig(selectedCourseEval.course).availableDurationMonths
                    : DEFAULT_DURATION_MONTH_OPTIONS
                  ).map((m) => (
                    <option key={m} value={m}>
                      {m} Months
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  required
                  value={enrollStartDateIso}
                  onChange={(e) => setEnrollStartDateIso(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Sessions / Week
                </label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={enrollSessionsPerWeek}
                  onChange={(e) =>
                    setEnrollSessionsPerWeek(Math.max(1, Number(e.target.value) || 2))
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Hours / Week
                </label>
                <input
                  type="number"
                  min={1}
                  max={40}
                  step="0.5"
                  value={enrollHoursPerWeek}
                  onChange={(e) =>
                    setEnrollHoursPerWeek(Math.max(1, Number(e.target.value) || 3))
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {selectedCourseEval && (
              <div
                className={`p-3 rounded-xl border text-xs ${
                  selectedCourseEval.hasTemplate
                    ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300'
                }`}
              >
                <p className="font-semibold">
                  {selectedCourseEval.hasTemplate
                    ? 'Automatic Dated Scheme Ready'
                    : 'No Matching Curriculum Template Found'}
                </p>
                <p className="mt-0.5">{selectedCourseEval.matchReason}</p>
                {isValidIsoDate(enrollStartDateIso) && (
                  <p className="mt-1 font-mono">
                    Window: {enrollStartDateIso} -&gt;{' '}
                    {addMonthsIso(enrollStartDateIso, enrollDurationMonths)} ({enrollDurationMonths}{' '}
                    months · {enrollSessionsPerWeek}x/wk · {enrollHoursPerWeek}h/wk)
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => setEnrollOpen(false)}
              className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto`}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={enrolling || !selectedCourseEval}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto`}
            >
              {enrolling ? 'Enrolling...' : 'Confirm Enrollment & Assign Curriculum'}
            </button>
          </div>
        </form>
      )}

      {/* Enrolled Courses Switcher & Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left List: Independent Enrolled Courses */}
        <div className={`lg:col-span-4 ${CARD_CLASS} overflow-hidden self-start`}>
          <div className="p-4 border-b border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Enrolled Courses ({studentEnrollments.length})
              </h3>
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'active_paused', label: 'Active' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'archived', label: 'Archived' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors ${
                    statusFilter === f.id
                      ? 'bg-[#6D28D9] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredEnrollments.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No courses in this status filter yet for {student.fullName}.
              </p>
              <button
                type="button"
                onClick={handleOpenEnrollForm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Enroll in First Course
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredEnrollments.map((enr) => {
                const selected = enr.id === selectedEnrollmentId;
                return (
                  <button
                    key={enr.id}
                    type="button"
                    onClick={() => {
                      setSelectedEnrollmentId(enr.id);
                      setExpandedTopicId(null);
                    }}
                    className={`w-full text-left p-4 transition-colors space-y-2 ${
                      selected
                        ? 'bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/20 ring-1 ring-inset ring-[#6D28D9]/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                        {enr.courseTitle}
                      </p>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold capitalize rounded-md border shrink-0 ${
                          STATUS_BADGE_CLASSES[enr.status]
                        }`}
                      >
                        {enr.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {enr.category} · {getGradeDisplayLabel(enr.gradeOrLevel, enr.frameworkId)}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#6D28D9] to-[#F97316]"
                          style={{ width: `${enr.progressPercent}%` }}
                        />
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                        {enr.progressPercent}%
                      </span>
                    </div>
                    {(enr.needsTemplateAttention || enr.reviewPendingGradeChange) && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {enr.needsTemplateAttention && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                            Needs Template
                          </span>
                        )}
                        {enr.reviewPendingGradeChange && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-[#F3E8FF] dark:bg-[#6D28D9]/25 text-[#4C1D95] dark:text-[#DDD6FE]">
                            Review Grade Change
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Detail: Selected Enrollment Scheme & Progress Workspace */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedEnrollment ? (
            <div className={`${CARD_CLASS} p-8 text-center text-sm text-slate-500 dark:text-slate-400`}>
              Select or enroll a course on the left to manage its structured scheme of work and lesson progress.
            </div>
          ) : (
            <>
              {/* Enrollment Summary & Status Controls */}
              <div className={`${CARD_CLASS} p-4 sm:p-5 space-y-4`}>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        {selectedEnrollment.courseTitle}
                      </h3>
                      <span
                        className={`px-2 py-0.5 text-xs font-semibold capitalize rounded-md border ${
                          STATUS_BADGE_CLASSES[selectedEnrollment.status]
                        }`}
                      >
                        {selectedEnrollment.status}
                      </span>
                      {selectedCurriculum && (
                        <span
                          className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${
                            PACE_BADGE_CLASSES[selectedCurriculum.paceStatus]
                          }`}
                        >
                          {PACE_LABELS[selectedCurriculum.paceStatus]}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {selectedEnrollment.category} ·{' '}
                      {getGradeDisplayLabel(
                        selectedEnrollment.gradeOrLevel,
                        selectedEnrollment.frameworkId
                      )}{' '}
                      · {CURRICULUM_FRAMEWORKS[selectedEnrollment.frameworkId]?.shortLabel} · Enrolled{' '}
                      <span className="font-mono">{selectedEnrollment.enrolledDateIso}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedEnrollment.status !== EnrollmentStatus.COMPLETED && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleChangeEnrollmentStatus(
                            selectedEnrollment,
                            EnrollmentStatus.COMPLETED
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF] dark:bg-[#6D28D9]/20 hover:bg-[#E9D5FF] rounded-lg"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Complete
                      </button>
                    )}
                    {selectedEnrollment.status === EnrollmentStatus.ACTIVE && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleChangeEnrollmentStatus(
                            selectedEnrollment,
                            EnrollmentStatus.PAUSED
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 rounded-lg"
                      >
                        <PauseCircle className="w-3.5 h-3.5" />
                        Pause
                      </button>
                    )}
                    {(selectedEnrollment.status === EnrollmentStatus.PAUSED ||
                      selectedEnrollment.status === EnrollmentStatus.ARCHIVED) && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleChangeEnrollmentStatus(
                            selectedEnrollment,
                            EnrollmentStatus.ACTIVE
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 rounded-lg"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        Reactivate
                      </button>
                    )}
                    {selectedEnrollment.status !== EnrollmentStatus.ARCHIVED && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleChangeEnrollmentStatus(
                            selectedEnrollment,
                            EnrollmentStatus.ARCHIVED
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Archive
                      </button>
                    )}
                  </div>
                </div>

                {/* Grade Change Review Banner */}
                {selectedEnrollment.reviewPendingGradeChange && (
                  <div className="p-3.5 sm:p-4 rounded-xl bg-[#F3E8FF]/80 dark:bg-[#6D28D9]/15 border border-[#6D28D9]/25 dark:border-[#8B5CF6]/30 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0 mt-0.5" />
                      <div className="text-xs text-[#4C1D95] dark:text-[#DDD6FE] space-y-1">
                        <p className="font-semibold">
                          Student Grade / Curriculum Profile Changed
                        </p>
                        <p>
                          {student.fullName}&apos;s profile is now{' '}
                          <span className="font-semibold">{student.grade || 'updated'}</span>. Choose
                          whether to keep this course&apos;s customized{' '}
                          <span className="font-semibold">{selectedEnrollment.gradeOrLevel}</span>{' '}
                          scheme or switch to the updated grade scheme (completed topics with matching titles will be preserved).
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleApplyNewGradeScheme(selectedEnrollment)}
                        className="w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg"
                      >
                        Apply New Grade Scheme (Preserve Matching Progress)
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleKeepCurrentScheme(selectedEnrollment)}
                        className="w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-white dark:bg-slate-800 border border-[#6D28D9]/25 dark:border-[#8B5CF6]/30 rounded-lg"
                      >
                        Keep Current Scheme
                      </button>
                    </div>
                  </div>
                )}

                {/* Missing Template Alert Banner */}
                {(selectedEnrollment.needsTemplateAttention || !selectedCurriculum) && (
                  <div className="p-3.5 sm:p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                        <p className="font-semibold">
                          Curriculum Template Required — No Silent Fallback Applied
                        </p>
                        <p>
                          {selectedEnrollment.templateMatchNote ||
                            'No matching curriculum template was found for this course and grade/level.'}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleAssignMatchingNow(selectedEnrollment)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-amber-900 dark:text-amber-100 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-lg"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Re-check Matching Templates
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenQuickTemplateBuilder(selectedEnrollment)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Build &amp; Assign Template Now
                      </button>
                      {candidateExistingTemplates.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setChosenExistingTplId(candidateExistingTemplates[0].id);
                            setAssignExistingOpen(true);
                          }}
                          className="w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                        >
                          Assign Existing Template
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Active Student Curriculum & Topics List */}
              {selectedCurriculum && (
                <div className={`${CARD_CLASS} overflow-hidden`}>
                  {/* Progress & Pace Adjustment Bar */}
                  <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          Scheme Overview · {selectedCurriculum.termOrDuration} (Template v
                          {selectedCurriculum.templateVersion})
                        </p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5 font-mono tabular-nums">
                          {selectedCurriculum.completedTopicsCount} /{' '}
                          {selectedCurriculum.totalTopicsCount} Topics Completed (Actual{' '}
                          {selectedCurriculum.progressPercent}%
                          {selectedCurriculum.plannedProgressPercent !== undefined
                            ? ` · Planned ${selectedCurriculum.plannedProgressPercent}%`
                            : ''}
                          )
                        </p>
                        {selectedCurriculum.startDateIso &&
                          selectedCurriculum.expectedCompletionDateIso && (
                            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                              {selectedCurriculum.startDateIso} -&gt;{' '}
                              {selectedCurriculum.expectedCompletionDateIso} ·{' '}
                              {selectedCurriculum.sessionsPerWeek ?? 2} sessions/wk ·{' '}
                              {selectedCurriculum.hoursPerWeek ?? 3} hrs/wk
                            </p>
                          )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={rescheduling}
                          onClick={() => void handleRescheduleFutureTopics()}
                          className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 rounded-lg disabled:opacity-60"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {rescheduling ? 'Shifting...' : 'Shift Future +1 Wk'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setResyncConfirmOpen(true)}
                          className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 rounded-lg"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Re-sync Template
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCustomTopicForm((prev) => ({
                              ...prev,
                              weekNumber: selectedCurriculum.topics.length + 1,
                              targetDateIso: todayIsoDate(),
                            }));
                            setCustomTopicOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Add Custom Topic
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        <span>Actual Mastery: {selectedCurriculum.progressPercent}%</span>
                        <span>
                          Planned Pace: {selectedCurriculum.plannedProgressPercent ?? 0}%
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                        {selectedCurriculum.plannedProgressPercent !== undefined && (
                          <div
                            className="absolute inset-y-0 left-0 bg-slate-300/70 dark:bg-slate-600/60"
                            style={{ width: `${selectedCurriculum.plannedProgressPercent}%` }}
                            title={`Planned pace: ${selectedCurriculum.plannedProgressPercent}%`}
                          />
                        )}
                        <div
                          className="relative h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#F97316] transition-all"
                          style={{ width: `${selectedCurriculum.progressPercent}%` }}
                        />
                      </div>
                    </div>

                    {(selectedCurriculum.learningObjectives ||
                      selectedCurriculum.expectedOutcomes) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        {selectedCurriculum.learningObjectives && (
                          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800">
                            <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">
                              Course Objectives
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                              {selectedCurriculum.learningObjectives}
                            </p>
                          </div>
                        )}
                        {selectedCurriculum.expectedOutcomes && (
                          <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800">
                            <p className="font-semibold text-slate-700 dark:text-slate-200 mb-1">
                              Expected Outcomes
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                              {selectedCurriculum.expectedOutcomes}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Duration & Weekly Pace Recalculation Controls (preserves completed topics) */}
                    <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Duration (Months)
                        </label>
                        <select
                          value={editDurationMonths}
                          onChange={(e) => setEditDurationMonths(Number(e.target.value) || 3)}
                          className={FILTER_INPUT_CLASS}
                        >
                          {DEFAULT_DURATION_MONTH_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m} Months
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Sessions / Wk
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={14}
                          value={editSessionsPerWeek}
                          onChange={(e) =>
                            setEditSessionsPerWeek(Math.max(1, Number(e.target.value) || 2))
                          }
                          className={FILTER_INPUT_CLASS}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Hours / Wk
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={40}
                          step="0.5"
                          value={editHoursPerWeek}
                          onChange={(e) =>
                            setEditHoursPerWeek(Math.max(1, Number(e.target.value) || 3))
                          }
                          className={FILTER_INPUT_CLASS}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          disabled={changingDuration}
                          onClick={() => void handleApplyDurationChange()}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[38px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${changingDuration ? 'animate-spin' : ''}`} />
                          {changingDuration ? 'Updating...' : 'Recalculate Plan'}
                        </button>
                      </div>
                    </div>

                    {/* Teacher Pace Adjustment Controls */}
                    <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Teaching Pace Status
                        </label>
                        <select
                          value={paceStatusDraft}
                          onChange={(e) =>
                            setPaceStatusDraft(e.target.value as CurriculumPaceStatus)
                          }
                          className={FILTER_INPUT_CLASS}
                        >
                          <option value="on_track">On Track</option>
                          <option value="accelerated">Accelerated</option>
                          <option value="needs_reinforcement">Needs Reinforcement</option>
                        </select>
                      </div>
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                          Pace &amp; Personalization Notes
                        </label>
                        <input
                          type="text"
                          value={paceNotesDraft}
                          onChange={(e) => setPaceNotesDraft(e.target.value)}
                          placeholder="e.g., Extra week allocated for algebraic fractions..."
                          className={FILTER_INPUT_CLASS}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          disabled={savingPace}
                          onClick={() => void handleSavePace()}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[38px] text-xs font-semibold text-white bg-[#172033] dark:bg-[#6D28D9] hover:bg-[#0D1322] dark:hover:bg-[#5B21B6] rounded-lg disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingPace ? '...' : 'Save Pace'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Weekly Topics Checklist & Detail Workspace */}
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {selectedCurriculum.topics.map((topic) => {
                      const isExpanded = expandedTopicId === topic.topicId;
                      const draft = getTopicDraft(topic);
                      const busy = savingTopicId === topic.topicId;

                      return (
                        <div key={topic.topicId} className="p-4 sm:px-5 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={topic.completed}
                                disabled={busy}
                                onChange={() => void handleToggleTopicCompleted(topic)}
                                aria-label={`Mark ${topic.title} completed`}
                                className="mt-1 w-4 h-4 rounded border-slate-300 text-[#6D28D9] accent-[#6D28D9] cursor-pointer shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 text-[11px] font-mono font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                    Week {topic.weekNumber} · {topic.termLabel}
                                  </span>
                                  <span className="text-[11px] font-medium text-[#6D28D9] dark:text-[#C4B5FD]">
                                    {topic.moduleTitle}
                                  </span>
                                  {topic.topicKind && (
                                    <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                                      {topic.topicKind}
                                    </span>
                                  )}
                                  {topic.isSupplementary && (
                                    <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                                      Supplementary
                                    </span>
                                  )}
                                  {topic.targetDateIso && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                      Target {topic.targetDateIso}
                                    </span>
                                  )}
                                  {topic.taughtDateIso && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                                      <Clock className="w-3 h-3" />
                                      Taught {topic.taughtDateIso}
                                    </span>
                                  )}
                                  {topic.understandingLevel && (
                                    <span className="px-2 py-0.5 text-[10px] font-semibold capitalize rounded bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30">
                                      {topic.understandingLevel}
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedTopicId(isExpanded ? null : topic.topicId)
                                  }
                                  className={`text-left text-sm font-semibold mt-1 hover:text-[#6D28D9] dark:hover:text-[#C4B5FD] ${
                                    topic.completed
                                      ? 'line-through text-slate-500 dark:text-slate-400'
                                      : 'text-slate-900 dark:text-white'
                                  }`}
                                >
                                  {topic.title}
                                </button>
                                {topic.subtopics.length > 0 && (
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    Subtopics: {topic.subtopics.join(' · ')}
                                  </p>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedTopicId(isExpanded ? null : topic.topicId)
                              }
                              className="self-start inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] sm:min-h-[30px] text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg shrink-0"
                            >
                              {isExpanded ? (
                                <>
                                  Hide <ChevronUp className="w-3.5 h-3.5" />
                                </>
                              ) : (
                                <>
                                  Details &amp; Notes <ChevronDown className="w-3.5 h-3.5" />
                                </>
                              )}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="ml-0 sm:ml-7 p-3.5 sm:p-4 rounded-xl bg-slate-50/90 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-4">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                {topic.learningObjectives && (
                                  <div>
                                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                                      Learning Objectives
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                      {topic.learningObjectives}
                                    </p>
                                  </div>
                                )}
                                {topic.practicalActivities && (
                                  <div>
                                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                                      Practical Activities
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                      {topic.practicalActivities}
                                    </p>
                                  </div>
                                )}
                                {topic.classwork && (
                                  <div>
                                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                                      Classwork
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                      {topic.classwork}
                                    </p>
                                  </div>
                                )}
                                {topic.homework && (
                                  <div>
                                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                                      Homework
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                      {topic.homework}
                                    </p>
                                  </div>
                                )}
                                {topic.projects && (
                                  <div>
                                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                                      Project Task
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                      {topic.projects}
                                    </p>
                                  </div>
                                )}
                                {topic.assessmentTasks && (
                                  <div>
                                    <p className="font-semibold text-slate-700 dark:text-slate-200">
                                      Assessment &amp; Outcomes
                                    </p>
                                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                      {topic.assessmentTasks}
                                      {topic.expectedOutcomes ? ` — ${topic.expectedOutcomes}` : ''}
                                    </p>
                                  </div>
                                )}
                              </div>

                              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Topic Progress Status
                                  </label>
                                  <select
                                    value={draft.status}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [topic.topicId]: {
                                          ...draft,
                                          status: e.target.value as TopicProgressStatus,
                                        },
                                      }))
                                    }
                                    className={INPUT_CLASS}
                                  >
                                    <option value="pending">Pending</option>
                                    <option value="in_progress">In Progress</option>
                                    <option value="completed">Completed</option>
                                    <option value="needs_revision">Needs Revision</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Scheduled Target Date
                                  </label>
                                  <input
                                    type="date"
                                    value={draft.targetDateIso}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [topic.topicId]: {
                                          ...draft,
                                          targetDateIso: e.target.value,
                                        },
                                      }))
                                    }
                                    className={INPUT_CLASS}
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Date Taught
                                  </label>
                                  <input
                                    type="date"
                                    value={draft.taughtDateIso}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [topic.topicId]: {
                                          ...draft,
                                          taughtDateIso: e.target.value,
                                        },
                                      }))
                                    }
                                    className={INPUT_CLASS}
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Understanding Level
                                  </label>
                                  <select
                                    value={draft.understandingLevel}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [topic.topicId]: {
                                          ...draft,
                                          understandingLevel: e.target.value as
                                            | UnderstandingLevel
                                            | '',
                                        },
                                      }))
                                    }
                                    className={INPUT_CLASS}
                                  >
                                    <option value="">Not assessed yet</option>
                                    <option value={UnderstandingLevel.DEVELOPING}>Developing</option>
                                    <option value={UnderstandingLevel.STEADY}>Steady</option>
                                    <option value={UnderstandingLevel.STRONG}>Strong</option>
                                    <option value={UnderstandingLevel.MASTERED}>Mastered</option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Assessment Score / Grade
                                  </label>
                                  <input
                                    type="text"
                                    value={draft.assessmentScore}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [topic.topicId]: {
                                          ...draft,
                                          assessmentScore: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="e.g., 18/20 or 90%"
                                    className={INPUT_CLASS}
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Assessment / Project Outcome
                                  </label>
                                  <input
                                    type="text"
                                    value={draft.assessmentOutcome}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [topic.topicId]: {
                                          ...draft,
                                          assessmentOutcome: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="e.g., Built functioning calculator app"
                                    className={INPUT_CLASS}
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Custom Activities / Exercises Given
                                  </label>
                                  <input
                                    type="text"
                                    value={draft.customActivities}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [topic.topicId]: {
                                          ...draft,
                                          customActivities: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Optional tailored activity or worksheet..."
                                    className={INPUT_CLASS}
                                  />
                                </div>
                                <div className="sm:col-span-2">
                                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                                    Teacher Lesson Notes &amp; Mastery Observations
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={draft.lessonNotes}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [topic.topicId]: {
                                          ...draft,
                                          lessonNotes: e.target.value,
                                        },
                                      }))
                                    }
                                    placeholder="Record breakthroughs, misconceptions, or reinforcement needed..."
                                    className={INPUT_CLASS}
                                  />
                                </div>
                              </div>

                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleSaveTopicDetails(topic)}
                                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-lg disabled:opacity-60"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  {busy ? 'Saving...' : 'Save Topic Record'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add Custom Topic Modal */}
      {customTopicOpen && selectedCurriculum && (
        <div className={MODAL_BACKDROP_CLASS}>
          <div className={`${MODAL_PANEL_CLASS} max-w-lg p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                <BookOpen className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0" />
                <span className="truncate">Add Custom Topic — {selectedCurriculum.courseTitle}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCustomTopicOpen(false)}
                aria-label="Close modal"
                className={ICON_BTN_MOBILE_CLASS}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddCustomTopic} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Week #
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={52}
                    value={customTopicForm.weekNumber}
                    onChange={(e) =>
                      setCustomTopicForm({
                        ...customTopicForm,
                        weekNumber: Number(e.target.value) || 1,
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Term / Phase
                  </label>
                  <input
                    type="text"
                    value={customTopicForm.termLabel}
                    onChange={(e) =>
                      setCustomTopicForm({ ...customTopicForm, termLabel: e.target.value })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Module Title
                  </label>
                  <input
                    type="text"
                    value={customTopicForm.moduleTitle}
                    onChange={(e) =>
                      setCustomTopicForm({ ...customTopicForm, moduleTitle: e.target.value })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Topic Title *
                </label>
                <input
                  type="text"
                  required
                  value={customTopicForm.title}
                  onChange={(e) =>
                    setCustomTopicForm({ ...customTopicForm, title: e.target.value })
                  }
                  placeholder="e.g., Remedial Fractions & Mixed Numbers Lab"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Subtopics (comma-separated)
                </label>
                <input
                  type="text"
                  value={customTopicForm.subtopicsText}
                  onChange={(e) =>
                    setCustomTopicForm({ ...customTopicForm, subtopicsText: e.target.value })
                  }
                  placeholder="Concept review, Guided problems, Quick check"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Learning Objectives
                </label>
                <textarea
                  rows={2}
                  value={customTopicForm.learningObjectives}
                  onChange={(e) =>
                    setCustomTopicForm({
                      ...customTopicForm,
                      learningObjectives: e.target.value,
                    })
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Practical Activity
                  </label>
                  <input
                    type="text"
                    value={customTopicForm.practicalActivities}
                    onChange={(e) =>
                      setCustomTopicForm({
                        ...customTopicForm,
                        practicalActivities: e.target.value,
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Homework Task
                  </label>
                  <input
                    type="text"
                    value={customTopicForm.homework}
                    onChange={(e) =>
                      setCustomTopicForm({ ...customTopicForm, homework: e.target.value })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Scheduled Target Date
                  </label>
                  <input
                    type="date"
                    value={customTopicForm.targetDateIso}
                    onChange={(e) =>
                      setCustomTopicForm({
                        ...customTopicForm,
                        targetDateIso: e.target.value,
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 sm:pt-4 cursor-pointer min-h-[44px] sm:min-h-0">
                  <input
                    type="checkbox"
                    checked={customTopicForm.isSupplementary}
                    onChange={(e) =>
                      setCustomTopicForm({
                        ...customTopicForm,
                        isSupplementary: e.target.checked,
                      })
                    }
                    className="rounded border-slate-300 accent-[#6D28D9]"
                  />
                  <span>Mark as supplementary / individualized extension topic</span>
                </label>
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomTopicOpen(false)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingCustomTopic}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl disabled:opacity-60"
                >
                  {addingCustomTopic ? 'Adding...' : 'Add Topic'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Build & Assign Missing Template Modal */}
      {quickTemplateTarget && (
        <div className={MODAL_BACKDROP_CLASS}>
          <div className={`${MODAL_PANEL_CLASS} max-w-2xl p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Build &amp; Assign Curriculum Template
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {quickTemplateTarget.courseTitle} · {quickTemplateTarget.gradeOrLevel} ·{' '}
                  {CURRICULUM_FRAMEWORKS[quickTemplateTarget.frameworkId]?.shortLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickTemplateTarget(null)}
                aria-label="Close modal"
                className={ICON_BTN_MOBILE_CLASS}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAndAssignQuickTemplate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Duration / Term Scope *
                  </label>
                  <input
                    type="text"
                    required
                    value={quickTplTerm}
                    onChange={(e) => setQuickTplTerm(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Reference Label
                  </label>
                  <input
                    type="text"
                    value={quickTplTitle}
                    onChange={(e) => setQuickTplTitle(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Learning Objectives
                </label>
                <textarea
                  rows={2}
                  value={quickTplObjectives}
                  onChange={(e) => setQuickTplObjectives(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Expected Outcomes
                </label>
                <textarea
                  rows={2}
                  value={quickTplOutcomes}
                  onChange={(e) => setQuickTplOutcomes(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Weekly Topics ({quickTplTopics.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuickTplTopics((prev) => [
                        ...prev,
                        {
                          weekNumber: prev.length + 1,
                          termLabel:
                            quickTemplateTarget.division === 'technology' ? 'Phase 1' : 'Term 1',
                          moduleTitle: 'Applied Mastery',
                          title: '',
                          learningObjectives: '',
                          practicalActivities: '',
                          homework: '',
                          expectedOutcomes: '',
                        },
                      ])
                    }
                    className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] hover:underline"
                  >
                    + Add Week Topic
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto space-y-2.5 pr-1">
                  {quickTplTopics.map((t, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={t.weekNumber}
                          onChange={(e) =>
                            setQuickTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, weekNumber: Number(e.target.value) || 1 } : row
                              )
                            )
                          }
                          placeholder="Week"
                          className={INPUT_CLASS}
                        />
                        <input
                          type="text"
                          value={t.moduleTitle}
                          onChange={(e) =>
                            setQuickTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, moduleTitle: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Module Title"
                          className={INPUT_CLASS}
                        />
                        <input
                          type="text"
                          required
                          value={t.title}
                          onChange={(e) =>
                            setQuickTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, title: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Topic Title *"
                          className={INPUT_CLASS}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickTemplateTarget(null)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuickTemplate}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl disabled:opacity-60"
                >
                  {savingQuickTemplate ? 'Saving...' : 'Save Template & Assign Scheme'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Existing Template Modal */}
      {assignExistingOpen && selectedEnrollment && (
        <div className={MODAL_BACKDROP_CLASS}>
          <div className={`${MODAL_PANEL_CLASS} max-w-md p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Select Existing Curriculum Template
              </h3>
              <button
                type="button"
                onClick={() => setAssignExistingOpen(false)}
                aria-label="Close modal"
                className={ICON_BTN_MOBILE_CLASS}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAssignChosenExistingTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Available Active Templates
                </label>
                <select
                  value={chosenExistingTplId}
                  onChange={(e) => setChosenExistingTplId(e.target.value)}
                  required
                  className={INPUT_CLASS}
                >
                  {candidateExistingTemplates.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.courseTitle} — {tpl.gradeOrLevel} ({tpl.frameworkId}) ·{' '}
                      {tpl.topics.length} topics
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignExistingOpen(false)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assigningExisting}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl disabled:opacity-60"
                >
                  {assigningExisting ? 'Assigning...' : 'Assign Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resyncConfirmOpen}
        title="Re-sync student scheme with latest template?"
        description="This refreshes weekly topics from the active curriculum template while preserving completion status and lesson notes for topics whose ID or title matches."
        confirmLabel="Re-sync Template"
        tone="primary"
        busy={resyncing}
        onConfirm={() => void handleResyncTemplate()}
        onCancel={() => setResyncConfirmOpen(false)}
      />
    </div>
  );
}
