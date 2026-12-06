import assert from 'assert';
import {
  analyzeStudentEnrollmentsForMigration,
  applyHistoricalProgressToPlan,
  collectHistoricalRecordsForStudent,
  computeCurriculumProgressMetrics,
  generateIndividualizedCurriculumPlan,
  isCurriculumAlreadyMigrated,
  recalculateCurriculumForDurationChange,
} from '../src/lib/curriculumGenerator';
import { compileMonthlyStudentRecords } from '../src/lib/monthlyReportCompiler';
import {
  BLUEPRINT_LIMITS,
  ClassReportStatus,
  CurriculumFrameworkId,
  EnrollmentStatus,
  LessonPlanStatus,
  StudentStatus,
  Subject,
  UnderstandingLevel,
  type CatalogCourse,
  type ClassReport,
  type CurriculumTemplate,
  type LessonPlan,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
} from '../src/types/teaching';

function buildSampleCourse(): CatalogCourse {
  return {
    id: 'tech_web_dev',
    code: 'TECH-WEB-01',
    title: 'Full-Stack Web Development',
    division: 'technology',
    category: 'Programming and Software Development',
    description: 'Modern HTML, CSS, JavaScript, and React.',
    applicableLevels: ['Beginner', 'Intermediate'],
    applicableFrameworks: [CurriculumFrameworkId.INTERNATIONAL_STEM],
    defaultDurationWeeks: 26,
    legacySubject: Subject.TECHNOLOGY,
    availableDurationMonths: [3, 6, 9, 12],
    defaultDurationMonths: 6,
    recommendedSessionsPerWeek: 2,
    expectedHoursPerWeek: 3,
    isActive: true,
    isSystemCourse: true,
    visibility: 'catalog',
    sortOrder: 1,
    createdByUid: 'owner_1',
  };
}

function buildSampleTemplate(): CurriculumTemplate {
  return {
    id: 'tpl_web_dev_beg',
    courseId: 'tech_web_dev',
    courseTitle: 'Full-Stack Web Development',
    division: 'technology',
    category: 'Programming and Software Development',
    frameworkId: CurriculumFrameworkId.INTERNATIONAL_STEM,
    gradeOrLevel: 'Beginner',
    termOrDuration: '6-Month Track',
    defaultDurationMonths: 6,
    recommendedSessionsPerWeek: 2,
    expectedHoursPerWeek: 3,
    learningObjectives: 'Build semantic web pages and master interactive DOM scripting.',
    expectedOutcomes: 'Deliver responsive web applications with documented projects.',
    modules: [
      {
        moduleId: 'm1',
        title: 'Module 1: Web Foundations',
        termLabel: 'Phase 1',
        summary: 'HTML & responsive CSS layouts',
      },
      {
        moduleId: 'm2',
        title: 'Module 2: JavaScript Programming',
        termLabel: 'Phase 2',
        summary: 'DOM events & logic',
      },
    ],
    topics: [
      {
        topicId: 't_html_basics',
        moduleTitle: 'Module 1: Web Foundations',
        weekNumber: 1,
        termLabel: 'Phase 1',
        title: 'Semantic HTML & Page Structure',
        subtopics: ['Tags and elements', 'Lists and tables'],
        learningObjectives: 'Construct valid semantic HTML documents.',
        practicalActivities: 'Build a multi-section student bio page.',
        projects: '',
        classwork: 'Semantic layout exercise',
        homework: 'HTML lists practice',
        assessmentTasks: '',
        expectedOutcomes: 'Clean accessible markup.',
        topicKind: 'lesson',
        complexity: 'foundational',
      },
      {
        topicId: 't_css_layout',
        moduleTitle: 'Module 1: Web Foundations',
        weekNumber: 2,
        termLabel: 'Phase 1',
        title: 'Responsive CSS & Flexbox Grid',
        subtopics: ['Box model', 'Flexbox', 'CSS Grid', 'Media queries'],
        learningObjectives: 'Style multi-viewport layouts.',
        practicalActivities: 'Convert static layout into responsive portfolio.',
        projects: 'Portfolio Landing Page Project',
        classwork: 'Flexbox alignment lab',
        homework: 'Responsive card grid',
        assessmentTasks: 'Layout checkpoint',
        expectedOutcomes: 'Responsive design mastery.',
        topicKind: 'project',
        complexity: 'standard',
        prerequisiteTopicIds: ['t_html_basics'],
      },
      {
        topicId: 't_js_logic',
        moduleTitle: 'Module 2: JavaScript Programming',
        weekNumber: 3,
        termLabel: 'Phase 2',
        title: 'JavaScript Variables, Loops & DOM Events',
        subtopics: ['Variables & types', 'Functions', 'DOM manipulation', 'Event listeners'],
        learningObjectives: 'Add dynamic interactivity with JavaScript.',
        practicalActivities: 'Build interactive quiz engine.',
        projects: 'Interactive Quiz Web App',
        classwork: 'DOM click counter',
        homework: 'Loop drills',
        assessmentTasks: 'JavaScript logic evaluation',
        expectedOutcomes: 'Independent debugging and DOM scripting.',
        topicKind: 'lesson',
        complexity: 'intensive',
        prerequisiteTopicIds: ['t_css_layout'],
      },
    ],
    status: 'active',
    version: 1,
    visibility: 'catalog',
    createdByUid: 'owner_1',
  };
}

