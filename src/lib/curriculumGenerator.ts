import {
  BLUEPRINT_LIMITS,
  EnrollmentStatus,
  localTodayIso as todayIsoDate,
  StudentStatus,
  Subject,
  type CatalogCourse,
  type ClassReport,
  type CurriculumModuleSummary,
  type CurriculumTemplate,
  type CurriculumTopic,
  type CurriculumTopicKind,
  type Homework,
  type LessonPlan,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
  type StudentTopicProgress,
  type TopicComplexity,
  type TopicProgressStatus,
} from '../types/teaching';
import { getCourseDurationConfig } from './courseCatalogueData';

export interface GenerateCurriculumPlanInput {
  course?: CatalogCourse | null;
  template: CurriculumTemplate;
  durationMonths: number;
  startDateIso: string;
  sessionsPerWeek?: number;
  hoursPerWeek?: number;
  preservedTopics?: StudentTopicProgress[];
  referenceDateIso?: string;
}

export interface GeneratedCurriculumPlanOutput {
  durationMonths: number;
  startDateIso: string;
  expectedCompletionDateIso: string;
  sessionsPerWeek: number;
  hoursPerWeek: number;
  termOrDuration: string;
  modules: CurriculumModuleSummary[];
  topics: StudentTopicProgress[];
  completedTopicsCount: number;
  totalTopicsCount: number;
  progressPercent: number;
  plannedProgressPercent: number;
  status: 'active' | 'completed';
}

export interface HistoricalMatchRecord {
  dateIso: string;
  topic: string;
  notes?: string;
  understandingLevel?: StudentTopicProgress['understandingLevel'];
  source: 'class_report' | 'lesson_plan' | 'homework';
}

export interface AutoReadyMigrationItem {
  kind: 'existing_enrollment';
  student: Student;
  enrollment: StudentEnrollment;
  existingCurriculum?: StudentCurriculum;
  template: CurriculumTemplate;
  course?: CatalogCourse;
  startDateIso: string;
  durationMonths: number;
  sessionsPerWeek: number;
  hoursPerWeek: number;
  matchedHistoricalRecords: HistoricalMatchRecord[];
  matchedTopicIds: string[];
}

export type ConfirmationGapReason =
  | 'missing_duration'
  | 'missing_start_date'
  | 'missing_template'
  | 'legacy_subject_without_enrollment';

export interface NeedsConfirmationMigrationItem {
  id: string;
  kind: 'existing_enrollment' | 'legacy_subject';
  student: Student;
  enrollment?: StudentEnrollment;
  existingCurriculum?: StudentCurriculum;
  suggestedCourse?: CatalogCourse;
  suggestedTemplate?: CurriculumTemplate;
  inferredSubject?: Subject;
  detectedStartDateIso: string;
  detectedDurationMonths?: number;
  reasons: ConfirmationGapReason[];
  explanation: string;
  matchedHistoricalRecords: HistoricalMatchRecord[];
}

export interface MigrationAnalysisResult {
  alreadyMigratedCount: number;
  alreadyMigratedIds: string[];
  autoReady: AutoReadyMigrationItem[];
  needsConfirmation: NeedsConfirmationMigrationItem[];
  totalActiveStudentsChecked: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function isValidIsoDate(val?: string | null): val is string {
  return typeof val === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(val.trim());
}

export function parseIsoDateUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => Number(n));
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

export function formatDateUtcIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(startIso: string, deltaDays: number): string {
  const dt = parseIsoDateUtc(startIso);
  dt.setUTCDate(dt.getUTCDate() + Math.round(deltaDays));
  return formatDateUtcIso(dt);
}

export function addMonthsIso(startIso: string, months: number): string {
  const [y, m, d] = startIso.split('-').map((n) => Number(n));
  const safeMonths = Math.max(1, Math.round(months));
  const zeroBasedTargetMonth = (m - 1) + safeMonths;
  const targetYear = y + Math.floor(zeroBasedTargetMonth / 12);
  const targetMonth = zeroBasedTargetMonth % 12;
  const maxDayInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDayInTargetMonth);
  const end = new Date(Date.UTC(targetYear, targetMonth, clampedDay));
  // Expected completion lands inclusively at the end of the final week inside the N-month window
  end.setUTCDate(end.getUTCDate() - 1);
  return formatDateUtcIso(end);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDateUtc(fromIso).getTime();
  const b = parseIsoDateUtc(toIso).getTime();
  return Math.round((b - a) / 86400000);
}

export function weeksForDurationMonths(months: number): number {
  const m = clamp(Math.round(months), 1, 36);
  if (m === 3) return 12;
  if (m === 6) return 26;
  if (m === 9) return 39;
  if (m === 12) return 52;
  return Math.max(4, Math.min(156, Math.round(m * 4.333)));
}

export function normalizeTopicText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function inferTopicKind(topic: CurriculumTopic): CurriculumTopicKind {
  if (topic.topicKind) return topic.topicKind;
  const combined = `${topic.title} ${topic.projects ?? ''} ${topic.assessmentTasks ?? ''}`.toLowerCase();
  if (/capstone|final exam|final demo|mock paper|assessment checkpoint|mid-term/.test(combined)) {
    return /project|capstone|portfolio|demo/.test(combined) ? 'project' : 'assessment';
  }
  if (/revision|review|consolidation|remedial/.test(combined)) {
    return 'revision';
  }
  if (
    (topic.projects && topic.projects.trim().length > 0 && /project|build|capstone|design/.test(topic.title.toLowerCase())) ||
    /mini-project|capstone/.test(topic.title.toLowerCase())
  ) {
    return 'project';
  }
  return 'lesson';
}

