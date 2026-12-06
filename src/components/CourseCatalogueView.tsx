import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  GraduationCap,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ACADEMIC_GRADES,
  ALL_ENROLLMENT_LEVELS,
  CURRICULUM_FRAMEWORKS,
  DEFAULT_DURATION_MONTH_OPTIONS,
  getCourseDurationConfig,
  getGradeDisplayLabel,
  inferNormalizedGrade,
  isCourseAvailableForEnrollment,
  TECH_CATEGORIES_ORDER,
  TECH_SKILL_LEVELS,
} from '../lib/courseCatalogueData';
import {
  addMonthsIso,
  analyzeStudentEnrollmentsForMigration,
  isValidIsoDate,
  type NeedsConfirmationMigrationItem,
} from '../lib/curriculumGenerator';
import {
  archiveCurriculumTemplate,
  assignTemplateToExistingEnrollment,
  confirmAndMigrateIncompleteRecord,
  createCatalogCourse,
  createCurriculumTemplate,
  enrollStudentInCourse,
  findMatchingCurriculumTemplate,
  runAutoMigrationForReadyEnrollments,
  toggleCatalogCourseActive,
  updateCatalogCourse,
  updateCurriculumTemplate,
} from '../lib/curriculumService';
import { todayIsoDate } from '../lib/firestoreService';
import {
  ACCENT_BTN_CLASS,
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  FILTER_INPUT_CLASS,
  ICON_BTN_MOBILE_CLASS,
  INPUT_CLASS,
  MODAL_BACKDROP_CLASS,
  MODAL_PANEL_CLASS,
  NAVY_PANEL_CLASS,
  PRIMARY_BTN_CLASS,
  SECONDARY_BTN_CLASS,
  TAB_STRIP_CLASS,
} from '../lib/uiTokens';
import { getCourseCategoryAsset, VISUAL_ASSETS } from '../lib/visualAssets';
import {
  CurriculumFrameworkId,
  EnrollmentStatus,
  Subject,
  type CatalogCourse,
  type ClassReport,
  type CourseDivision,
  type CurriculumFrameworkScope,
  type CurriculumTemplate,
  type CurriculumTopic,
  type CurriculumTopicKind,
  type Homework,
  type LessonPlan,
  type PlatformSettings,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type TopicComplexity,
} from '../types/teaching';

type CatalogueSubTab = 'catalogue' | 'templates' | 'enrollments' | 'progress' | 'migration';

interface CourseCatalogueViewProps {
  staffUid: string;
  isOwner: boolean;
  canRunMigration?: boolean;
  courses: CatalogCourse[];
  templates: CurriculumTemplate[];
  enrollments: StudentEnrollment[];
  curricula: StudentCurriculum[];
  students: Student[];
  classReports?: ClassReport[];
  lessonPlans?: LessonPlan[];
  homework?: Homework[];
  platformSettings?: PlatformSettings;
  onOpenStudent: (studentId: string) => void;
}

interface EditableTopicDraft {
  topicId: string;
  moduleTitle: string;
  weekNumber: number;
  termLabel: string;
  title: string;
  subtopicsText: string;
  learningObjectives: string;
  practicalActivities: string;
  projects: string;
  classwork: string;
  homework: string;
  assessmentTasks: string;
  expectedOutcomes: string;
  topicKind: CurriculumTopicKind;
  complexity: TopicComplexity;
  estimatedHours: number;
}

const ACADEMIC_CATEGORIES = [
  'Core Sciences & Mathematics',
  'Languages & Humanities',
  'Social Sciences & Civics',
  'Applied & Technical Studies',
  'General / Elective',
];