function buildSampleStudent(overrides: Partial<Student> = {}): Student {
  return {
    id: 'stu_1',
    teacherId: 'teacher_1',
    fullName: 'Jaceyl Wisdom',
    age: '12',
    grade: 'Year 7',
    school: 'Zeta Academy',
    subjects: [Subject.TECHNOLOGY],
    mathLevel: '',
    techLevel: 'Beginner',
    learningGoals: 'Build real web apps',
    teachingNotes: 'Hands-on learner',
    status: StudentStatus.ACTIVE,
    ...overrides,
  };
}

function runTests() {
  const course = buildSampleCourse();
  const template = buildSampleTemplate();
  const student = buildSampleStudent();

  // 1. Duration variations (3, 6, 9, 12 months), weighted distribution, cap <= 60, prerequisites
  for (const months of [3, 6, 9, 12] as const) {
    const plan = generateIndividualizedCurriculumPlan({
      course,
      template,
      durationMonths: months,
      startDateIso: '2026-01-05',
      sessionsPerWeek: 2,
      hoursPerWeek: 3,
      referenceDateIso: '2026-01-05',
    });

    assert.strictEqual(plan.durationMonths, months);
    assert.strictEqual(plan.startDateIso, '2026-01-05');
    assert.ok(plan.expectedCompletionDateIso > plan.startDateIso);
    assert.ok(plan.topics.length >= 3, `Expected expanded topics for ${months}m plan`);
    assert.ok(
      plan.topics.length <= BLUEPRINT_LIMITS.studentCurriculum.maxTopics,
      `Topics exceeded cap (${plan.topics.length})`
    );
    assert.ok(
      plan.topics.every((t) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(t.targetDateIso ?? '')),
      'Every generated topic must have a valid YYYY-MM-DD targetDateIso'
    );
    for (let i = 1; i < plan.topics.length; i++) {
      assert.ok(
        (plan.topics[i].targetDateIso ?? '') >= (plan.topics[i - 1].targetDateIso ?? ''),
        'Topics must follow chronological schedule order'
      );
    }
    assert.ok(
      plan.topics.some((t) => t.topicKind === 'assessment' || t.topicKind === 'project'),
      'Plan should include assessment or project milestones'
    );
  }

  // Verify prerequisite enforcement even when input template topics are out of order
  const unorderedTemplate: CurriculumTemplate = {
    ...template,
    topics: [...template.topics].reverse().map((t, idx) => ({ ...t, weekNumber: idx + 1 })),
  };
  const orderedPlan = generateIndividualizedCurriculumPlan({
    course,
    template: unorderedTemplate,
    durationMonths: 3,
    startDateIso: '2026-02-01',
    referenceDateIso: '2026-02-01',
  });
  const htmlIdx = orderedPlan.topics.findIndex((t) => t.title.includes('Semantic HTML'));
  const jsIdx = orderedPlan.topics.findIndex((t) => t.title.includes('JavaScript Variables'));
  assert.ok(htmlIdx >= 0 && jsIdx > htmlIdx, 'Prerequisite HTML topic must appear before JS topic');

  // 2. Non-auto-completion of overdue topics
  const sixMonthPlan = generateIndividualizedCurriculumPlan({
    course,
    template,
    durationMonths: 6,
    startDateIso: '2026-01-05',
    referenceDateIso: '2026-05-20',
  });
  assert.strictEqual(
    sixMonthPlan.completedTopicsCount,
    0,
    'Overdue scheduled topics must NEVER be auto-marked as completed'
  );
  assert.strictEqual(sixMonthPlan.progressPercent, 0);
  assert.ok(
    sixMonthPlan.plannedProgressPercent > 50,
    `Planned pace should reflect elapsed time (${sixMonthPlan.plannedProgressPercent}%)`
  );

  // 3. Duration recalculation preserves completed & in_progress items while adjusting remaining topics
  const modifiedTopics = sixMonthPlan.topics.map((t, idx) => {
    if (idx === 0) {
      return {
        ...t,
        completed: true,
        status: 'completed' as const,
        taughtDateIso: '2026-01-12',
        lessonNotes: 'Completed cleanly in class',
        assessmentScore: '92%',
      };
    }
    if (idx === 1) {
      return {
        ...t,
        completed: false,
        status: 'in_progress' as const,
        lessonNotes: 'Started guided lab',
      };
    }
    return t;
  });

  const existingCurriculum: StudentCurriculum = {
    id: 'cur_1',
    teacherId: 'teacher_1',
    studentId: student.id,
    studentName: student.fullName,
    enrollmentId: 'enr_1',
    courseId: course.id,
    courseTitle: course.title,
    division: 'technology',
    category: course.category,
    gradeOrLevel: 'Beginner',
    frameworkId: CurriculumFrameworkId.INTERNATIONAL_STEM,
    templateId: template.id,
    templateVersion: 1,
    termOrDuration: sixMonthPlan.termOrDuration,
    durationMonths: 6,
    startDateIso: sixMonthPlan.startDateIso,
    expectedCompletionDateIso: sixMonthPlan.expectedCompletionDateIso,
    sessionsPerWeek: 2,
    hoursPerWeek: 3,
    learningObjectives: template.learningObjectives,
    expectedOutcomes: template.expectedOutcomes,
    paceStatus: 'on_track',
    customizedManually: false,
    status: 'active',
    modules: sixMonthPlan.modules,
    topics: modifiedTopics,
    completedTopicsCount: 1,
    totalTopicsCount: modifiedTopics.length,
    progressPercent: Math.round((1 / modifiedTopics.length) * 100),
    plannedProgressPercent: sixMonthPlan.plannedProgressPercent,
  };

  const extendedPlan = recalculateCurriculumForDurationChange({
    curriculum: existingCurriculum,
    newDurationMonths: 9,
    newSessionsPerWeek: 3,
    newHoursPerWeek: 4.5,
    referenceDateIso: '2026-03-01',
  });

  assert.strictEqual(extendedPlan.durationMonths, 9);
  assert.strictEqual(extendedPlan.topics[0].completed, true);
  assert.strictEqual(extendedPlan.topics[0].taughtDateIso, '2026-01-12');
  assert.strictEqual(extendedPlan.topics[0].assessmentScore, '92%');
  assert.strictEqual(extendedPlan.topics[1].status, 'in_progress');
  assert.strictEqual(extendedPlan.topics[1].lessonNotes, 'Started guided lab');
  assert.ok(
    extendedPlan.expectedCompletionDateIso > existingCurriculum.expectedCompletionDateIso!,
    'Extending from 6 to 9 months should extend expectedCompletionDateIso'
  );
  assert.strictEqual(
    extendedPlan.topics.filter((t) => t.completed).length,
    1,
    'Only originally completed topic stays completed'
  );

  // 4. Migration analysis, historical progress mapping, idempotency, and non-invention of missing fields
  const completeEnrollment: StudentEnrollment = {
    id: 'enr_1',
    teacherId: 'teacher_1',
    studentId: student.id,
    studentName: student.fullName,
    courseId: course.id,
    courseTitle: course.title,
    division: 'technology',
    category: course.category,
    frameworkId: CurriculumFrameworkId.INTERNATIONAL_STEM,
    gradeOrLevel: 'Beginner',
    hasMatchingTemplate: true,
    needsTemplateAttention: false,
    status: EnrollmentStatus.ACTIVE,
    enrolledDateIso: '2026-01-05',
    startDateIso: '2026-01-05',
    expectedCompletionDateIso: '2026-07-04',
    durationMonths: 6,
    curriculumId: 'cur_1',
    completedTopicsCount: 1,
    totalTopicsCount: modifiedTopics.length,
    progressPercent: Math.round((1 / modifiedTopics.length) * 100),
    customizedManually: false,
  };

  assert.strictEqual(isCurriculumAlreadyMigrated(completeEnrollment, existingCurriculum), true);

  const readyStudent = buildSampleStudent({ id: 'stu_ready', fullName: 'Ready Learner' });
  const readyEnrollment: StudentEnrollment = {
    id: 'enr_ready',
    teacherId: 'teacher_1',
    studentId: readyStudent.id,
    studentName: readyStudent.fullName,
    courseId: course.id,
    courseTitle: course.title,
    division: 'technology',
    category: course.category,
    frameworkId: CurriculumFrameworkId.INTERNATIONAL_STEM,
    gradeOrLevel: 'Beginner',
    hasMatchingTemplate: true,
    needsTemplateAttention: false,
    status: EnrollmentStatus.ACTIVE,
    enrolledDateIso: '2026-02-02',
    startDateIso: '2026-02-02',
    durationMonths: 6,
    completedTopicsCount: 0,
    totalTopicsCount: 0,
    progressPercent: 0,
    customizedManually: false,
  };

  const incompleteStudent = buildSampleStudent({
    id: 'stu_incomplete',
    fullName: 'Missing Duration Learner',
    subjects: [],
  });
  const incompleteEnrollment: StudentEnrollment = {
    id: 'enr_incomplete',
    teacherId: 'teacher_1',
    studentId: incompleteStudent.id,
    studentName: incompleteStudent.fullName,
    courseId: course.id,
    courseTitle: course.title,
    division: 'technology',
    category: course.category,
    frameworkId: CurriculumFrameworkId.INTERNATIONAL_STEM,
    gradeOrLevel: 'Beginner',
    hasMatchingTemplate: true,
    needsTemplateAttention: false,
    status: EnrollmentStatus.ACTIVE,
    enrolledDateIso: '',
    completedTopicsCount: 0,
    totalTopicsCount: 0,
    progressPercent: 0,
    customizedManually: false,
  };

  const legacyStudent = buildSampleStudent({
    id: 'stu_legacy',
    fullName: 'Legacy Math Learner',
    subjects: [Subject.MATHEMATICS],
  });

  const historicalClassReport: ClassReport = {
    id: 'cr_hist_1',
    teacherId: 'teacher_1',
    studentId: readyStudent.id,
    studentName: readyStudent.fullName,
    subject: Subject.TECHNOLOGY,
    topic: 'Semantic HTML & Page Structure',
    sessionDate: '2026-02-09',
    durationMinutes: 60,
    understandingLevel: UnderstandingLevel.STRONG,
    notes: 'Built clean HTML page',
    progressNotes: 'Good start',
    status: ClassReportStatus.COMPLETED,
  };

  const analysis = analyzeStudentEnrollmentsForMigration({
    students: [student, readyStudent, incompleteStudent, legacyStudent],
    enrollments: [completeEnrollment, readyEnrollment, incompleteEnrollment],
    curricula: [existingCurriculum],
    courses: [course],
    templates: [template],
    classReports: [historicalClassReport],
    lessonPlans: [],
    homework: [],
    findTemplate: (_tpls, courseId) => ({
      template: courseId === template.courseId ? template : null,
    }),
  });

  assert.strictEqual(analysis.alreadyMigratedCount, 1);
  assert.strictEqual(analysis.autoReady.length, 1);
  assert.strictEqual(analysis.autoReady[0].enrollment.id, 'enr_ready');
  assert.ok(
    analysis.needsConfirmation.some((n) => n.enrollment?.id === 'enr_incomplete'),
    'Enrollment missing duration/startDate must require Admin confirmation'
  );
  assert.ok(
    analysis.needsConfirmation.some(
      (n) => n.kind === 'legacy_subject' && n.student.id === 'stu_legacy'
    ),
    'Legacy student without course enrollment must require Admin confirmation'
  );

  const autoPlan = generateIndividualizedCurriculumPlan({
    course,
    template,
    durationMonths: 6,
    startDateIso: '2026-02-02',
    referenceDateIso: '2026-03-15',
  });
  const historyRecords = collectHistoricalRecordsForStudent({
    studentId: readyStudent.id,
    subjectHint: Subject.TECHNOLOGY,
    classReports: [historicalClassReport],
    lessonPlans: [],
    homework: [],
  });
  const withHistory = applyHistoricalProgressToPlan(autoPlan, historyRecords, '2026-03-15');
  assert.ok(
    withHistory.completedTopicsCount >= 1,
    'Historical class report matching a topic should preserve progress during migration'
  );
  assert.ok(
    withHistory.completedTopicsCount < withHistory.totalTopicsCount,
    'Unmatched topics must remain uncompleted'
  );

  // 5. Monthly Report Compiler Curriculum Alignment Check (never counts uncompleted scheduled topics as done)
  const uncompletedPlanLesson: LessonPlan = {
    id: 'lp_1',
    teacherId: 'teacher_1',
    studentId: student.id,
    studentName: student.fullName,
    subject: Subject.TECHNOLOGY,
    topic: 'Upcoming Scheduled Plan',
    scheduledDate: '2026-01-25',
    durationMinutes: 60,
    learningObjectives: 'Learn layout',
    activities: 'Guided layout practice',
    expectedOutcomes: 'Page layout',
    status: LessonPlanStatus.SCHEDULED,
  };

  const janCompiled = compileMonthlyStudentRecords({
    student,
    year: 2026,
    month: 1,
    classReports: [
      {
        ...historicalClassReport,
        id: 'cr_jan_1',
        studentId: student.id,
        studentName: student.fullName,
        sessionDate: '2026-01-12',
      },
    ],
    approvedAiReports: [],
    lessonPlans: [uncompletedPlanLesson],
    homework: [],
    enrollments: [completeEnrollment],
    curricula: [existingCurriculum],
    referenceDate: '2026-05-01',
  });

  assert.strictEqual(janCompiled.curriculumComparison.activeCurriculaCount, 1);
  assert.strictEqual(janCompiled.curriculumComparison.courses[0].completedTopicsInMonth.length, 1);
  assert.ok(
    janCompiled.curriculumComparison.overallOverdueOrUncompletedCount >= 1,
    'Uncompleted scheduled curriculum topics must be tracked separately as uncompleted, never completed'
  );
  assert.ok(
    janCompiled.curriculumComparisonSummary.includes('Full-Stack Web Development'),
    'Summary should include individualized curriculum course title and comparison metrics'
  );

  const emptyMetrics = computeCurriculumProgressMetrics([], '2026-05-01');
  assert.strictEqual(emptyMetrics.progressPercent, 0);
  assert.strictEqual(emptyMetrics.plannedProgressPercent, 0);

  console.log('ALL_CURRICULUM_AUTOMATION_TESTS_PASSED');
}

runTests();