export function inferTopicComplexity(topic: CurriculumTopic): TopicComplexity {
  if (topic.complexity) return topic.complexity;
  const combined = `${topic.title} ${topic.learningObjectives ?? ''}`.toLowerCase();
  if (
    /capstone|architecture|simultaneous|calculus|integration|differentiation|penetration|algorithms|full-stack|matrices|autonomy|theorem/.test(
      combined
    ) ||
    (topic.subtopics?.length ?? 0) >= 4
  ) {
    return 'intensive';
  }
  if (
    /introduction|introductory|basics|fundamentals|safety|setup|getting started|overview/.test(
      combined
    ) &&
    (topic.subtopics?.length ?? 0) <= 2
  ) {
    return 'foundational';
  }
  return 'standard';
}

export function computeTopicPedagogicalWeight(
  topic: CurriculumTopic,
  sessionsPerWeek: number,
  hoursPerWeek: number
): number {
  const kind = inferTopicKind(topic);
  const complexity = inferTopicComplexity(topic);

  const complexityFactor =
    complexity === 'intensive' ? 1.55 : complexity === 'foundational' ? 0.85 : 1.1;

  const kindFactor =
    kind === 'project' ? 1.4 : kind === 'assessment' ? 1.15 : kind === 'revision' ? 0.9 : 1.0;

  const subtopicBoost = 1 + Math.min(4, topic.subtopics?.length ?? 0) * 0.08;
  const weeklyHoursIntensity = Math.max(1, hoursPerWeek / Math.max(1, sessionsPerWeek));
  // Lower weekly study intensity modestly increases time weight needed per complex unit
  const intensityAdjust = weeklyHoursIntensity < 1.25 ? 1.08 : weeklyHoursIntensity > 2.25 ? 0.94 : 1.0;

  return Number((complexityFactor * kindFactor * subtopicBoost * intensityAdjust).toFixed(3));
}

export function orderTopicsByPrerequisitesAndSequence(
  topics: CurriculumTopic[]
): CurriculumTopic[] {
  const sortedBase = [...topics].sort((a, b) => a.weekNumber - b.weekNumber);
  const byId = new Map<string, CurriculumTopic>();
  sortedBase.forEach((t) => byId.set(t.topicId, t));

  const visited = new Set<string>();
  const visiting = new Set<string>();
  const ordered: CurriculumTopic[] = [];

  const visit = (topic: CurriculumTopic) => {
    if (visited.has(topic.topicId) || visiting.has(topic.topicId)) return;
    visiting.add(topic.topicId);
    const prereqs = Array.isArray(topic.prerequisiteTopicIds) ? topic.prerequisiteTopicIds : [];
    for (const pid of prereqs) {
      const dep = byId.get(pid);
      if (dep) visit(dep);
    }
    visiting.delete(topic.topicId);
    visited.add(topic.topicId);
    ordered.push(topic);
  };

  for (const t of sortedBase) {
    visit(t);
  }
  return ordered;
}

/**
 * Expands sparse seed templates into realistic multi-session curriculum units when the selected duration
 * spans many weeks, while respecting complexity, practical projects, revision buffers, and assessment milestones.
 * Always keeps total item count <= BLUEPRINT_LIMITS.studentCurriculum.maxTopics (60).
 */