export function CourseCatalogueView({
  staffUid,
  isOwner,
  canRunMigration = isOwner,
  courses,
  templates,
  enrollments,
  curricula,
  students,
  classReports = [],
  lessonPlans = [],
  homework = [],
  platformSettings,
  onOpenStudent,
}: CourseCatalogueViewProps) {
  const defaultFramework =
    platformSettings?.defaultCurriculumFrameworkId ?? CurriculumFrameworkId.NG_NERDC;

  const [subTab, setSubTab] = useState<CatalogueSubTab>('catalogue');
  const [banner, setBanner] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // --- Catalogue Filters & Simulator ---
  const [catDivision, setCatDivision] = useState<'all' | CourseDivision>('all');
  const [catCategory, setCatCategory] = useState<string>('all');
  const [catSearch, setCatSearch] = useState('');
  const [simLevel, setSimLevel] = useState<string>('Primary 5');
  const [simFramework, setSimFramework] = useState<CurriculumFrameworkId>(defaultFramework);
  const [showInactiveCourses, setShowInactiveCourses] = useState(false);

  // --- Course Admin Modal (Owner Only) ---
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CatalogCourse | null>(null);
  const [courseForm, setCourseForm] = useState({
    code: '',
    title: '',
    division: 'technology' as CourseDivision,
    category: TECH_CATEGORIES_ORDER[0] as string,
    description: '',
    applicableLevels: ['Beginner', 'Intermediate', 'Advanced'] as string[],
    applicableFrameworks: ['universal'] as string[],
    defaultDurationWeeks: 12,
    availableDurationMonths: [3, 6, 9, 12] as number[],
    defaultDurationMonths: 3,
    recommendedSessionsPerWeek: 2,
    expectedHoursPerWeek: 3,
    legacySubject: Subject.TECHNOLOGY,
  });
  const [savingCourse, setSavingCourse] = useState(false);

  // --- Quick Enroll Student Modal ---
  const [enrollTargetCourse, setEnrollTargetCourse] = useState<CatalogCourse | null>(null);
  const [enrollStudentId, setEnrollStudentId] = useState<string>('');
  const [enrollLevel, setEnrollLevel] = useState<string>('Beginner');
  const [enrollFramework, setEnrollFramework] = useState<CurriculumFrameworkId>(defaultFramework);
  const [enrollDurationMonths, setEnrollDurationMonths] = useState<number>(3);
  const [enrollStartDateIso, setEnrollStartDateIso] = useState<string>(todayIsoDate());
  const [enrollSessionsPerWeek, setEnrollSessionsPerWeek] = useState<number>(2);
  const [enrollHoursPerWeek, setEnrollHoursPerWeek] = useState<number>(3);
  const [enrolling, setEnrolling] = useState(false);

  // --- Templates Tab State ---
  const [tplSearch, setTplSearch] = useState('');
  const [tplDivision, setTplDivision] = useState<'all' | CourseDivision>('all');
  const [tplStatusFilter, setTplStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [expandedTplId, setExpandedTplId] = useState<string | null>(null);

  // --- Template Builder Modal ---
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<CurriculumTemplate | null>(null);
  const [missingEnrollmentToAssign, setMissingEnrollmentToAssign] =
    useState<StudentEnrollment | null>(null);
  const [tplForm, setTplForm] = useState({
    courseId: '',
    gradeOrLevel: 'Primary 5',
    frameworkId: defaultFramework as CurriculumFrameworkScope,
    termOrDuration: 'Term 1–3 (12 Weeks)',
    defaultDurationMonths: 3,
    recommendedSessionsPerWeek: 2,
    expectedHoursPerWeek: 3,
    learningObjectives: '',
    expectedOutcomes: '',
  });
  const [tplTopics, setTplTopics] = useState<EditableTopicDraft[]>([]);
  const [savingTpl, setSavingTpl] = useState(false);

  // --- Migration & Audit Tab State ---
  const [runningMigration, setRunningMigration] = useState(false);
  const [confirmingMigrationId, setConfirmingMigrationId] = useState<string | null>(null);
  const [confirmDrafts, setConfirmDrafts] = useState<
    Record<
      string,
      {
        courseId: string;
        templateId: string;
        durationMonths: number;
        startDateIso: string;
        sessionsPerWeek: number;
        hoursPerWeek: number;
      }
    >
  >({});

  // --- Enrollments & Schemes Tab State ---
  const [enrSearch, setEnrSearch] = useState('');
  const [enrStatusFilter, setEnrStatusFilter] = useState<'all' | EnrollmentStatus>('all');
  const [enrAttentionOnly, setEnrAttentionOnly] = useState(false);

  const migrationAnalysis = useMemo(
    () =>
      analyzeStudentEnrollmentsForMigration({
        students,
        enrollments,
        curricula,
        courses,
        templates,
        classReports,
        lessonPlans,
        homework,
        findTemplate: findMatchingCurriculumTemplate,
      }),
    [students, enrollments, curricula, courses, templates, classReports, lessonPlans, homework]
  );

  const missingTemplateEnrollments = useMemo(
    () => enrollments.filter((e) => e.needsTemplateAttention),
    [enrollments]
  );

  const pendingGradeReviewEnrollments = useMemo(
    () => enrollments.filter((e) => e.reviewPendingGradeChange),
    [enrollments]
  );

  const availableCategories = useMemo(() => {
    const source =
      catDivision === 'all' ? courses : courses.filter((c) => c.division === catDivision);
    return Array.from(new Set(source.map((c) => c.category)));
  }, [courses, catDivision]);

  const filteredCourses = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return courses.filter((c) => {
      if (!showInactiveCourses && !c.isActive) return false;
      if (catDivision !== 'all' && c.division !== catDivision) return false;
      if (catCategory !== 'all' && c.category !== catCategory) return false;
      if (q) {
        return (
          c.title.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [courses, showInactiveCourses, catDivision, catCategory, catSearch]);

  const filteredTemplates = useMemo(() => {
    const q = tplSearch.trim().toLowerCase();
    return templates.filter((t) => {
      if (tplStatusFilter !== 'all' && t.status !== tplStatusFilter) return false;
      if (tplDivision !== 'all' && t.division !== tplDivision) return false;
      if (q) {
        return (
          t.courseTitle.toLowerCase().includes(q) ||
          t.gradeOrLevel.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [templates, tplStatusFilter, tplDivision, tplSearch]);

  const filteredEnrollments = useMemo(() => {
    const q = enrSearch.trim().toLowerCase();
    return enrollments.filter((e) => {
      if (enrStatusFilter !== 'all' && e.status !== enrStatusFilter) return false;
      if (enrAttentionOnly && !e.needsTemplateAttention && !e.reviewPendingGradeChange) {
        return false;
      }
      if (q) {
        return (
          e.studentName.toLowerCase().includes(q) ||
          e.courseTitle.toLowerCase().includes(q) ||
          e.gradeOrLevel.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [enrollments, enrStatusFilter, enrAttentionOnly, enrSearch]);

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'active'),
    [students]
  );

  // --- Handlers: Course CRUD (Owner Only) ---

  const openCreateCourseModal = () => {
    setEditingCourse(null);
    setCourseForm({
      code: '',
      title: '',
      division: 'technology',
      category: TECH_CATEGORIES_ORDER[0],
      description: '',
      applicableLevels: ['Beginner', 'Intermediate', 'Advanced'],
      applicableFrameworks: ['universal'],
      defaultDurationWeeks: 12,
      availableDurationMonths: [...DEFAULT_DURATION_MONTH_OPTIONS],
      defaultDurationMonths: 3,
      recommendedSessionsPerWeek: 2,
      expectedHoursPerWeek: 3,
      legacySubject: Subject.TECHNOLOGY,
    });
    setCourseModalOpen(true);
  };

  const openEditCourseModal = (course: CatalogCourse) => {
    const cfg = getCourseDurationConfig(course);
    setEditingCourse(course);
    setCourseForm({
      code: course.code,
      title: course.title,
      division: course.division,
      category: course.category,
      description: course.description,
      applicableLevels: [...course.applicableLevels],
      applicableFrameworks: [...course.applicableFrameworks],
      defaultDurationWeeks: course.defaultDurationWeeks,
      availableDurationMonths: [...cfg.availableDurationMonths],
      defaultDurationMonths: cfg.defaultDurationMonths,
      recommendedSessionsPerWeek: cfg.recommendedSessionsPerWeek,
      expectedHoursPerWeek: cfg.expectedHoursPerWeek,
      legacySubject: course.legacySubject,
    });
    setCourseModalOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCourse(true);
    setBanner(null);
    try {
      if (editingCourse) {
        await updateCatalogCourse(editingCourse.id, courseForm);
        setBanner({ type: 'success', text: `Updated course "${courseForm.title}".` });
      } else {
        await createCatalogCourse(staffUid, courseForm);
        setBanner({
          type: 'success',
          text: `Added "${courseForm.title}" to the persistent course catalogue.`,
        });
      }
      setCourseModalOpen(false);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save course.',
      });
    } finally {
      setSavingCourse(false);
    }
  };

  const handleToggleCourseActive = async (course: CatalogCourse) => {
    setBanner(null);
    try {
      await toggleCatalogCourseActive(course.id, !course.isActive);
      setBanner({
        type: 'success',
        text: `${course.title} is now ${!course.isActive ? 'active' : 'inactive'}.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update course status.',
      });
    }
  };

  // --- Handlers: Quick Enroll Student ---

  const openQuickEnrollModal = (course: CatalogCourse) => {
    const cfg = getCourseDurationConfig(course);
    setEnrollTargetCourse(course);
    const firstStu = activeStudents[0] ?? students[0] ?? null;
    setEnrollStudentId(firstStu?.id ?? '');
    const defaultLvl =
      course.division === 'technology'
        ? course.applicableLevels.includes('Beginner')
          ? 'Beginner'
          : course.applicableLevels[0] || 'Beginner'
        : (firstStu ? inferNormalizedGrade(firstStu.grade) : '') ||
          course.applicableLevels[0] ||
          'Primary 5';
    setEnrollLevel(defaultLvl);
    setEnrollFramework(firstStu?.curriculumFrameworkId ?? defaultFramework);
    setEnrollDurationMonths(cfg.defaultDurationMonths);
    setEnrollStartDateIso(todayIsoDate());
    setEnrollSessionsPerWeek(cfg.recommendedSessionsPerWeek);
    setEnrollHoursPerWeek(cfg.expectedHoursPerWeek);
  };

  const handleQuickEnrollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollTargetCourse) return;
    const stu = students.find((s) => s.id === enrollStudentId);
    if (!stu) {
      setBanner({ type: 'error', text: 'Select a valid student first.' });
      return;
    }
    setEnrolling(true);
    setBanner(null);
    try {
      const res = await enrollStudentInCourse({
        staffUid,
        student: stu,
        course: enrollTargetCourse,
        gradeOrLevel: enrollLevel,
        frameworkId: enrollFramework,
        templates,
        existingEnrollments: enrollments,
        durationMonths: enrollDurationMonths,
        startDateIso: enrollStartDateIso,
        sessionsPerWeek: enrollSessionsPerWeek,
        hoursPerWeek: enrollHoursPerWeek,
      });
      setEnrollTargetCourse(null);
      setBanner({
        type: res.hasMatchingTemplate ? 'success' : 'warning',
        text: res.message,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to enroll student.',
      });
    } finally {
      setEnrolling(false);
    }
  };

  // --- Handlers: Template Builder ---

  const openCreateTemplateModal = (opts?: {
    enrollment?: StudentEnrollment;
    duplicateFrom?: CurriculumTemplate;
  }) => {
    setEditingTpl(null);
    setMissingEnrollmentToAssign(opts?.enrollment ?? null);

    if (opts?.duplicateFrom) {
      const src = opts.duplicateFrom;
      setTplForm({
        courseId: src.courseId,
        gradeOrLevel: src.gradeOrLevel,
        frameworkId: src.frameworkId,
        termOrDuration: src.termOrDuration,
        defaultDurationMonths: src.defaultDurationMonths ?? 3,
        recommendedSessionsPerWeek: src.recommendedSessionsPerWeek ?? 2,
        expectedHoursPerWeek: src.expectedHoursPerWeek ?? 3,
        learningObjectives: src.learningObjectives,
        expectedOutcomes: src.expectedOutcomes,
      });
      setTplTopics(
        src.topics.map((t) => ({
          topicId: t.topicId,
          moduleTitle: t.moduleTitle,
          weekNumber: t.weekNumber,
          termLabel: t.termLabel,
          title: t.title,
          subtopicsText: t.subtopics.join(', '),
          learningObjectives: t.learningObjectives,
          practicalActivities: t.practicalActivities,
          projects: t.projects,
          classwork: t.classwork,
          homework: t.homework,
          assessmentTasks: t.assessmentTasks,
          expectedOutcomes: t.expectedOutcomes,
          topicKind: t.topicKind ?? (t.projects ? 'project' : 'lesson'),
          complexity: t.complexity ?? 'standard',
          estimatedHours: t.estimatedHours ?? 2,
        }))
      );
    } else if (opts?.enrollment) {
      const enr = opts.enrollment;
      setTplForm({
        courseId: enr.courseId,
        gradeOrLevel: enr.gradeOrLevel,
        frameworkId: enr.division === 'technology' ? 'universal' : enr.frameworkId,
        termOrDuration:
          enr.division === 'technology' ? 'Phase 1–3 (3 Months)' : 'Term 1–3 (3 Months)',
        defaultDurationMonths: enr.durationMonths ?? 3,
        recommendedSessionsPerWeek: enr.sessionsPerWeek ?? 2,
        expectedHoursPerWeek: enr.hoursPerWeek ?? 3,
        learningObjectives: `Structured scheme of work for ${enr.courseTitle} (${enr.gradeOrLevel}).`,
        expectedOutcomes: `Students demonstrate applied competency across ${enr.courseTitle} assessments and projects.`,
      });
      setTplTopics([
        {
          topicId: 'top_1',
          moduleTitle: 'Module 1: Core Foundations',
          weekNumber: 1,
          termLabel: enr.division === 'technology' ? 'Phase 1' : 'Term 1',
          title: `Foundations of ${enr.courseTitle}`,
          subtopicsText: 'Core terminology, First principles, Baseline drill',
          learningObjectives: `Introduce essential concepts for ${enr.gradeOrLevel}.`,
          practicalActivities: 'Guided lab activity',
          projects: '',
          classwork: 'Worked examples and guided practice',
          homework: 'Concept reinforcement worksheet',
          assessmentTasks: 'Diagnostic quick check',
          expectedOutcomes: 'Learner accurately explains foundational principles.',
          topicKind: 'lesson',
          complexity: 'foundational',
          estimatedHours: 2,
        },
      ]);
    } else {
      const firstCourse = courses[0];
      const cfg = getCourseDurationConfig(firstCourse);
      setTplForm({
        courseId: firstCourse?.id ?? '',
        gradeOrLevel:
          firstCourse?.division === 'technology'
            ? 'Beginner'
            : firstCourse?.applicableLevels[0] ?? 'Primary 5',
        frameworkId:
          firstCourse?.division === 'technology' ? 'universal' : defaultFramework,
        termOrDuration: `Term 1–3 (${cfg.defaultDurationMonths} Months)`,
        defaultDurationMonths: cfg.defaultDurationMonths,
        recommendedSessionsPerWeek: cfg.recommendedSessionsPerWeek,
        expectedHoursPerWeek: cfg.expectedHoursPerWeek,
        learningObjectives: '',
        expectedOutcomes: '',
      });
      setTplTopics([
        {
          topicId: 'top_1',
          moduleTitle: 'Module 1: Foundations',
          weekNumber: 1,
          termLabel: 'Term 1',
          title: '',
          subtopicsText: '',
          learningObjectives: '',
          practicalActivities: '',
          projects: '',
          classwork: '',
          homework: '',
          assessmentTasks: '',
          expectedOutcomes: '',
          topicKind: 'lesson',
          complexity: 'standard',
          estimatedHours: 2,
        },
      ]);
    }
    setTplModalOpen(true);
  };

  const openEditTemplateModal = (tpl: CurriculumTemplate) => {
    setEditingTpl(tpl);
    setMissingEnrollmentToAssign(null);
    setTplForm({
      courseId: tpl.courseId,
      gradeOrLevel: tpl.gradeOrLevel,
      frameworkId: tpl.frameworkId,
      termOrDuration: tpl.termOrDuration,
      defaultDurationMonths: tpl.defaultDurationMonths ?? 3,
      recommendedSessionsPerWeek: tpl.recommendedSessionsPerWeek ?? 2,
      expectedHoursPerWeek: tpl.expectedHoursPerWeek ?? 3,
      learningObjectives: tpl.learningObjectives,
      expectedOutcomes: tpl.expectedOutcomes,
    });
    setTplTopics(
      tpl.topics.map((t) => ({
        topicId: t.topicId,
        moduleTitle: t.moduleTitle,
        weekNumber: t.weekNumber,
        termLabel: t.termLabel,
        title: t.title,
        subtopicsText: t.subtopics.join(', '),
        learningObjectives: t.learningObjectives,
        practicalActivities: t.practicalActivities,
        projects: t.projects,
        classwork: t.classwork,
        homework: t.homework,
        assessmentTasks: t.assessmentTasks,
        expectedOutcomes: t.expectedOutcomes,
        topicKind: t.topicKind ?? (t.projects ? 'project' : 'lesson'),
        complexity: t.complexity ?? 'standard',
        estimatedHours: t.estimatedHours ?? 2,
      }))
    );
    setTplModalOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const course = courses.find((c) => c.id === tplForm.courseId);
    if (!course) {
      setBanner({ type: 'error', text: 'Select a valid course from the catalogue.' });
      return;
    }
    setSavingTpl(true);
    setBanner(null);
    try {
      const cleanTopics: CurriculumTopic[] = tplTopics.map((t, idx) => ({
        topicId: t.topicId || `top_${idx + 1}`,
        moduleTitle: t.moduleTitle.trim() || 'Core Module',
        weekNumber: Math.max(1, Number(t.weekNumber) || idx + 1),
        termLabel: t.termLabel.trim() || 'Term 1',
        title: t.title.trim() || `Week ${idx + 1} Lesson`,
        subtopics: t.subtopicsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        learningObjectives: t.learningObjectives.trim(),
        practicalActivities: t.practicalActivities.trim(),
        projects: t.projects.trim(),
        classwork: t.classwork.trim(),
        homework: t.homework.trim(),
        assessmentTasks: t.assessmentTasks.trim(),
        expectedOutcomes: t.expectedOutcomes.trim(),
        topicKind: t.topicKind,
        complexity: t.complexity,
        estimatedHours: Math.max(0.5, Number(t.estimatedHours) || 2),
      }));

      if (editingTpl) {
        await updateCurriculumTemplate(editingTpl.id, editingTpl.version, {
          courseTitle: course.title,
          division: course.division,
          category: course.category,
          gradeOrLevel: tplForm.gradeOrLevel,
          frameworkId: tplForm.frameworkId,
          termOrDuration: tplForm.termOrDuration,
          defaultDurationMonths: tplForm.defaultDurationMonths,
          recommendedSessionsPerWeek: tplForm.recommendedSessionsPerWeek,
          expectedHoursPerWeek: tplForm.expectedHoursPerWeek,
          learningObjectives: tplForm.learningObjectives,
          expectedOutcomes: tplForm.expectedOutcomes,
          modules: [],
          topics: cleanTopics,
        });
        setBanner({
          type: 'success',
          text: `Updated template "${course.title} (${tplForm.gradeOrLevel})". Existing student schemes remain independent unless re-synced.`,
        });
      } else {
        const newId = await createCurriculumTemplate(staffUid, {
          courseId: course.id,
          courseTitle: course.title,
          division: course.division,
          category: course.category,
          gradeOrLevel: tplForm.gradeOrLevel,
          frameworkId: tplForm.frameworkId,
          termOrDuration: tplForm.termOrDuration,
          defaultDurationMonths: tplForm.defaultDurationMonths,
          recommendedSessionsPerWeek: tplForm.recommendedSessionsPerWeek,
          expectedHoursPerWeek: tplForm.expectedHoursPerWeek,
          learningObjectives: tplForm.learningObjectives,
          expectedOutcomes: tplForm.expectedOutcomes,
          modules: [],
          topics: cleanTopics,
        });

        if (missingEnrollmentToAssign) {
          const newTpl: CurriculumTemplate = {
            id: newId,
            courseId: course.id,
            courseTitle: course.title,
            division: course.division,
            category: course.category,
            gradeOrLevel: tplForm.gradeOrLevel,
            frameworkId: tplForm.frameworkId,
            termOrDuration: tplForm.termOrDuration,
            defaultDurationMonths: tplForm.defaultDurationMonths,
            recommendedSessionsPerWeek: tplForm.recommendedSessionsPerWeek,
            expectedHoursPerWeek: tplForm.expectedHoursPerWeek,
            learningObjectives: tplForm.learningObjectives,
            expectedOutcomes: tplForm.expectedOutcomes,
            modules: [],
            topics: cleanTopics,
            status: 'active',
            version: 1,
            visibility: 'catalog',
            createdByUid: staffUid,
          };
          await assignTemplateToExistingEnrollment({
            enrollment: missingEnrollmentToAssign,
            template: newTpl,
            course,
            preserveCompletedTopics: true,
          });
          setBanner({
            type: 'success',
            text: `Created template and automatically assigned individualized schedule to ${missingEnrollmentToAssign.studentName}.`,
          });
        } else {
          setBanner({
            type: 'success',
            text: `Created curriculum template for ${course.title} (${tplForm.gradeOrLevel}).`,
          });
        }
      }
      setTplModalOpen(false);
      setMissingEnrollmentToAssign(null);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save curriculum template.',
      });
    } finally {
      setSavingTpl(false);
    }
  };

  // --- Handlers: Migration & Confirmation Queue ---

  const getConfirmDraft = (item: NeedsConfirmationMigrationItem) => {
    const existing = confirmDrafts[item.id];
    if (existing) return existing;
    const course =
      item.suggestedCourse ??
      courses.find((c) => c.id === item.enrollment?.courseId) ??
      courses.find((c) => c.isActive) ??
      courses[0];
    const cfg = getCourseDurationConfig(course);
    const matchedTpl =
      item.suggestedTemplate ??
      (course
        ? findMatchingCurriculumTemplate(
            templates,
            course.id,
            item.enrollment?.gradeOrLevel ||
              item.student.educationLevel ||
              (course.division === 'technology' ? 'Beginner' : 'Primary 5'),
            item.enrollment?.frameworkId ??
              item.student.curriculumFrameworkId ??
              defaultFramework
          ).template
        : null) ??
      templates.find((t) => t.courseId === course?.id && t.status === 'active') ??
      templates.find((t) => t.status === 'active');

    return {
      courseId: course?.id ?? '',
      templateId: matchedTpl?.id ?? '',
      durationMonths: item.detectedDurationMonths ?? cfg.defaultDurationMonths,
      startDateIso: isValidIsoDate(item.detectedStartDateIso) ? item.detectedStartDateIso : '',
      sessionsPerWeek: item.enrollment?.sessionsPerWeek ?? cfg.recommendedSessionsPerWeek,
      hoursPerWeek: item.enrollment?.hoursPerWeek ?? cfg.expectedHoursPerWeek,
    };
  };

  const handleRunAutoMigration = async () => {
    if (migrationAnalysis.autoReady.length === 0) return;
    setRunningMigration(true);
    setBanner(null);
    try {
      const res = await runAutoMigrationForReadyEnrollments({
        items: migrationAnalysis.autoReady,
      });
      setBanner({
        type: 'success',
        text: `Auto-migration complete: ${res.migratedCount} individualized curriculum schedule(s) generated/updated (${res.skippedCount} already migrated skipped).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to run curriculum migration.',
      });
    } finally {
      setRunningMigration(false);
    }
  };

  const handleConfirmMigrationItem = async (item: NeedsConfirmationMigrationItem) => {
    const draft = getConfirmDraft(item);
    const course = courses.find((c) => c.id === draft.courseId);
    const template = templates.find((t) => t.id === draft.templateId);
    if (!course) {
      setBanner({ type: 'error', text: 'Select a valid course before confirming migration.' });
      return;
    }
    if (!template) {
      setBanner({
        type: 'error',
        text: 'Select a curriculum template (or build one first) before confirming migration.',
      });
      return;
    }
    if (!isValidIsoDate(draft.startDateIso)) {
      setBanner({
        type: 'error',
        text: 'Please enter the exact confirmed start date (YYYY-MM-DD). Missing dates are never invented automatically.',
      });
      return;
    }
    setConfirmingMigrationId(item.id);
    setBanner(null);
    try {
      await confirmAndMigrateIncompleteRecord({
        staffUid,
        item,
        course,
        template,
        durationMonths: draft.durationMonths,
        startDateIso: draft.startDateIso,
        sessionsPerWeek: draft.sessionsPerWeek,
        hoursPerWeek: draft.hoursPerWeek,
        existingEnrollments: enrollments,
        classReports,
        lessonPlans,
        homework,
      });
      setBanner({
        type: 'success',
        text: `Confirmed and generated individualized ${draft.durationMonths}-month schedule for ${item.student.fullName} (${course.title}).`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to confirm and migrate record.',
      });
    } finally {
      setConfirmingMigrationId(null);
    }
  };

  const handleToggleTemplateArchive = async (tpl: CurriculumTemplate) => {
    setBanner(null);
    try {
      const next = tpl.status === 'active' ? 'archived' : 'active';
      await archiveCurriculumTemplate(tpl.id, next);
      setBanner({
        type: 'success',
        text: `Template "${tpl.courseTitle} (${tpl.gradeOrLevel})" marked ${next}.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update template status.',
      });
    }
  };

  const techCoursesCount = courses.filter((c) => c.division === 'technology' && c.isActive).length;
  const academicCoursesCount = courses.filter(
    (c) => c.division === 'academic' && c.isActive
  ).length;
  const avgProgressPercent =
    curricula.length > 0
      ? Math.round(
          curricula.reduce((acc, cur) => acc + cur.progressPercent, 0) / curricula.length
        )
      : 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className={`${NAVY_PANEL_CLASS} p-4 sm:p-6 relative overflow-hidden`}>
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(109,40,217,0.36),transparent_58%)] pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3 sm:gap-3.5 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#6D28D9] text-white flex items-center justify-center shrink-0 shadow-sm shadow-[#6D28D9]/30">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Course Catalogue &amp; Curriculum Engine
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Manage <span className="tabular-nums font-semibold text-white">{techCoursesCount}</span>{' '}
                technology courses,{' '}
                <span className="tabular-nums font-semibold text-white">{academicCoursesCount}</span>{' '}
                academic subjects, grade eligibility, and weekly schemes of work.
              </p>
            </div>
          </div>

          <div className="flex flex-col min-[380px]:flex-row flex-wrap items-stretch min-[380px]:items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openCreateTemplateModal()}
              className="w-full min-[380px]:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] sm:min-h-[40px] text-xs font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/15 rounded-xl transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              New Template
            </button>
            {isOwner && (
              <button
                type="button"
                onClick={openCreateCourseModal}
                className={`${ACCENT_BTN_CLASS} w-full min-[380px]:w-auto justify-center`}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Course
              </button>
            )}
          </div>
        </div>
      </div>

      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`p-3.5 rounded-xl border text-sm flex items-start gap-2.5 ${
            banner.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300'
              : banner.type === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {banner.type === 'error' || banner.type === 'warning' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Missing Template or Grade Change Alert Bar */}
      {(missingTemplateEnrollments.length > 0 || pendingGradeReviewEnrollments.length > 0) && (
        <div className="p-4 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Curriculum Action Required</p>
              <p className="mt-0.5">
                {missingTemplateEnrollments.length > 0 &&
                  `${missingTemplateEnrollments.length} enrollment(s) lack a matching scheme-of-work template. `}
                {pendingGradeReviewEnrollments.length > 0 &&
                  `${pendingGradeReviewEnrollments.length} enrollment(s) await grade-change review.`}
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row flex-wrap gap-2 shrink-0">
            {missingTemplateEnrollments[0] && (
              <button
                type="button"
                onClick={() =>
                  openCreateTemplateModal({ enrollment: missingTemplateEnrollments[0] })
                }
                className="w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg"
              >
                Build Missing Template
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSubTab('enrollments');
                setEnrAttentionOnly(true);
              }}
              className="w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-semibold text-amber-900 dark:text-amber-100 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-lg"
            >
              Review Enrollments
            </button>
          </div>
        </div>
      )}

      {/* Sub-Navigation */}
      <div className={TAB_STRIP_CLASS}>
        {(
          [
            { id: 'catalogue', label: `Course Catalogue (${courses.length})`, icon: BookOpen },
            { id: 'templates', label: `Curriculum Templates (${templates.length})`, icon: FileText },
            {
              id: 'enrollments',
              label: `Enrollments & Schemes (${enrollments.length})`,
              icon: GraduationCap,
            },
            { id: 'progress', label: `Curriculum Progress (${curricula.length})`, icon: TrendingUp },
            ...(canRunMigration
              ? [
                  {
                    id: 'migration' as const,
                    label: `Migration & Audit (${
                      migrationAnalysis.autoReady.length + migrationAnalysis.needsConfirmation.length
                    })`,
                    icon: RefreshCw,
                  },
                ]
              : []),
          ] as Array<{ id: CatalogueSubTab; label: string; icon: typeof BookOpen }>
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 min-h-[44px] sm:min-h-[42px] text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#6D28D9] text-white shadow-sm shadow-[#6D28D9]/25'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-[#F3E8FF]/60 dark:hover:bg-white/[0.06] hover:text-[#172033] dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: COURSE CATALOGUE */}
      {subTab === 'catalogue' && (
        <div className="space-y-5">
          {/* Interactive Division Visual Spotlights */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => {
                setCatDivision((prev) => (prev === 'technology' ? 'all' : 'technology'));
                setCatCategory('all');
              }}
              className={`group relative min-h-[8rem] sm:h-32 rounded-2xl overflow-hidden text-left border transition-all bg-gradient-to-br ${
                VISUAL_ASSETS.programmingLab.fallbackGradient
              } ${
                catDivision === 'technology'
                  ? 'ring-2 ring-[#F97316] border-[#F97316]'
                  : 'border-[#6D28D9]/20 hover:border-[#6D28D9]/50'
              }`}
            >
              <img
                src={VISUAL_ASSETS.programmingLab.src}
                alt={VISUAL_ASSETS.programmingLab.alt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#172033]/92 via-[#172033]/75 to-transparent" />
              <div className="absolute inset-0 p-4 sm:p-5 flex flex-col justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#FDBA74]">
                  Technology &amp; Digital Skills
                </span>
                <div>
                  <p className="text-lg font-bold text-white tabular-nums">
                    {techCoursesCount} Active Courses
                  </p>
                  <p className="text-xs text-slate-300">
                    {catDivision === 'technology' ? 'Filtered · Click to show all' : 'Programming, AI, Cybersecurity & Design'}
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setCatDivision((prev) => (prev === 'academic' ? 'all' : 'academic'));
                setCatCategory('all');
              }}
              className={`group relative min-h-[8rem] sm:h-32 rounded-2xl overflow-hidden text-left border transition-all bg-gradient-to-br ${
                VISUAL_ASSETS.mathematicsStudy.fallbackGradient
              } ${
                catDivision === 'academic'
                  ? 'ring-2 ring-[#6D28D9] border-[#6D28D9]'
                  : 'border-[#6D28D9]/20 hover:border-[#6D28D9]/50'
              }`}
            >
              <img
                src={VISUAL_ASSETS.mathematicsStudy.src}
                alt={VISUAL_ASSETS.mathematicsStudy.alt}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#172033]/92 via-[#4C1D95]/75 to-transparent" />
              <div className="absolute inset-0 p-4 sm:p-5 flex flex-col justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#DDD6FE]">
                  Academic Subjects &amp; Core STEM
                </span>
                <div>
                  <p className="text-lg font-bold text-white tabular-nums">
                    {academicCoursesCount} Active Courses
                  </p>
                  <p className="text-xs text-slate-300">
                    {catDivision === 'academic' ? 'Filtered · Click to show all' : 'Mathematics, Sciences, Humanities & Electives'}
                  </p>
                </div>
              </div>
            </button>
          </div>
          {/* Filters & Grade Eligibility Simulator */}
          <div className={`${CARD_CLASS} p-4 space-y-3`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
              <div className="lg:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  placeholder="Search courses by title, code, or skill..."
                  className={`${FILTER_INPUT_CLASS} pl-9`}
                />
              </div>
              <div className="lg:col-span-2">
                <select
                  value={catDivision}
                  onChange={(e) => {
                    setCatDivision(e.target.value as 'all' | CourseDivision);
                    setCatCategory('all');
                  }}
                  aria-label="Filter by division"
                  className={FILTER_INPUT_CLASS}
                >
                  <option value="all">All Divisions</option>
                  <option value="technology">Technology &amp; Digital Skills</option>
                  <option value="academic">Academic Subjects</option>
                </select>
              </div>
              <div className="lg:col-span-3">
                <select
                  value={catCategory}
                  onChange={(e) => setCatCategory(e.target.value)}
                  aria-label="Filter by category"
                  className={FILTER_INPUT_CLASS}
                >
                  <option value="all">All Categories</option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-3 flex items-center lg:justify-end gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer min-h-[40px] sm:min-h-0">
                  <input
                    type="checkbox"
                    checked={showInactiveCourses}
                    onChange={(e) => setShowInactiveCourses(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Show deactivated</span>
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 text-xs w-full sm:w-auto">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Check Eligibility For:
                </span>
                <select
                  value={simLevel}
                  onChange={(e) => setSimLevel(e.target.value)}
                  className="w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] text-base sm:text-xs bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {ALL_ENROLLMENT_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <select
                  value={simFramework}
                  onChange={(e) => setSimFramework(e.target.value as CurriculumFrameworkId)}
                  className="w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] text-base sm:text-xs bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-700 rounded-lg"
                >
                  {Object.values(CURRICULUM_FRAMEWORKS).map((fw) => (
                    <option key={fw.id} value={fw.id}>
                      {fw.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
              {!isOwner && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Course catalogue editing is managed by Platform Owners. Teachers can enroll students and build templates.
                </span>
              )}
            </div>
          </div>

          {/* Courses Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredCourses.map((course) => {
              const eligibility = isCourseAvailableForEnrollment(course, simLevel, simFramework);
              const tplCount = templates.filter(
                (t) => t.courseId === course.id && t.status === 'active'
              ).length;
              const enrCount = enrollments.filter(
                (e) => e.courseId === course.id && e.status === EnrollmentStatus.ACTIVE
              ).length;
              const asset = getCourseCategoryAsset(course.division, course.category);

              return (
                <div
                  key={course.id}
                  className={`${ELEVATED_CARD_CLASS} overflow-hidden flex flex-col justify-between ${
                    !course.isActive ? 'opacity-65' : ''
                  }`}
                >
                  <div>
                    <div
                      className={`relative h-32 overflow-hidden bg-gradient-to-br ${asset.fallbackGradient}`}
                    >
                      <img
                        src={asset.src}
                        alt={asset.alt}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/90 via-[#172033]/35 to-transparent" />
                      <div className="absolute top-3 right-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-md ${
                            eligibility.available
                              ? 'bg-emerald-500/90 text-white'
                              : 'bg-[#172033]/85 text-amber-200 border border-amber-400/30'
                          }`}
                          title={eligibility.reason}
                        >
                          {eligibility.available
                            ? `Eligible · ${getGradeDisplayLabel(simLevel, simFramework)}`
                            : 'Restricted'}
                        </span>
                      </div>
                      <div className="absolute bottom-2.5 left-4 right-4 flex items-center justify-between gap-2 text-xs text-white">
                        <span className="font-mono font-semibold tracking-wide">
                          {course.code}
                        </span>
                        <span className="font-medium text-slate-200">
                          {course.division === 'technology' ? 'Technology' : 'Academic'}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-2.5">
                      <div>
                        <h3 className="text-base font-bold text-[#172033] dark:text-white leading-snug">
                          {course.title}
                        </h3>
                        <p className="text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] mt-0.5">
                          {course.category}
                        </p>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                        {course.description}
                      </p>

                      {!eligibility.available && eligibility.reason && (
                        <p className="text-[11px] text-[#EA580C] dark:text-[#FDBA74]">
                          {eligibility.reason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{tplCount} templates</span>
                      <span>{enrCount} active</span>
                      <span>
                        {(
                          course.availableDurationMonths ?? DEFAULT_DURATION_MONTH_OPTIONS
                        ).join('/')}
                        m · {course.recommendedSessionsPerWeek ?? 2}x/wk
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {course.isActive ? (
                        <button
                          type="button"
                          onClick={() => openQuickEnrollModal(course)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[38px] text-xs font-semibold text-white bg-[#6D28D9] hover:bg-[#5B21B6] rounded-xl transition-colors whitespace-nowrap shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Enroll Student
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">Deactivated</span>
                      )}

                      {isOwner && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditCourseModal(course)}
                            className={`${ICON_BTN_MOBILE_CLASS} text-slate-600 dark:text-slate-300 hover:bg-[#F3E8FF]/60 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700`}
                            title="Edit course"
                            aria-label={`Edit ${course.title}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleCourseActive(course)}
                            className="px-2.5 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] text-[11px] font-semibold text-slate-700 dark:text-slate-200 bg-[#F8F7FC] dark:bg-slate-800 hover:bg-[#F3E8FF]/70 rounded-lg border border-slate-200/80 dark:border-slate-700"
                          >
                            {course.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CURRICULUM TEMPLATES */}
      {subTab === 'templates' && (
        <div className="space-y-4">
          <div className={`${CARD_CLASS} p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 flex-1 min-w-0">
              <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={tplSearch}
                  onChange={(e) => setTplSearch(e.target.value)}
                  placeholder="Search templates by course, grade, or category..."
                  className={`${FILTER_INPUT_CLASS} pl-9`}
                />
              </div>
              <select
                value={tplDivision}
                onChange={(e) => setTplDivision(e.target.value as 'all' | CourseDivision)}
                className={`${FILTER_INPUT_CLASS} w-full sm:w-auto`}
              >
                <option value="all">All Divisions</option>
                <option value="technology">Technology</option>
                <option value="academic">Academic</option>
              </select>
              <select
                value={tplStatusFilter}
                onChange={(e) =>
                  setTplStatusFilter(e.target.value as 'active' | 'archived' | 'all')
                }
                className={`${FILTER_INPUT_CLASS} w-full sm:w-auto`}
              >
                <option value="active">Active Templates</option>
                <option value="archived">Archived</option>
                <option value="all">All Statuses</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => openCreateTemplateModal()}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto justify-center`}
            >
              <Plus className="w-3.5 h-3.5" />
              Create Template
            </button>
          </div>

          <div className={`${CARD_CLASS} divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden`}>
            {filteredTemplates.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No curriculum templates match your filters.
              </div>
            ) : (
              filteredTemplates.map((tpl) => {
                const expanded = expandedTplId === tpl.id;
                const canEdit = isOwner || tpl.createdByUid === staffUid;
                return (
                  <div key={tpl.id} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            {tpl.courseTitle} — {tpl.gradeOrLevel}
                          </h3>
                          <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                            {tpl.frameworkId === 'universal'
                              ? 'Universal Competency'
                              : CURRICULUM_FRAMEWORKS[tpl.frameworkId]?.shortLabel ??
                                tpl.frameworkId}
                          </span>
                          <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            v{tpl.version} · {tpl.topics.length} weeks
                          </span>
                          {tpl.status === 'archived' && (
                            <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                              Archived
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {tpl.category} · {tpl.termOrDuration}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedTplId(expanded ? null : tpl.id)}
                          className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg"
                        >
                          {expanded ? (
                            <>
                              Hide Scheme <ChevronUp className="w-3.5 h-3.5" />
                            </>
                          ) : (
                            <>
                              Inspect Scheme <ChevronDown className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => openCreateTemplateModal({ duplicateFrom: tpl })}
                          className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 rounded-lg"
                        >
                          Duplicate
                        </button>
                        {canEdit && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditTemplateModal(tpl)}
                              className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleTemplateArchive(tpl)}
                              className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              {tpl.status === 'active' ? 'Archive' : 'Restore'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {expanded && (
                      <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/90 dark:bg-[#0E1629] border border-slate-200/80 dark:border-slate-800 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          <div>
                            <p className="font-semibold text-slate-700 dark:text-slate-200">
                              Learning Objectives
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                              {tpl.learningObjectives || '—'}
                            </p>
                          </div>
                          <div>
                            <p className="font-semibold text-slate-700 dark:text-slate-200">
                              Expected Outcomes
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                              {tpl.expectedOutcomes || '—'}
                            </p>
                          </div>
                        </div>
                        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
                          {tpl.topics.map((topic) => (
                            <div key={topic.topicId} className="py-2.5 space-y-1 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300">
                                  Week {topic.weekNumber} ({topic.termLabel})
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {topic.title}
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  [{topic.moduleTitle}]
                                </span>
                              </div>
                              {topic.subtopics.length > 0 && (
                                <p className="text-slate-600 dark:text-slate-300">
                                  Subtopics: {topic.subtopics.join(' · ')}
                                </p>
                              )}
                              <p className="text-slate-500 dark:text-slate-400">
                                Activity: {topic.practicalActivities || '—'} · Homework:{' '}
                                {topic.homework || '—'} · Assessment: {topic.assessmentTasks || '—'}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: ENROLLMENTS & SCHEMES */}
      {subTab === 'enrollments' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className={`${CARD_CLASS} p-3.5 sm:p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total Enrollments</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {enrollments.length}
              </p>
            </div>
            <div className={`${CARD_CLASS} p-3.5 sm:p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Active Courses</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">
                {enrollments.filter((e) => e.status === EnrollmentStatus.ACTIVE).length}
              </p>
            </div>
            <div className={`${CARD_CLASS} p-3.5 sm:p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Needs Template</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-300 mt-1">
                {missingTemplateEnrollments.length}
              </p>
            </div>
            <div className={`${CARD_CLASS} p-3.5 sm:p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Grade Change Reviews</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-300 mt-1">
                {pendingGradeReviewEnrollments.length}
              </p>
            </div>
          </div>

          <div className={`${CARD_CLASS} p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3`}>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 flex-1 min-w-0">
              <div className="relative w-full sm:flex-1 sm:min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={enrSearch}
                  onChange={(e) => setEnrSearch(e.target.value)}
                  placeholder="Search by student, course, or grade..."
                  className={`${FILTER_INPUT_CLASS} pl-9`}
                />
              </div>
              <select
                value={enrStatusFilter}
                onChange={(e) => setEnrStatusFilter(e.target.value as 'all' | EnrollmentStatus)}
                className={`${FILTER_INPUT_CLASS} w-full sm:w-auto`}
              >
                <option value="all">All Statuses</option>
                <option value={EnrollmentStatus.ACTIVE}>Active</option>
                <option value={EnrollmentStatus.PAUSED}>Paused</option>
                <option value={EnrollmentStatus.COMPLETED}>Completed</option>
                <option value={EnrollmentStatus.ARCHIVED}>Archived</option>
              </select>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer min-h-[40px] sm:min-h-0">
                <input
                  type="checkbox"
                  checked={enrAttentionOnly}
                  onChange={(e) => setEnrAttentionOnly(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600"
                />
                <span>Attention required only</span>
              </label>
            </div>
          </div>

          <div className={`${CARD_CLASS} divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden`}>
            {filteredEnrollments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No student course enrollments match your filters yet. Enroll students from the Course Catalogue or inside a student&apos;s profile.
              </div>
            ) : (
              filteredEnrollments.map((enr) => (
                <div
                  key={enr.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStudent(enr.studentId)}
                        className="text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 text-left"
                      >
                        {enr.studentName}
                      </button>
                      <span className="text-slate-400">·</span>
                      <span className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                        {enr.courseTitle}
                      </span>
                      <span className="px-2 py-0.5 text-[11px] font-semibold capitalize rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {enr.status}
                      </span>
                      {enr.needsTemplateAttention && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                          Needs Template
                        </span>
                      )}
                      {enr.reviewPendingGradeChange && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-blue-100 dark:bg-blue-500/20 text-blue-800 dark:text-blue-300">
                          Grade Change Review
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {getGradeDisplayLabel(enr.gradeOrLevel, enr.frameworkId)} ·{' '}
                      {CURRICULUM_FRAMEWORKS[enr.frameworkId]?.shortLabel} · Enrolled{' '}
                      <span className="font-mono">{enr.enrolledDateIso}</span>
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 shrink-0 w-full sm:w-auto">
                    <div className="w-full sm:w-28 text-left sm:text-right">
                      <p className="text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-100">
                        {enr.completedTopicsCount}/{enr.totalTopicsCount} ({enr.progressPercent}%)
                      </p>
                      <div className="h-1.5 mt-1 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#6D28D9] to-[#F97316]"
                          style={{ width: `${enr.progressPercent}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {enr.needsTemplateAttention && (
                        <button
                          type="button"
                          onClick={() => openCreateTemplateModal({ enrollment: enr })}
                          className="inline-flex items-center gap-1 px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Create Template
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenStudent(enr.studentId)}
                        className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/20 hover:bg-[#F3E8FF] rounded-lg whitespace-nowrap shrink-0"
                      >
                        Manage Scheme
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 4: CURRICULUM PROGRESS */}
      {subTab === 'progress' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className={`${CARD_CLASS} p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Active Schemes</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {curricula.filter((c) => c.status === 'active').length}
              </p>
            </div>
            <div className={`${CARD_CLASS} p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Average Mastery</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-300 mt-1">
                {avgProgressPercent}%
              </p>
            </div>
            <div className={`${CARD_CLASS} p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Accelerated Pace</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">
                {curricula.filter((c) => c.paceStatus === 'accelerated').length}
              </p>
            </div>
            <div className={`${CARD_CLASS} p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Needs Reinforcement</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-300 mt-1">
                {curricula.filter((c) => c.paceStatus === 'needs_reinforcement').length}
              </p>
            </div>
          </div>

          <div className={`${CARD_CLASS} divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden`}>
            {curricula.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No student schemes of work created yet. Enroll students in courses to track weekly curriculum progress.
              </div>
            ) : (
              curricula.map((cur) => (
                <div
                  key={cur.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenStudent(cur.studentId)}
                        className="text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 text-left"
                      >
                        {cur.studentName}
                      </button>
                      <span className="text-slate-400">·</span>
                      <span className="text-sm font-semibold text-teal-700 dark:text-teal-300">
                        {cur.courseTitle}
                      </span>
                      <span className="px-2 py-0.5 text-[11px] font-semibold capitalize rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                        {cur.paceStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {getGradeDisplayLabel(cur.gradeOrLevel, cur.frameworkId)} · {cur.termOrDuration}
                      {cur.startDateIso && cur.expectedCompletionDateIso
                        ? ` · ${cur.startDateIso} -> ${cur.expectedCompletionDateIso}`
                        : ''}
                      {cur.plannedProgressPercent !== undefined
                        ? ` · Planned: ${cur.plannedProgressPercent}% vs Actual: ${cur.progressPercent}%`
                        : ''}
                      {cur.paceAdjustmentNotes ? ` · Note: ${cur.paceAdjustmentNotes}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 shrink-0 w-full sm:w-auto">
                    <div className="w-full sm:w-36">
                      <div className="flex justify-between text-xs font-mono tabular-nums mb-1">
                        <span>
                          {cur.completedTopicsCount}/{cur.totalTopicsCount}
                        </span>
                        <span className="font-semibold">{cur.progressPercent}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#6D28D9] to-[#F97316]"
                          style={{ width: `${cur.progressPercent}%` }}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenStudent(cur.studentId)}
                      className="w-full sm:w-auto px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-[#6D28D9] dark:text-[#C4B5FD] bg-[#F3E8FF]/70 dark:bg-[#6D28D9]/20 hover:bg-[#F3E8FF] rounded-lg whitespace-nowrap shrink-0"
                    >
                      Open Topics
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 5: MIGRATION & AUDIT (ADMIN/OWNER ONLY) */}
      {subTab === 'migration' && canRunMigration && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className={`${CARD_CLASS} p-3.5 sm:p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Active Students Audited</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {migrationAnalysis.totalActiveStudentsChecked}
              </p>
            </div>
            <div className={`${CARD_CLASS} p-3.5 sm:p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Already Migrated</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">
                {migrationAnalysis.alreadyMigratedCount}
              </p>
            </div>
            <div className={`${CARD_CLASS} p-3.5 sm:p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Safe Auto-Ready</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#6D28D9] dark:text-[#C4B5FD] mt-1">
                {migrationAnalysis.autoReady.length}
              </p>
            </div>
            <div className={`${CARD_CLASS} p-3.5 sm:p-4`}>
              <p className="text-xs text-slate-500 dark:text-slate-400">Needs Admin Confirmation</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-300 mt-1">
                {migrationAnalysis.needsConfirmation.length}
              </p>
            </div>
          </div>

          <div className={`${CARD_CLASS} p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4`}>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Idempotent Individual Curriculum Migration
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Records with verified course, template, duration, and start date can be migrated automatically while preserving completed topics and historical class documentation. Incomplete or legacy records never invent missing dates and require confirmation below.
              </p>
            </div>
            <button
              type="button"
              disabled={runningMigration || migrationAnalysis.autoReady.length === 0}
              onClick={() => void handleRunAutoMigration()}
              className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto justify-center shrink-0`}
            >
              <RefreshCw className={`w-4 h-4 ${runningMigration ? 'animate-spin' : ''}`} />
              {runningMigration
                ? 'Migrating...'
                : `Run Safe Auto-Migration (${migrationAnalysis.autoReady.length})`}
            </button>
          </div>

          {migrationAnalysis.autoReady.length > 0 && (
            <div className={`${CARD_CLASS} divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden`}>
              <div className="px-4 sm:px-5 py-3 bg-slate-50/70 dark:bg-[#0E1629]">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Ready for Automatic Dated Curriculum Generation ({migrationAnalysis.autoReady.length})
                </h3>
              </div>
              {migrationAnalysis.autoReady.map((item) => (
                <div key={item.enrollment.id} className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {item.student.fullName} · {item.enrollment.courseTitle}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      Start: <span className="font-mono">{item.startDateIso}</span> · Duration:{' '}
                      {item.durationMonths} months · Historical matches:{' '}
                      {item.matchedTopicIds.length} topic(s) / {item.matchedHistoricalRecords.length} record(s)
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold">
                    Verified Ready
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Explicit Admin Confirmation Queue */}
          <div className={`${CARD_CLASS} overflow-hidden`}>
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 bg-amber-50/70 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Admin Confirmation Queue ({migrationAnalysis.needsConfirmation.length})
              </div>
              <span className="text-[11px] text-amber-700 dark:text-amber-300">
                Missing durations or start dates are never guessed automatically
              </span>
            </div>

            {migrationAnalysis.needsConfirmation.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                All active students and course enrollments are fully configured or migrated.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {migrationAnalysis.needsConfirmation.map((item) => {
                  const draft = getConfirmDraft(item);
                  const courseTemplates = templates.filter(
                    (t) => t.status === 'active' && t.courseId === draft.courseId
                  );
                  const selectableTemplates =
                    courseTemplates.length > 0
                      ? courseTemplates
                      : templates.filter((t) => t.status === 'active');
                  const previewEndIso =
                    isValidIsoDate(draft.startDateIso) && draft.durationMonths >= 1
                      ? addMonthsIso(draft.startDateIso, draft.durationMonths)
                      : '';
                  const busy = confirmingMigrationId === item.id;

                  return (
                    <div key={item.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenStudent(item.student.id)}
                              className="text-sm font-bold text-slate-900 dark:text-white hover:text-[#6D28D9]"
                            >
                              {item.student.fullName}
                            </button>
                            <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300">
                              {item.kind === 'legacy_subject' ? 'Legacy Subject' : 'Incomplete Enrolment'}
                            </span>
                            {item.matchedHistoricalRecords.length > 0 && (
                              <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {item.matchedHistoricalRecords.length} historical record(s)
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                            {item.explanation}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                        <div className="lg:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Confirmed Course
                          </label>
                          <select
                            value={draft.courseId}
                            onChange={(e) => {
                              const nextCourseId = e.target.value;
                              const nextCourse = courses.find((c) => c.id === nextCourseId);
                              const cfg = getCourseDurationConfig(nextCourse);
                              const nextTpl =
                                templates.find(
                                  (t) => t.status === 'active' && t.courseId === nextCourseId
                                ) ?? templates.find((t) => t.status === 'active');
                              setConfirmDrafts((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...draft,
                                  courseId: nextCourseId,
                                  templateId: nextTpl?.id ?? '',
                                  durationMonths:
                                    item.detectedDurationMonths ?? cfg.defaultDurationMonths,
                                  sessionsPerWeek: cfg.recommendedSessionsPerWeek,
                                  hoursPerWeek: cfg.expectedHoursPerWeek,
                                },
                              }));
                            }}
                            className={FILTER_INPUT_CLASS}
                          >
                            {courses.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.title} ({c.code})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="lg:col-span-2">
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Curriculum Template
                          </label>
                          <select
                            value={draft.templateId}
                            onChange={(e) =>
                              setConfirmDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, templateId: e.target.value },
                              }))
                            }
                            className={FILTER_INPUT_CLASS}
                          >
                            <option value="">-- Select template --</option>
                            {selectableTemplates.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.courseTitle} — {t.gradeOrLevel} ({t.topics.length}w)
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Confirmed Start Date *
                          </label>
                          <input
                            type="date"
                            value={draft.startDateIso}
                            onChange={(e) =>
                              setConfirmDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, startDateIso: e.target.value },
                              }))
                            }
                            className={FILTER_INPUT_CLASS}
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Duration (Months)
                          </label>
                          <select
                            value={draft.durationMonths}
                            onChange={(e) =>
                              setConfirmDrafts((prev) => ({
                                ...prev,
                                [item.id]: {
                                  ...draft,
                                  durationMonths: Number(e.target.value) || 3,
                                },
                              }))
                            }
                            className={FILTER_INPUT_CLASS}
                          >
                            {DEFAULT_DURATION_MONTH_OPTIONS.map((m) => (
                              <option key={m} value={m}>
                                {m} Months
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                          {previewEndIso
                            ? `Expected Completion: ${previewEndIso} · ${draft.sessionsPerWeek}x/wk · ${draft.hoursPerWeek}h/wk`
                            : 'Enter confirmed Start Date above to preview Expected Completion Date'}
                        </span>
                        <button
                          type="button"
                          disabled={
                            busy ||
                            !draft.courseId ||
                            !draft.templateId ||
                            !isValidIsoDate(draft.startDateIso)
                          }
                          onClick={() => void handleConfirmMigrationItem(item)}
                          className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                        >
                          {busy ? 'Migrating...' : 'Confirm & Generate Individual Schedule'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Owner Add/Edit Course */}
      {courseModalOpen && (
        <div className={MODAL_BACKDROP_CLASS}>
          <div className={`${MODAL_PANEL_CLASS} max-w-xl p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white min-w-0">
                {editingCourse ? `Edit Course: ${editingCourse.title}` : 'Add Catalogue Course'}
              </h3>
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
                aria-label="Close modal"
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-600 shrink-0`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCourse} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Course Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={courseForm.code}
                    onChange={(e) =>
                      setCourseForm({ ...courseForm, code: e.target.value.toUpperCase() })
                    }
                    placeholder="e.g., TECH-701"
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Course Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={courseForm.title}
                    onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                    placeholder="e.g., Quantum Computing Readiness"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Division
                  </label>
                  <select
                    value={courseForm.division}
                    onChange={(e) => {
                      const div = e.target.value as CourseDivision;
                      setCourseForm({
                        ...courseForm,
                        division: div,
                        category:
                          div === 'technology'
                            ? TECH_CATEGORIES_ORDER[0]
                            : ACADEMIC_CATEGORIES[0],
                        legacySubject:
                          div === 'technology' ? Subject.TECHNOLOGY : Subject.MATHEMATICS,
                        applicableFrameworks:
                          div === 'technology' ? ['universal'] : [defaultFramework],
                      });
                    }}
                    className={INPUT_CLASS}
                  >
                    <option value="technology">Technology &amp; Digital Skills</option>
                    <option value="academic">Academic Subject</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={courseForm.category}
                    onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                    className={INPUT_CLASS}
                  >
                    {(courseForm.division === 'technology'
                      ? TECH_CATEGORIES_ORDER
                      : ACADEMIC_CATEGORIES
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Default Weeks
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={52}
                    value={courseForm.defaultDurationWeeks}
                    onChange={(e) =>
                      setCourseForm({
                        ...courseForm,
                        defaultDurationWeeks: Number(e.target.value) || 12,
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Default Duration
                  </label>
                  <select
                    value={courseForm.defaultDurationMonths}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 3;
                      const nextAvail = courseForm.availableDurationMonths.includes(val)
                        ? courseForm.availableDurationMonths
                        : [...courseForm.availableDurationMonths, val].sort((a, b) => a - b);
                      setCourseForm({
                        ...courseForm,
                        defaultDurationMonths: val,
                        availableDurationMonths: nextAvail,
                      });
                    }}
                    className={INPUT_CLASS}
                  >
                    {DEFAULT_DURATION_MONTH_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m} Months
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Recommended Sessions / Wk
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={courseForm.recommendedSessionsPerWeek}
                    onChange={(e) =>
                      setCourseForm({
                        ...courseForm,
                        recommendedSessionsPerWeek: Math.max(1, Number(e.target.value) || 2),
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Expected Hours / Wk
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    step="0.5"
                    value={courseForm.expectedHoursPerWeek}
                    onChange={(e) =>
                      setCourseForm({
                        ...courseForm,
                        expectedHoursPerWeek: Math.max(1, Number(e.target.value) || 3),
                      })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Available Learning Durations (Months)
                </span>
                <div className="flex flex-wrap gap-2">
                  {DEFAULT_DURATION_MONTH_OPTIONS.map((m) => {
                    const checked = courseForm.availableDurationMonths.includes(m);
                    return (
                      <label
                        key={m}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...courseForm.availableDurationMonths, m].sort((a, b) => a - b)
                              : courseForm.availableDurationMonths.filter((x) => x !== m);
                            setCourseForm({
                              ...courseForm,
                              availableDurationMonths: next.length > 0 ? next : [m],
                              defaultDurationMonths:
                                next.length > 0 && !next.includes(courseForm.defaultDurationMonths)
                                  ? next[0]
                                  : courseForm.defaultDurationMonths,
                            });
                          }}
                          className="rounded border-slate-300 accent-[#6D28D9]"
                        />
                        <span>{m} Months</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={courseForm.description}
                  onChange={(e) =>
                    setCourseForm({ ...courseForm, description: e.target.value })
                  }
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Eligible Grade &amp; Skill Levels *
                </span>
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-2 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800">
                  {ALL_ENROLLMENT_LEVELS.map((lvl) => {
                    const checked = courseForm.applicableLevels.includes(lvl);
                    return (
                      <label
                        key={lvl}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...courseForm.applicableLevels, lvl]
                              : courseForm.applicableLevels.filter((x) => x !== lvl);
                            setCourseForm({ ...courseForm, applicableLevels: next });
                          }}
                          className="rounded border-slate-300 accent-[#6D28D9]"
                        />
                        <span>{lvl}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCourseModalOpen(false)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCourse}
                  className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  {savingCourse ? 'Saving...' : editingCourse ? 'Save Course' : 'Add Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Quick Enroll Student */}
      {enrollTargetCourse && (
        <div className={MODAL_BACKDROP_CLASS}>
          <div className={`${MODAL_PANEL_CLASS} max-w-md p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Enroll Student in {enrollTargetCourse.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {enrollTargetCourse.category}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEnrollTargetCourse(null)}
                aria-label="Close modal"
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-600 shrink-0`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleQuickEnrollSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Student *
                </label>
                <select
                  required
                  value={enrollStudentId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setEnrollStudentId(nextId);
                    const stu = students.find((s) => s.id === nextId);
                    if (stu) {
                      setEnrollFramework(stu.curriculumFrameworkId ?? defaultFramework);
                      if (enrollTargetCourse.division === 'academic') {
                        const inf = inferNormalizedGrade(stu.grade);
                        if (inf) setEnrollLevel(inf);
                      }
                    }
                  }}
                  className={INPUT_CLASS}
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} {s.grade ? `(${s.grade})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Grade / Skill Level
                  </label>
                  <select
                    value={enrollLevel}
                    onChange={(e) => setEnrollLevel(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {(enrollTargetCourse.division === 'technology'
                      ? [...TECH_SKILL_LEVELS, ...ACADEMIC_GRADES]
                      : ACADEMIC_GRADES
                    ).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Framework
                  </label>
                  <select
                    value={enrollFramework}
                    onChange={(e) => setEnrollFramework(e.target.value as CurriculumFrameworkId)}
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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Duration (Months)
                  </label>
                  <select
                    value={enrollDurationMonths}
                    onChange={(e) => setEnrollDurationMonths(Number(e.target.value) || 3)}
                    className={INPUT_CLASS}
                  >
                    {getCourseDurationConfig(enrollTargetCourse).availableDurationMonths.map(
                      (m) => (
                        <option key={m} value={m}>
                          {m}m
                        </option>
                      )
                    )}
                  </select>
                </div>
                <div className="sm:col-span-2">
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
                    Sess / Wk
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={14}
                    value={enrollSessionsPerWeek}
                    onChange={(e) => setEnrollSessionsPerWeek(Math.max(1, Number(e.target.value) || 2))}
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
              {isValidIsoDate(enrollStartDateIso) && (
                <p className="text-[11px] font-mono text-[#6D28D9] dark:text-[#C4B5FD]">
                  Auto-schedule preview: {enrollStartDateIso} -&gt;{' '}
                  {addMonthsIso(enrollStartDateIso, enrollDurationMonths)} ({enrollDurationMonths}{' '}
                  months · {enrollHoursPerWeek} hrs/wk)
                </p>
              )}
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEnrollTargetCourse(null)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enrolling}
                  className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  {enrolling ? 'Enrolling...' : 'Enroll & Assign Scheme'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Curriculum Template */}
      {tplModalOpen && (
        <div className={MODAL_BACKDROP_CLASS}>
          <div className={`${MODAL_PANEL_CLASS} max-w-3xl p-4 sm:p-6`}>
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {editingTpl ? 'Edit Curriculum Template' : 'Create Curriculum Template'}
                </h3>
                {missingEnrollmentToAssign && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                    Will auto-assign to {missingEnrollmentToAssign.studentName}&apos;s pending enrollment once saved.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTplModalOpen(false)}
                aria-label="Close modal"
                className={`${ICON_BTN_MOBILE_CLASS} text-slate-400 hover:text-slate-600 shrink-0`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Catalogue Course *
                  </label>
                  <select
                    required
                    disabled={Boolean(editingTpl)}
                    value={tplForm.courseId}
                    onChange={(e) => setTplForm({ ...tplForm, courseId: e.target.value })}
                    className={INPUT_CLASS}
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Grade / Level *
                  </label>
                  <select
                    value={tplForm.gradeOrLevel}
                    onChange={(e) => setTplForm({ ...tplForm, gradeOrLevel: e.target.value })}
                    className={INPUT_CLASS}
                  >
                    {ALL_ENROLLMENT_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Framework Scope
                  </label>
                  <select
                    value={tplForm.frameworkId}
                    onChange={(e) =>
                      setTplForm({
                        ...tplForm,
                        frameworkId: e.target.value as CurriculumFrameworkScope,
                      })
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="universal">Universal Competency</option>
                    {Object.values(CURRICULUM_FRAMEWORKS).map((fw) => (
                      <option key={fw.id} value={fw.id}>
                        {fw.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Term / Duration *
                  </label>
                  <input
                    type="text"
                    required
                    value={tplForm.termOrDuration}
                    onChange={(e) => setTplForm({ ...tplForm, termOrDuration: e.target.value })}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Course Learning Objectives
                  </label>
                  <input
                    type="text"
                    value={tplForm.learningObjectives}
                    onChange={(e) =>
                      setTplForm({ ...tplForm, learningObjectives: e.target.value })
                    }
                    className={INPUT_CLASS}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Expected Outcomes
                </label>
                <input
                  type="text"
                  value={tplForm.expectedOutcomes}
                  onChange={(e) => setTplForm({ ...tplForm, expectedOutcomes: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Weekly Scheme Topics ({tplTopics.length} / 60)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setTplTopics((prev) => [
                        ...prev,
                        {
                          topicId: `top_${Date.now().toString(36)}_${prev.length + 1}`,
                          moduleTitle: prev[prev.length - 1]?.moduleTitle || 'Core Module',
                          weekNumber: prev.length + 1,
                          termLabel: prev[prev.length - 1]?.termLabel || 'Term 1',
                          title: '',
                          subtopicsText: '',
                          learningObjectives: '',
                          practicalActivities: '',
                          projects: '',
                          classwork: '',
                          homework: '',
                          assessmentTasks: '',
                          expectedOutcomes: '',
                          topicKind: 'lesson',
                          complexity: 'standard',
                          estimatedHours: 2,
                        },
                      ])
                    }
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    + Add Week Topic
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-3 pr-1">
                  {tplTopics.map((topic, idx) => (
                    <div
                      key={topic.topicId || idx}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200 dark:border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-mono font-semibold text-slate-500">
                          Topic #{idx + 1}
                        </span>
                        {tplTopics.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setTplTopics((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-xs text-red-600 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={topic.weekNumber}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, weekNumber: Number(e.target.value) || 1 }
                                  : row
                              )
                            )
                          }
                          placeholder="Week"
                          className={INPUT_CLASS}
                        />
                        <input
                          type="text"
                          value={topic.termLabel}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, termLabel: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Term / Phase"
                          className={INPUT_CLASS}
                        />
                        <input
                          type="text"
                          value={topic.moduleTitle}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, moduleTitle: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Module Title"
                          className={`sm:col-span-2 ${INPUT_CLASS}`}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={topic.topicKind}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, topicKind: e.target.value as CurriculumTopicKind }
                                  : row
                              )
                            )
                          }
                          className={INPUT_CLASS}
                        >
                          <option value="lesson">Lesson</option>
                          <option value="project">Practical Project</option>
                          <option value="revision">Revision</option>
                          <option value="assessment">Assessment</option>
                        </select>
                        <select
                          value={topic.complexity}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, complexity: e.target.value as TopicComplexity }
                                  : row
                              )
                            )
                          }
                          className={INPUT_CLASS}
                        >
                          <option value="foundational">Foundational</option>
                          <option value="standard">Standard</option>
                          <option value="intensive">Intensive</option>
                        </select>
                        <input
                          type="number"
                          min={0.5}
                          max={40}
                          step="0.5"
                          value={topic.estimatedHours}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, estimatedHours: Number(e.target.value) || 2 }
                                  : row
                              )
                            )
                          }
                          placeholder="Est. Hours"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          required
                          value={topic.title}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, title: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Topic Title *"
                          className={INPUT_CLASS}
                        />
                        <input
                          type="text"
                          value={topic.subtopicsText}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, subtopicsText: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Subtopics (comma-separated)"
                          className={INPUT_CLASS}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={topic.learningObjectives}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, learningObjectives: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Objectives"
                          className={INPUT_CLASS}
                        />
                        <input
                          type="text"
                          value={topic.practicalActivities}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, practicalActivities: e.target.value }
                                  : row
                              )
                            )
                          }
                          placeholder="Practical / Classwork"
                          className={INPUT_CLASS}
                        />
                        <input
                          type="text"
                          value={topic.homework}
                          onChange={(e) =>
                            setTplTopics((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, homework: e.target.value } : row
                              )
                            )
                          }
                          placeholder="Homework / Assessment"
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
                  onClick={() => setTplModalOpen(false)}
                  className={`${SECONDARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTpl}
                  className={`${PRIMARY_BTN_CLASS} w-full sm:w-auto justify-center`}
                >
                  {savingTpl ? 'Saving...' : editingTpl ? 'Update Template' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