function buildAdaptiveTopicUnits(
  orderedBaseTopics: CurriculumTopic[],
  durationMonths: number,
  sessionsPerWeek: number,
  hoursPerWeek: number,
  division: 'technology' | 'academic'
): CurriculumTopic[] {
  const totalWeeks = weeksForDurationMonths(durationMonths);
  const maxAllowed = Math.min(54, BLUEPRINT_LIMITS.studentCurriculum.maxTopics - 4);

  // Target realistic granularity by duration & teaching frequency
  const freqFactor = clamp(sessionsPerWeek, 1, 5) >= 3 ? 1.15 : 1.0;
  const desiredCount = clamp(
    Math.round((totalWeeks * (durationMonths >= 9 ? 0.88 : 0.92)) * freqFactor),
    Math.min(orderedBaseTopics.length, 4),
    maxAllowed
  );

  if (orderedBaseTopics.length === 0) {
    return [];
  }

  // If the template already matches or exceeds desired density, preserve its units cleanly (and inject checkpoints if missing)
  if (orderedBaseTopics.length >= desiredCount - 1) {
    return orderedBaseTopics.slice(0, maxAllowed).map((t) => ({
      ...t,
      topicKind: inferTopicKind(t),
      complexity: inferTopicComplexity(t),
      estimatedHours:
        t.estimatedHours ??
        Number(
          Math.max(
            1,
            (hoursPerWeek * (inferTopicComplexity(t) === 'intensive' ? 1.4 : 1.0))
          ).toFixed(1)
        ),
    }));
  }

  // Expand each template unit realistically into Concept -> Practical/Lab -> Project/Assessment tracks
  // weighted by complexity and subtopic depth so longer or harder topics get more sessions.
  const weights = orderedBaseTopics.map((t) =>
    computeTopicPedagogicalWeight(t, sessionsPerWeek, hoursPerWeek)
  );
  const weightSum = weights.reduce((sum, w) => sum + w, 0) || 1;

  // Reserve 2 slots for mid-course revision/assessment & final capstone when duration >= 6 months (or 1 final checkpoint for 3m)
  const includeMidCheckpoint = durationMonths >= 6 && desiredCount >= 10;
  const reserveSlots = includeMidCheckpoint ? 2 : 1;
  const allocatableSlots = Math.max(orderedBaseTopics.length, desiredCount - reserveSlots);

  const allocations = weights.map((w) =>
    Math.max(1, Math.round((w / weightSum) * allocatableSlots))
  );

  // Clamp total allocated slots to stay safely within maxAllowed
  let currentTotal = allocations.reduce((a, b) => a + b, 0);
  while (currentTotal + reserveSlots > maxAllowed) {
    const maxIdx = allocations.findIndex((n) => n === Math.max(...allocations));
    if (maxIdx < 0 || allocations[maxIdx] <= 1) break;
    allocations[maxIdx] -= 1;
    currentTotal -= 1;
  }

  const expanded: CurriculumTopic[] = [];
  const halfPointModuleIdx = Math.max(0, Math.floor(orderedBaseTopics.length / 2) - 1);

  orderedBaseTopics.forEach((base, baseIdx) => {
    const slots = allocations[baseIdx];
    const baseComplexity = inferTopicComplexity(base);
    const baseSubtopics = base.subtopics ?? [];

    if (slots === 1) {
      expanded.push({
        ...base,
        topicKind: inferTopicKind(base),
        complexity: baseComplexity,
        estimatedHours: Number(hoursPerWeek.toFixed(1)),
      });
    } else {
      for (let s = 0; s < slots; s++) {
        const isFirst = s === 0;
        const isLast = s === slots - 1;
        const isProjectStep = isLast && Boolean(base.projects?.trim());
        const isPracticeStep = !isFirst && !isLast;

        const stepKind: CurriculumTopicKind = isProjectStep
          ? 'project'
          : isLast && base.assessmentTasks?.trim() && slots >= 3
          ? 'assessment'
          : 'lesson';

        const stepComplexity: TopicComplexity = isProjectStep
          ? 'intensive'
          : isFirst
          ? baseComplexity === 'intensive'
            ? 'standard'
            : 'foundational'
          : baseComplexity;

        const subSlice =
          baseSubtopics.length > 0
            ? [baseSubtopics[s % baseSubtopics.length]]
            : [];
        const focusHint = subSlice[0] ? ` (${subSlice[0]})` : '';
        const stepTitle = isFirst
          ? `${base.title}: Core Concepts${focusHint}`
          : isProjectStep
          ? `${base.title}: Applied Project & Evaluation`
          : isPracticeStep
          ? `${base.title}: Guided Lab & Practice${focusHint}`
          : `${base.title}: Mastery Consolidation`;

        const prevId = expanded.length > 0 ? expanded[expanded.length - 1].topicId : undefined;

        expanded.push({
          ...base,
          topicId: `${base.topicId}_p${s + 1}`,
          title: stepTitle.slice(0, 235),
          subtopics: subSlice.length > 0 ? subSlice : baseSubtopics,
          topicKind: stepKind,
          complexity: stepComplexity,
          estimatedHours: Number(
            (hoursPerWeek * (stepKind === 'project' ? 1.35 : 1.0)).toFixed(1)
          ),
          prerequisiteTopicIds: prevId ? [prevId] : base.prerequisiteTopicIds,
          learningObjectives: isProjectStep
            ? `Apply ${base.title} in a structured practical milestone.`
            : base.learningObjectives,
          practicalActivities: isFirst
            ? base.classwork || base.practicalActivities
            : base.practicalActivities,
          projects: isProjectStep ? base.projects : '',
          assessmentTasks: isLast ? base.assessmentTasks : '',
        });
      }
    }

    if (includeMidCheckpoint && baseIdx === halfPointModuleIdx && expanded.length < maxAllowed - 1) {
      const lastId = expanded[expanded.length - 1]?.topicId;
      expanded.push({
        topicId: `${base.topicId}_mid_review`,
        moduleTitle: 'Mid-Programme Consolidation & Assessment',
        weekNumber: 1,
        termLabel: division === 'technology' ? 'Mid-Track Checkpoint' : 'Mid-Term Assessment',
        title: 'Mid-Programme Revision Buffer & Diagnostic Assessment',
        subtopics: ['Cumulative concept review', 'Timed practical & diagnostic check', 'Targeted reinforcement'],
        learningObjectives: 'Consolidate modules covered in the first half and verify readiness before advanced topics.',
        practicalActivities: 'Guided review clinic addressing any misconceptions observed so far.',
        projects: '',
        classwork: 'Mixed-topic diagnostic exercises.',
        homework: 'Targeted revision worksheet based on diagnostic gaps.',
        assessmentTasks: 'Mid-programme cumulative progress assessment.',
        expectedOutcomes: 'Learner demonstrates steady command of foundational modules prior to Phase 2 advancement.',
        topicKind: 'assessment',
        complexity: 'standard',
        estimatedHours: Number((hoursPerWeek * 1.1).toFixed(1)),
        prerequisiteTopicIds: lastId ? [lastId] : [],
      });
    }
  });

  // Final Capstone & Cumulative Assessment
  if (expanded.length < maxAllowed) {
    const lastId = expanded[expanded.length - 1]?.topicId;
    expanded.push({
      topicId: `capstone_final_${durationMonths}m`,
      moduleTitle: 'Capstone Synthesis & Final Evaluation',
      weekNumber: 1,
      termLabel: 'Final Evaluation',
      title:
        division === 'technology'
          ? 'Capstone Project Showcase & Final Practical Evaluation'
          : 'Comprehensive Revision & End-of-Programme Assessment',
      subtopics: ['End-to-end synthesis', 'Independent demonstration', 'Final mastery rubric'],
      learningObjectives: 'Synthesize core skills across all completed modules and evaluate overall readiness.',
      practicalActivities: 'Structured capstone presentation / cumulative exam walkthrough.',
      projects:
        division === 'technology'
          ? 'Portfolio-ready capstone solution integrating course modules.'
          : 'Cumulative problem-solving folio.',
      classwork: 'Final synthesis briefing.',
      homework: 'Self-reflection & portfolio polish.',
      assessmentTasks: 'End-of-programme summative evaluation.',
      expectedOutcomes: 'Documented final assessment outcome and recommended next learning stage.',
      topicKind: 'assessment',
      complexity: 'intensive',
      estimatedHours: Number((hoursPerWeek * 1.5).toFixed(1)),
      prerequisiteTopicIds: lastId ? [lastId] : [],
    });
  }

  return expanded.slice(0, BLUEPRINT_LIMITS.studentCurriculum.maxTopics);
}

/**
 * Distributes topics across [windowStartIso .. windowEndIso] using non-uniform pedagogical weights
 * so harder/project items receive proportionally larger calendar allocations.
 */
function assignWeightedDatesAndWeeks(
  topics: StudentTopicProgress[],
  windowStartIso: string,
  windowEndIso: string,
  totalWeeks: number,
  startingWeekOffset: number,
  sessionsPerWeek: number,
  hoursPerWeek: number,
  division: 'technology' | 'academic'
): StudentTopicProgress[] {
  if (topics.length === 0) return [];
  const spanDays = Math.max(topics.length, diffDaysIso(windowStartIso, windowEndIso) + 1);
  const weights = topics.map((t) =>
    computeTopicPedagogicalWeight(t, sessionsPerWeek, hoursPerWeek)
  );
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  let cumulativeWeight = 0;
  return topics.map((topic, idx) => {
    const startRatio = cumulativeWeight / totalWeight;
    cumulativeWeight += weights[idx];
    const endRatio = cumulativeWeight / totalWeight;

    const rawOffsetDays = Math.round(startRatio * Math.max(0, spanDays - 1));
    const endOffsetDays = Math.max(
      rawOffsetDays,
      Math.min(spanDays - 1, Math.round(endRatio * Math.max(0, spanDays - 1)))
    );

    const targetDateIso = addDaysIso(windowStartIso, rawOffsetDays);
    const targetEndDateIso = addDaysIso(windowStartIso, endOffsetDays);

    const spanWeeks = Math.max(1, totalWeeks - startingWeekOffset + 1);
    const weekNumber = clamp(
      startingWeekOffset + Math.floor(startRatio * spanWeeks),
      startingWeekOffset,
      Math.max(startingWeekOffset, totalWeeks)
    );

    const termBucket =
      totalWeeks <= 14
        ? Math.min(3, Math.ceil((weekNumber / Math.max(1, totalWeeks)) * 3))
        : Math.min(
            Math.max(3, Math.ceil(totalWeeks / 12)),
            Math.ceil((weekNumber / Math.max(1, totalWeeks)) * Math.max(3, Math.ceil(totalWeeks / 12)))
          );
    const termLabel =
      division === 'technology' ? `Phase ${termBucket}` : `Term ${termBucket}`;

    return {
      ...topic,
      weekNumber,
      termLabel,
      targetDateIso,
      targetEndDateIso,
      status: topic.status ?? (topic.completed ? 'completed' : 'pending'),
    };
  });
}

export function buildModuleSummariesFromTopics(
  topics: Array<Pick<CurriculumTopic, 'moduleTitle' | 'termLabel' | 'learningObjectives'>>
): CurriculumModuleSummary[] {
  const map = new Map<string, CurriculumModuleSummary>();
  topics.forEach((t, idx) => {
    const key = t.moduleTitle.trim() || `Module ${idx + 1}`;
    if (!map.has(key)) {
      map.set(key, {
        moduleId: `mod_${map.size + 1}`,
        title: key.slice(0, 195),
        termLabel: t.termLabel,
        summary: t.learningObjectives || `Mastery of ${key}`,
      });
    }
  });
  return Array.from(map.values()).slice(0, BLUEPRINT_LIMITS.studentCurriculum.maxModules);
}

export function computeCurriculumProgressMetrics(
  topics: StudentTopicProgress[],
  referenceDateIso: string = todayIsoDate()
): {
  completedTopicsCount: number;
  totalTopicsCount: number;
  progressPercent: number;
  plannedProgressPercent: number;
} {
  const totalTopicsCount = topics.length;
  if (totalTopicsCount === 0) {
    return {
      completedTopicsCount: 0,
      totalTopicsCount: 0,
      progressPercent: 0,
      plannedProgressPercent: 0,
    };
  }
  const completedTopicsCount = topics.filter(
    (t) => t.completed || t.status === 'completed'
  ).length;
  const progressPercent = clamp(
    Math.round((completedTopicsCount / totalTopicsCount) * 100),
    0,
    100
  );

  const scheduledDueCount = topics.filter(
    (t) => isValidIsoDate(t.targetDateIso) && t.targetDateIso <= referenceDateIso
  ).length;
  const plannedProgressPercent = clamp(
    Math.round((scheduledDueCount / totalTopicsCount) * 100),
    0,
    100
  );

  return {
    completedTopicsCount,
    totalTopicsCount,
    progressPercent,
    plannedProgressPercent,
  };
}

/**
 * Generates a realistic, individualized, dated curriculum plan for a student enrolment.
 * Strictly deterministic; never marks future or past uncompleted items as complete.
 */
export function generateIndividualizedCurriculumPlan(
  input: GenerateCurriculumPlanInput
): GeneratedCurriculumPlanOutput {
  const cfg = getCourseDurationConfig(input.course ?? undefined);
  const durationMonths = clamp(
    Math.round(input.durationMonths || input.template.defaultDurationMonths || cfg.defaultDurationMonths),
    1,
    36
  );
  const startDateIso = isValidIsoDate(input.startDateIso)
    ? input.startDateIso
    : todayIsoDate();
  const expectedCompletionDateIso = addMonthsIso(startDateIso, durationMonths);
  const sessionsPerWeek = clamp(
    Math.round(
      input.sessionsPerWeek ||
        input.template.recommendedSessionsPerWeek ||
        cfg.recommendedSessionsPerWeek
    ),
    1,
    14
  );
  const hoursPerWeek = Number(
    clamp(
      input.hoursPerWeek ||
        input.template.expectedHoursPerWeek ||
        cfg.expectedHoursPerWeek,
      1,
      40
    ).toFixed(1)
  );

  const orderedTemplateTopics = orderTopicsByPrerequisitesAndSequence(
    input.template.topics ?? []
  );
  const adaptiveUnits = buildAdaptiveTopicUnits(
    orderedTemplateTopics,
    durationMonths,
    sessionsPerWeek,
    hoursPerWeek,
    input.template.division
  );

  const preservedById = new Map<string, StudentTopicProgress>();
  const preservedByTitle = new Map<string, StudentTopicProgress>();
  (input.preservedTopics ?? []).forEach((pt) => {
    preservedById.set(pt.topicId, pt);
    preservedByTitle.set(normalizeTopicText(pt.title), pt);
  });

  const mergedTopics: StudentTopicProgress[] = adaptiveUnits.map((unit) => {
    const match =
      preservedById.get(unit.topicId) ??
      preservedByTitle.get(normalizeTopicText(unit.title));
    const isCompleted = Boolean(match?.completed || match?.status === 'completed');
    const resolvedStatus: TopicProgressStatus = isCompleted
      ? 'completed'
      : match?.status ?? 'pending';

    return {
      ...unit,
      completed: isCompleted,
      status: resolvedStatus,
      taughtDateIso: match?.taughtDateIso ?? '',
      lessonNotes: match?.lessonNotes ?? '',
      understandingLevel: match?.understandingLevel ?? '',
      customActivities: match?.customActivities ?? '',
      assessmentScore: match?.assessmentScore ?? '',
      assessmentOutcome: match?.assessmentOutcome ?? '',
      ...(match?.targetDateIso && isCompleted ? { targetDateIso: match.targetDateIso } : {}),
    };
  });

  const totalWeeks = weeksForDurationMonths(durationMonths);
  const datedTopics = assignWeightedDatesAndWeeks(
    mergedTopics,
    startDateIso,
    expectedCompletionDateIso,
    totalWeeks,
    1,
    sessionsPerWeek,
    hoursPerWeek,
    input.template.division
  );

  const metrics = computeCurriculumProgressMetrics(
    datedTopics,
    input.referenceDateIso ?? todayIsoDate()
  );

  const termOrDuration = `${durationMonths}-Month Plan (${totalWeeks} wks · ${sessionsPerWeek}x/wk · ${hoursPerWeek}h/wk)`.slice(
    0,
    BLUEPRINT_LIMITS.studentCurriculum.termOrDurationMax
  );

  return {
    durationMonths,
    startDateIso,
    expectedCompletionDateIso,
    sessionsPerWeek,
    hoursPerWeek,
    termOrDuration,
    modules: buildModuleSummariesFromTopics(datedTopics),
    topics: datedTopics,
    ...metrics,
    status:
      metrics.totalTopicsCount > 0 &&
      metrics.completedTopicsCount === metrics.totalTopicsCount
        ? 'completed'
        : 'active',
  };
}

/**
 * Recalculates ONLY remaining uncompleted topics when a student's learning duration or pace changes.
 * Completed and in-progress historical lessons, dates, notes, and assessments stay untouched.
 */
export function recalculateCurriculumForDurationChange(params: {
  curriculum: StudentCurriculum;
  newDurationMonths: number;
  newSessionsPerWeek?: number;
  newHoursPerWeek?: number;
  rescheduleFromDateIso?: string;
  referenceDateIso?: string;
}): GeneratedCurriculumPlanOutput {
  const { curriculum } = params;
  const startDateIso = isValidIsoDate(curriculum.startDateIso)
    ? curriculum.startDateIso
    : params.rescheduleFromDateIso && isValidIsoDate(params.rescheduleFromDateIso)
    ? params.rescheduleFromDateIso
    : todayIsoDate();

  const durationMonths = clamp(Math.round(params.newDurationMonths), 1, 36);
  const expectedCompletionDateIso = addMonthsIso(startDateIso, durationMonths);
  const sessionsPerWeek = clamp(
    Math.round(params.newSessionsPerWeek ?? curriculum.sessionsPerWeek ?? 2),
    1,
    14
  );
  const hoursPerWeek = Number(
    clamp(params.newHoursPerWeek ?? curriculum.hoursPerWeek ?? 3, 1, 40).toFixed(1)
  );
  const totalWeeks = weeksForDurationMonths(durationMonths);

  const preservedHistorical: StudentTopicProgress[] = [];
  const remainingUncompleted: StudentTopicProgress[] = [];

  for (const t of curriculum.topics) {
    if (t.completed || t.status === 'completed' || t.status === 'in_progress') {
      preservedHistorical.push({
        ...t,
        status: t.completed ? 'completed' : t.status ?? 'in_progress',
      });
    } else {
      remainingUncompleted.push({
        ...t,
        completed: false,
        status: t.status ?? 'pending',
      });
    }
  }

  const refIso = params.referenceDateIso ?? todayIsoDate();
  const lastPreservedDate = preservedHistorical.reduce<string>((latest, item) => {
    const candidate = item.taughtDateIso || item.targetDateIso || '';
    return isValidIsoDate(candidate) && candidate > latest ? candidate : latest;
  }, '');

  let remainingStartIso =
    params.rescheduleFromDateIso && isValidIsoDate(params.rescheduleFromDateIso)
      ? params.rescheduleFromDateIso
      : lastPreservedDate
      ? addDaysIso(lastPreservedDate, 1)
      : refIso > startDateIso
      ? refIso
      : startDateIso;

  if (remainingStartIso > expectedCompletionDateIso) {
    remainingStartIso = expectedCompletionDateIso;
  }

  const maxDoneWeek = preservedHistorical.reduce(
    (mx, item) => Math.max(mx, item.weekNumber || 1),
    0
  );
  const remainingStartWeek = clamp(maxDoneWeek + 1, 1, Math.max(1, totalWeeks));

  const rescheduledRemaining = assignWeightedDatesAndWeeks(
    remainingUncompleted,
    remainingStartIso,
    expectedCompletionDateIso,
    totalWeeks,
    remainingStartWeek,
    sessionsPerWeek,
    hoursPerWeek,
    curriculum.division
  );

  const combinedTopics = [...preservedHistorical, ...rescheduledRemaining];
  const metrics = computeCurriculumProgressMetrics(combinedTopics, refIso);

  return {
    durationMonths,
    startDateIso,
    expectedCompletionDateIso,
    sessionsPerWeek,
    hoursPerWeek,
    termOrDuration: `${durationMonths}-Month Plan (${totalWeeks} wks · ${sessionsPerWeek}x/wk · ${hoursPerWeek}h/wk)`.slice(
      0,
      BLUEPRINT_LIMITS.studentCurriculum.termOrDurationMax
    ),
    modules: buildModuleSummariesFromTopics(combinedTopics),
    topics: combinedTopics,
    ...metrics,
    status:
      metrics.totalTopicsCount > 0 &&
      metrics.completedTopicsCount === metrics.totalTopicsCount
        ? 'completed'
        : 'active',
  };
}

function doesRecordMatchTopic(
  recordTopicText: string,
  topic: CurriculumTopic
): boolean {
  const normRec = normalizeTopicText(recordTopicText);
  if (!normRec || normRec.length < 3) return false;
  const normTitle = normalizeTopicText(topic.title);
  if (normTitle.includes(normRec) || normRec.includes(normTitle)) return true;

  const subMatches = (topic.subtopics ?? []).some((sub) => {
    const normSub = normalizeTopicText(sub);
    return normSub.length >= 4 && (normRec.includes(normSub) || normSub.includes(normRec));
  });
  if (subMatches) return true;

  const recTokens = normRec.split(' ').filter((w) => w.length >= 4);
  const titleTokens = new Set(normTitle.split(' ').filter((w) => w.length >= 4));
  if (recTokens.length === 0 || titleTokens.size === 0) return false;
  let overlap = 0;
  for (const w of recTokens) {
    if (titleTokens.has(w)) overlap += 1;
  }
  return overlap >= Math.min(2, titleTokens.size);
}

export function collectHistoricalRecordsForStudent(params: {
  studentId: string;
  subjectHint?: Subject;
  classReports: ClassReport[];
  lessonPlans: LessonPlan[];
  homework: Homework[];
}): HistoricalMatchRecord[] {
  const results: HistoricalMatchRecord[] = [];
  const { studentId, subjectHint, classReports, lessonPlans, homework } = params;

  for (const rep of classReports) {
    if (rep.studentId !== studentId) continue;
    if (rep.status !== 'completed') continue;
    if (subjectHint && rep.subject !== subjectHint) continue;
    results.push({
      dateIso: isValidIsoDate(rep.sessionDate) ? rep.sessionDate : '',
      topic: rep.topic,
      notes: rep.progressNotes || rep.teacherObservations || rep.notes || '',
      understandingLevel: rep.understandingLevel,
      source: 'class_report',
    });
  }

  for (const lp of lessonPlans) {
    if (lp.studentId !== studentId) continue;
    if (lp.status !== 'completed') continue;
    if (subjectHint && lp.subject !== subjectHint) continue;
    results.push({
      dateIso: isValidIsoDate(lp.scheduledDate) ? lp.scheduledDate : '',
      topic: lp.topic,
      source: 'lesson_plan',
    });
  }

  for (const hw of homework) {
    if (hw.studentId !== studentId) continue;
    if (hw.status !== 'completed' && hw.status !== 'submitted') continue;
    if (subjectHint && hw.subject !== subjectHint) continue;
    results.push({
      dateIso: isValidIsoDate(hw.dueDate) ? hw.dueDate : '',
      topic: hw.title,
      notes: hw.feedback || '',
      source: 'homework',
    });
  }

  return results.sort((a, b) => (a.dateIso || '9999').localeCompare(b.dateIso || '9999'));
}

export function applyHistoricalProgressToPlan(
  plan: GeneratedCurriculumPlanOutput,
  historicalRecords: HistoricalMatchRecord[],
  referenceDateIso: string = todayIsoDate()
): GeneratedCurriculumPlanOutput {
  if (historicalRecords.length === 0) return plan;

  let changed = false;
  const updatedTopics: StudentTopicProgress[] = plan.topics.map((topic) => {
    if (topic.completed || topic.status === 'completed') return topic;
    const match = historicalRecords.find((r) => doesRecordMatchTopic(r.topic, topic));
    if (!match) return topic;
    changed = true;
    return {
      ...topic,
      completed: true,
      status: 'completed',
      taughtDateIso: isValidIsoDate(match.dateIso) ? match.dateIso : topic.taughtDateIso || '',
      lessonNotes: topic.lessonNotes || match.notes || '',
      understandingLevel: topic.understandingLevel || match.understandingLevel || '',
    };
  });

  if (!changed) return plan;

  const metrics = computeCurriculumProgressMetrics(updatedTopics, referenceDateIso);
  return {
    ...plan,
    topics: updatedTopics,
    ...metrics,
    status:
      metrics.totalTopicsCount > 0 &&
      metrics.completedTopicsCount === metrics.totalTopicsCount
        ? 'completed'
        : 'active',
  };
}

export function isCurriculumAlreadyMigrated(
  enrollment: StudentEnrollment,
  curriculum?: StudentCurriculum | null
): boolean {
  if (!curriculum) return false;
  const hasDuration =
    typeof enrollment.durationMonths === 'number' &&
    enrollment.durationMonths >= 1 &&
    typeof curriculum.durationMonths === 'number' &&
    curriculum.durationMonths >= 1;
  const hasDates =
    isValidIsoDate(enrollment.startDateIso) &&
    isValidIsoDate(enrollment.expectedCompletionDateIso) &&
    isValidIsoDate(curriculum.startDateIso) &&
    isValidIsoDate(curriculum.expectedCompletionDateIso);
  const hasTopicTargetDates =
    curriculum.topics.length === 0 ||
    curriculum.topics.every((t) => isValidIsoDate(t.targetDateIso));

  return hasDuration && hasDates && hasTopicTargetDates;
}

/**
 * Inspects all active students, existing enrollments, curricula, and historical records.
 * Never invents missing duration or start date — surfaces incomplete records in `needsConfirmation`.
 * Idempotent across repeated executions.
 */
export function analyzeStudentEnrollmentsForMigration(params: {
  students: Student[];
  enrollments: StudentEnrollment[];
  curricula: StudentCurriculum[];
  courses: CatalogCourse[];
  templates: CurriculumTemplate[];
  classReports: ClassReport[];
  lessonPlans: LessonPlan[];
  homework: Homework[];
  findTemplate: (
    templates: CurriculumTemplate[],
    courseId: string,
    gradeOrLevel: string,
    frameworkId: StudentEnrollment['frameworkId']
  ) => { template: CurriculumTemplate | null };
}): MigrationAnalysisResult {
  const {
    students,
    enrollments,
    curricula,
    courses,
    templates,
    classReports,
    lessonPlans,
    homework,
    findTemplate,
  } = params;

  const activeStudents = students.filter((s) => s.status !== StudentStatus.ARCHIVED);
  const activeStudentMap = new Map(activeStudents.map((s) => [s.id, s]));
  const curriculumByEnrollmentId = new Map(curricula.map((c) => [c.enrollmentId, c]));
  const courseById = new Map(courses.map((c) => [c.id, c]));

  const alreadyMigratedIds: string[] = [];
  const autoReady: AutoReadyMigrationItem[] = [];
  const needsConfirmation: NeedsConfirmationMigrationItem[] = [];

  for (const enr of enrollments) {
    const student = activeStudentMap.get(enr.studentId);
    if (!student) continue;
    if (enr.status === EnrollmentStatus.ARCHIVED) continue;

    const existingCur = curriculumByEnrollmentId.get(enr.id) ?? curricula.find((c) => c.id === enr.curriculumId);
    if (isCurriculumAlreadyMigrated(enr, existingCur)) {
      alreadyMigratedIds.push(enr.id);
      continue;
    }

    const course = courseById.get(enr.courseId);
    const tplMatch = findTemplate(templates, enr.courseId, enr.gradeOrLevel, enr.frameworkId);
    const template = tplMatch.template ?? undefined;

    const historical = collectHistoricalRecordsForStudent({
      studentId: student.id,
      subjectHint: course?.legacySubject,
      classReports,
      lessonPlans,
      homework,
    });

    const earliestHistoricalDate = historical.find((h) => isValidIsoDate(h.dateIso))?.dateIso ?? '';
    const startDateIso = isValidIsoDate(enr.startDateIso)
      ? enr.startDateIso
      : isValidIsoDate(enr.enrolledDateIso)
      ? enr.enrolledDateIso
      : earliestHistoricalDate;

    const durationMonths =
      typeof enr.durationMonths === 'number' && enr.durationMonths >= 1
        ? enr.durationMonths
        : typeof existingCur?.durationMonths === 'number' && existingCur.durationMonths >= 1
        ? existingCur.durationMonths
        : undefined;

    const reasons: ConfirmationGapReason[] = [];
    if (!durationMonths) reasons.push('missing_duration');
    if (!isValidIsoDate(startDateIso)) reasons.push('missing_start_date');
    if (!template) reasons.push('missing_template');

    if (reasons.length === 0 && template && durationMonths && isValidIsoDate(startDateIso)) {
      const cfg = getCourseDurationConfig(course);
      const matchedTopicIds: string[] = [];
      for (const top of template.topics) {
        if (historical.some((h) => doesRecordMatchTopic(h.topic, top))) {
          matchedTopicIds.push(top.topicId);
        }
      }
      autoReady.push({
        kind: 'existing_enrollment',
        student,
        enrollment: enr,
        existingCurriculum: existingCur,
        template,
        course,
        startDateIso,
        durationMonths,
        sessionsPerWeek: enr.sessionsPerWeek ?? cfg.recommendedSessionsPerWeek,
        hoursPerWeek: enr.hoursPerWeek ?? cfg.expectedHoursPerWeek,
        matchedHistoricalRecords: historical,
        matchedTopicIds,
      });
    } else {
      needsConfirmation.push({
        id: `confirm_enr_${enr.id}`,
        kind: 'existing_enrollment',
        student,
        enrollment: enr,
        existingCurriculum: existingCur,
        suggestedCourse: course,
        suggestedTemplate: template,
        detectedStartDateIso: startDateIso,
        detectedDurationMonths: durationMonths,
        reasons,
        explanation:
          `Enrollment for ${enr.courseTitle} requires admin confirmation: ${reasons
            .map((r) =>
              r === 'missing_duration'
                ? 'learning duration not recorded'
                : r === 'missing_start_date'
                ? 'start date missing'
                : 'no matching curriculum template'
            )
            .join(', ')}.`,
        matchedHistoricalRecords: historical,
      });
    }
  }

  // Detect active students with historical legacy subjects/reports that lack any active enrollment for that subject
  for (const student of activeStudents) {
    const stuEnrollments = enrollments.filter(
      (e) => e.studentId === student.id && e.status !== EnrollmentStatus.ARCHIVED
    );
    for (const subj of student.subjects) {
      const hasCourseForSubject = stuEnrollments.some((e) => {
        const c = courseById.get(e.courseId);
        return c ? c.legacySubject === subj : true;
      });
      if (hasCourseForSubject) continue;

      const historical = collectHistoricalRecordsForStudent({
        studentId: student.id,
        subjectHint: subj,
        classReports,
        lessonPlans,
        homework,
      });
      const earliestHistoricalDate = historical.find((h) => isValidIsoDate(h.dateIso))?.dateIso ?? '';
      const defaultCourseId =
        subj === Subject.MATHEMATICS ? 'acad_mathematics' : 'tech_prog_fundamentals';
      const suggestedCourse = courseById.get(defaultCourseId);
      const suggestedTemplate = suggestedCourse
        ? findTemplate(
            templates,
            suggestedCourse.id,
            student.educationLevel || (subj === Subject.TECHNOLOGY ? 'Beginner' : 'Primary 5'),
            student.curriculumFrameworkId ?? ('ng_nerdc' as StudentEnrollment['frameworkId'])
          ).template ?? undefined
        : undefined;

      const reasons: ConfirmationGapReason[] = ['legacy_subject_without_enrollment', 'missing_duration'];
      if (!isValidIsoDate(earliestHistoricalDate)) {
        reasons.push('missing_start_date');
      }

      needsConfirmation.push({
        id: `confirm_legacy_${student.id}_${subj}`,
        kind: 'legacy_subject',
        student,
        suggestedCourse,
        suggestedTemplate,
        inferredSubject: subj,
        detectedStartDateIso: earliestHistoricalDate,
        reasons,
        explanation: `${student.fullName} has ${subj} on their profile (${historical.length} historical record(s) found) but no course enrolment or learning duration recorded. Confirm exact course, start date, and duration to generate their individualized schedule.`,
        matchedHistoricalRecords: historical,
      });
    }
  }

  return {
    alreadyMigratedCount: alreadyMigratedIds.length,
    alreadyMigratedIds,
    autoReady,
    needsConfirmation,
    totalActiveStudentsChecked: activeStudents.length,
  };
}
