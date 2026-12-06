import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { fetchActiveAdminUidsBestEffort, todayIsoDate } from './firestoreService';
import {
  ALL_SEED_CURRICULUM_TEMPLATES,
  CURRICULUM_FRAMEWORKS,
  SEED_CATALOG_COURSES,
  getCourseDurationConfig,
  isCourseAvailableForEnrollment,
  slugifyCourseId,
} from './courseCatalogueData';
import {
  addDaysIso,
  applyHistoricalProgressToPlan,
  collectHistoricalRecordsForStudent,
  computeCurriculumProgressMetrics,
  generateIndividualizedCurriculumPlan,
  isCurriculumAlreadyMigrated,
  isValidIsoDate,
  recalculateCurriculumForDurationChange,
  weeksForDurationMonths,
  type AutoReadyMigrationItem,
  type HistoricalMatchRecord,
  type NeedsConfirmationMigrationItem,
} from './curriculumGenerator';
import {
  BLUEPRINT_LIMITS,
  CurriculumFrameworkId,
  EnrollmentStatus,
  Subject,
  UnderstandingLevel,
  type CatalogCourse,
  type ClassReport,
  type CourseDivision,
  type CurriculumFrameworkScope,
  type CurriculumModuleSummary,
  type CurriculumPaceStatus,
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

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function sanitizeDurationMonthsList(
  list: number[] | undefined,
  fallbackDefault?: number
): number[] {
  const cleaned = Array.from(
    new Set(
      (list ?? [])
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 36)
    )
  )
    .sort((a, b) => a - b)
    .slice(0, BLUEPRINT_LIMITS.courseCatalogue.maxDurationOptions);
  if (cleaned.length > 0) return cleaned;
  if (fallbackDefault && fallbackDefault >= 1 && fallbackDefault <= 36) {
    return [Math.round(fallbackDefault)];
  }
  return [3, 6, 9, 12];
}

function sanitizeUidList(list: string[] | undefined, max: number): string[] {
  return Array.from(
    new Set(
      (list ?? []).filter(
        (id) =>
          typeof id === 'string' &&
          id.length >= 1 &&
          id.length <= 128 &&
          BLUEPRINT_LIMITS.idPattern.test(id)
      )
    )
  ).slice(0, max);
}

function sanitizeModules(
  modules: CurriculumModuleSummary[],
  prefix: string
): CurriculumModuleSummary[] {
  return modules
    .slice(0, BLUEPRINT_LIMITS.curriculumTemplate.maxModules)
    .map((m, idx) => ({
      moduleId: clampStr(m.moduleId, 80) || `${prefix}_mod_${idx + 1}`,
      title: clampStr(m.title, 200) || `Module ${idx + 1}`,
      termLabel: clampStr(m.termLabel, 60) || 'Term 1',
      summary: clampStr(m.summary, 600),
    }));
}

const VALID_TOPIC_KINDS: CurriculumTopicKind[] = ['lesson', 'project', 'revision', 'assessment'];
const VALID_COMPLEXITIES: TopicComplexity[] = ['foundational', 'standard', 'intensive'];
const VALID_PROGRESS_STATUSES: TopicProgressStatus[] = [
  'pending',
  'in_progress',
  'completed',
  'needs_revision',
];

function sanitizeTopics(
  topics: CurriculumTopic[],
  prefix: string
): CurriculumTopic[] {
  return topics
    .slice(0, BLUEPRINT_LIMITS.curriculumTemplate.maxTopics)
    .map((t, idx) => ({
      topicId: clampStr(t.topicId, 80) || `${prefix}_top_${idx + 1}`,
      moduleTitle: clampStr(t.moduleTitle, 200) || 'Core Module',
      weekNumber: Math.max(1, Math.min(156, Math.round(Number(t.weekNumber) || idx + 1))),
      termLabel: clampStr(t.termLabel, 60) || 'Term 1',
      title: clampStr(t.title, 240) || `Topic ${idx + 1}`,
      subtopics: (t.subtopics ?? [])
        .map((s) => clampStr(s, 180))
        .filter(Boolean)
        .slice(0, 12),
      learningObjectives: clampStr(t.learningObjectives, 1000),
      practicalActivities: clampStr(t.practicalActivities, 1000),
      projects: clampStr(t.projects, 1000),
      classwork: clampStr(t.classwork, 1000),
      homework: clampStr(t.homework, 1000),
      assessmentTasks: clampStr(t.assessmentTasks, 1000),
      expectedOutcomes: clampStr(t.expectedOutcomes, 1000),
      ...(t.topicKind && VALID_TOPIC_KINDS.includes(t.topicKind)
        ? { topicKind: t.topicKind }
        : {}),
      ...(t.complexity && VALID_COMPLEXITIES.includes(t.complexity)
        ? { complexity: t.complexity }
        : {}),
      ...(t.estimatedHours !== undefined && Number.isFinite(Number(t.estimatedHours))
        ? { estimatedHours: Math.max(0.5, Math.min(40, Number(Number(t.estimatedHours).toFixed(1)))) }
        : {}),
      ...(Array.isArray(t.prerequisiteTopicIds) && t.prerequisiteTopicIds.length > 0
        ? {
            prerequisiteTopicIds: t.prerequisiteTopicIds
              .map((pid) => clampStr(pid, 80))
              .filter(Boolean)
              .slice(0, 6),
          }
        : {}),
    }));
}

function sanitizeStudentTopics(
  topics: StudentTopicProgress[],
  prefix: string
): StudentTopicProgress[] {
  return topics
    .slice(0, BLUEPRINT_LIMITS.studentCurriculum.maxTopics)
    .map((t) => {
      const completed = Boolean(t.completed || t.status === 'completed');
      const resolvedStatus: TopicProgressStatus = completed
        ? 'completed'
        : t.status && VALID_PROGRESS_STATUSES.includes(t.status)
        ? t.status
        : 'pending';
      return {
        ...sanitizeTopics([t], prefix)[0],
        completed,
        status: resolvedStatus,
        taughtDateIso: clampStr(t.taughtDateIso, 10),
        lessonNotes: clampStr(t.lessonNotes, 1500),
        understandingLevel: t.understandingLevel ?? '',
        customActivities: clampStr(t.customActivities, 1000),
        ...(isValidIsoDate(t.targetDateIso) ? { targetDateIso: t.targetDateIso } : {}),
        ...(isValidIsoDate(t.targetEndDateIso) ? { targetEndDateIso: t.targetEndDateIso } : {}),
        ...(t.isSupplementary ? { isSupplementary: true } : {}),
        ...(t.assessmentScore !== undefined
          ? { assessmentScore: clampStr(t.assessmentScore, 60) }
          : {}),
        ...(t.assessmentOutcome !== undefined
          ? { assessmentOutcome: clampStr(t.assessmentOutcome, 400) }
          : {}),
        ...(t.paceAdjustedWeeks !== undefined
          ? { paceAdjustedWeeks: Math.max(1, Math.min(20, Math.round(t.paceAdjustedWeeks))) }
          : {}),
      };
    });
}

export function computeTopicStats(topics: StudentTopicProgress[]): {
  completedTopicsCount: number;
  totalTopicsCount: number;
  progressPercent: number;
  plannedProgressPercent: number;
} {
  return computeCurriculumProgressMetrics(topics, todayIsoDate());
}

// --- Idempotent Initial Seeding ---

let lastSeedAttemptUid = '';

export async function ensureCatalogueAndTemplatesSeeded(staffUid: string): Promise<void> {
  if (!staffUid || lastSeedAttemptUid === staffUid) return;
  lastSeedAttemptUid = staffUid;

  try {
    const [coursesSnap, templatesSnap] = await Promise.all([
      getDocs(query(collection(db, 'courseCatalogue'), where('visibility', '==', 'catalog'))),
      getDocs(query(collection(db, 'curriculumTemplates'), where('visibility', '==', 'catalog'))),
    ]);

    const existingCourseIds = new Set(coursesSnap.docs.map((d) => d.id));
    const existingTemplateIds = new Set(templatesSnap.docs.map((d) => d.id));

    const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

    for (const course of SEED_CATALOG_COURSES) {
      if (!existingCourseIds.has(course.id)) {
        const { id, ...rest } = course;
        ops.push({
          ref: doc(db, 'courseCatalogue', id),
          data: {
            ...rest,
            createdByUid: staffUid,
            visibility: 'catalog',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    for (const tpl of ALL_SEED_CURRICULUM_TEMPLATES) {
      if (!existingTemplateIds.has(tpl.id)) {
        const { id, ...rest } = tpl;
        ops.push({
          ref: doc(db, 'curriculumTemplates', id),
          data: {
            ...rest,
            createdByUid: staffUid,
            visibility: 'catalog',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        batch.set(op.ref, op.data);
      }
      await batch.commit();
    }
  } catch (error) {
    // Allow retry on next auth/session change if seed failed transiently
    lastSeedAttemptUid = '';
    console.warn('Unable to verify/seed course catalogue:', error);
  }
}

// --- Subscriptions ---

export function subscribeCourseCatalogue(
  onData: (courses: CatalogCourse[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'courseCatalogue'), where('visibility', '==', 'catalog')),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CatalogCourse, 'id'>) }))
        .sort((a, b) => {
          const orderDiff = (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
          return orderDiff !== 0 ? orderDiff : a.title.localeCompare(b.title);
        });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'courseCatalogue');
    }
  );
}

export function subscribeCurriculumTemplates(
  onData: (templates: CurriculumTemplate[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'curriculumTemplates'), where('visibility', '==', 'catalog')),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<CurriculumTemplate, 'id'>) }))
        .sort((a, b) => {
          const courseCmp = a.courseTitle.localeCompare(b.courseTitle);
          return courseCmp !== 0 ? courseCmp : a.gradeOrLevel.localeCompare(b.gradeOrLevel);
        });
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'curriculumTemplates');
    }
  );
}

function subscribeTeacherDualCollection<T extends { id: string }>(
  collectionName: string,
  teacherId: string,
  sortFn: (a: T, b: T) => number,
  onData: (items: T[]) => void
): () => void {
  const ownedMap = new Map<string, T>();
  const assignedMap = new Map<string, T>();

  const emit = () => {
    const merged = new Map<string, T>();
    ownedMap.forEach((v, k) => merged.set(k, v));
    assignedMap.forEach((v, k) => merged.set(k, v));
    onData(Array.from(merged.values()).sort(sortFn));
  };

  const unsubOwned = onSnapshot(
    query(collection(db, collectionName), where('teacherId', '==', teacherId)),
    (snap) => {
      ownedMap.clear();
      snap.docs.forEach((d) => {
        ownedMap.set(d.id, { id: d.id, ...(d.data() as Omit<T, 'id'>) } as T);
      });
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, collectionName);
    }
  );

  const unsubAssigned = onSnapshot(
    query(
      collection(db, collectionName),
      where('assignedTeacherIds', 'array-contains', teacherId)
    ),
    (snap) => {
      assignedMap.clear();
      snap.docs.forEach((d) => {
        assignedMap.set(d.id, { id: d.id, ...(d.data() as Omit<T, 'id'>) } as T);
      });
      emit();
    },
    () => {
      // Optional co-teacher view
    }
  );

  return () => {
    unsubOwned();
    unsubAssigned();
  };
}

export function subscribeTeacherEnrollments(
  teacherId: string,
  onData: (enrollments: StudentEnrollment[]) => void
): () => void {
  return subscribeTeacherDualCollection<StudentEnrollment>(
    'studentEnrollments',
    teacherId,
    (a, b) => a.courseTitle.localeCompare(b.courseTitle),
    onData
  );
}

export function subscribeTeacherCurricula(
  teacherId: string,
  onData: (curricula: StudentCurriculum[]) => void
): () => void {
  return subscribeTeacherDualCollection<StudentCurriculum>(
    'studentCurricula',
    teacherId,
    (a, b) => a.courseTitle.localeCompare(b.courseTitle),
    onData
  );
}

// --- Course Catalogue Admin CRUD ---

export interface CatalogCourseInput {
  code: string;
  title: string;
  division: CourseDivision;
  category: string;
  description: string;
  applicableLevels: string[];
  applicableFrameworks: string[];
  defaultDurationWeeks: number;
  availableDurationMonths?: number[];
  defaultDurationMonths?: number;
  recommendedSessionsPerWeek?: number;
  expectedHoursPerWeek?: number;
  legacySubject?: Subject;
  sortOrder?: number;
}

export async function createCatalogCourse(
  staffUid: string,
  input: CatalogCourseInput
): Promise<string> {
  const title = clampStr(input.title, BLUEPRINT_LIMITS.courseCatalogue.titleMax);
  const code = clampStr(input.code, BLUEPRINT_LIMITS.courseCatalogue.codeMax).toUpperCase();
  const category = clampStr(input.category, BLUEPRINT_LIMITS.courseCatalogue.categoryMax);
  if (!title) throw new Error('Course title is required.');
  if (!code) throw new Error('Course code is required.');
  if (!category) throw new Error('Course category is required.');

  const applicableLevels = Array.from(
    new Set(input.applicableLevels.map((l) => clampStr(l, 60)).filter(Boolean))
  ).slice(0, BLUEPRINT_LIMITS.courseCatalogue.maxLevels);
  if (applicableLevels.length === 0) {
    throw new Error('Select at least one eligible grade or skill level.');
  }

  const applicableFrameworks = Array.from(
    new Set(input.applicableFrameworks.map((f) => clampStr(f, 40)).filter(Boolean))
  ).slice(0, BLUEPRINT_LIMITS.courseCatalogue.maxFrameworks);
  if (applicableFrameworks.length === 0) {
    applicableFrameworks.push(
      input.division === 'technology' ? 'universal' : CurriculumFrameworkId.NG_NERDC
    );
  }

  const defaultDurationMonths = Math.max(
    1,
    Math.min(36, Math.round(Number(input.defaultDurationMonths) || 3))
  );
  const availableDurationMonths = sanitizeDurationMonthsList(
    input.availableDurationMonths,
    defaultDurationMonths
  );
  const ensuredDefaultDurationMonths = availableDurationMonths.includes(defaultDurationMonths)
    ? defaultDurationMonths
    : availableDurationMonths[0];
  const recommendedSessionsPerWeek = Math.max(
    1,
    Math.min(14, Math.round(Number(input.recommendedSessionsPerWeek) || 2))
  );
  const expectedHoursPerWeek = Number(
    Math.max(1, Math.min(40, Number(input.expectedHoursPerWeek) || 3)).toFixed(1)
  );

  const legacySubject =
    input.legacySubject ??
    (input.division === 'technology' ? Subject.TECHNOLOGY : Subject.MATHEMATICS);

  const baseId = slugifyCourseId(
    input.division === 'technology' ? 'tech_custom' : 'acad_custom',
    title
  );
  const courseId = `${baseId}_${Date.now().toString(36).slice(-4)}`;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'courseCatalogue', courseId), {
      code,
      title,
      division: input.division,
      category,
      description: clampStr(input.description, BLUEPRINT_LIMITS.courseCatalogue.descriptionMax),
      applicableLevels,
      applicableFrameworks,
      defaultDurationWeeks: Math.max(
        1,
        Math.min(
          52,
          Math.round(
            Number(input.defaultDurationWeeks) ||
              weeksForDurationMonths(ensuredDefaultDurationMonths)
          )
        )
      ),
      availableDurationMonths,
      defaultDurationMonths: ensuredDefaultDurationMonths,
      recommendedSessionsPerWeek,
      expectedHoursPerWeek,
      legacySubject,
      isActive: true,
      isSystemCourse: false,
      visibility: 'catalog',
      sortOrder: Math.max(1, Math.min(9999, Math.round(Number(input.sortOrder) || 500))),
      createdByUid: staffUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return courseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `courseCatalogue/${courseId}`);
  }
}

export async function updateCatalogCourse(
  courseId: string,
  input: Partial<CatalogCourseInput> & { isActive?: boolean }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (input.code !== undefined) {
    const code = clampStr(input.code, BLUEPRINT_LIMITS.courseCatalogue.codeMax).toUpperCase();
    if (!code) throw new Error('Course code is required.');
    payload.code = code;
  }
  if (input.title !== undefined) {
    const title = clampStr(input.title, BLUEPRINT_LIMITS.courseCatalogue.titleMax);
    if (!title) throw new Error('Course title is required.');
    payload.title = title;
  }
  if (input.division !== undefined) {
    payload.division = input.division;
  }
  if (input.category !== undefined) {
    const category = clampStr(input.category, BLUEPRINT_LIMITS.courseCatalogue.categoryMax);
    if (!category) throw new Error('Course category is required.');
    payload.category = category;
  }
  if (input.description !== undefined) {
    payload.description = clampStr(
      input.description,
      BLUEPRINT_LIMITS.courseCatalogue.descriptionMax
    );
  }
  if (input.applicableLevels !== undefined) {
    const levels = Array.from(
      new Set(input.applicableLevels.map((l) => clampStr(l, 60)).filter(Boolean))
    ).slice(0, BLUEPRINT_LIMITS.courseCatalogue.maxLevels);
    if (levels.length === 0) throw new Error('Select at least one grade or skill level.');
    payload.applicableLevels = levels;
  }
  if (input.applicableFrameworks !== undefined) {
    const fws = Array.from(
      new Set(input.applicableFrameworks.map((f) => clampStr(f, 40)).filter(Boolean))
    ).slice(0, BLUEPRINT_LIMITS.courseCatalogue.maxFrameworks);
    if (fws.length === 0) throw new Error('Select at least one curriculum framework.');
    payload.applicableFrameworks = fws;
  }
  if (input.defaultDurationWeeks !== undefined) {
    payload.defaultDurationWeeks = Math.max(
      1,
      Math.min(52, Math.round(Number(input.defaultDurationWeeks) || 12))
    );
  }
  if (input.availableDurationMonths !== undefined) {
    payload.availableDurationMonths = sanitizeDurationMonthsList(
      input.availableDurationMonths,
      input.defaultDurationMonths
    );
  }
  if (input.defaultDurationMonths !== undefined) {
    payload.defaultDurationMonths = Math.max(
      1,
      Math.min(36, Math.round(Number(input.defaultDurationMonths) || 3))
    );
  }
  if (input.recommendedSessionsPerWeek !== undefined) {
    payload.recommendedSessionsPerWeek = Math.max(
      1,
      Math.min(14, Math.round(Number(input.recommendedSessionsPerWeek) || 2))
    );
  }
  if (input.expectedHoursPerWeek !== undefined) {
    payload.expectedHoursPerWeek = Number(
      Math.max(1, Math.min(40, Number(input.expectedHoursPerWeek) || 3)).toFixed(1)
    );
  }
  if (input.legacySubject !== undefined) {
    payload.legacySubject = input.legacySubject;
  }
  if (input.isActive !== undefined) {
    payload.isActive = Boolean(input.isActive);
  }
  if (input.sortOrder !== undefined) {
    payload.sortOrder = Math.max(0, Math.min(9999, Math.round(Number(input.sortOrder) || 500)));
  }

  try {
    await updateDoc(doc(db, 'courseCatalogue', courseId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `courseCatalogue/${courseId}`);
  }
}

export async function toggleCatalogCourseActive(
  courseId: string,
  isActive: boolean
): Promise<void> {
  await updateCatalogCourse(courseId, { isActive });
}

export async function deleteCustomCatalogCourse(courseId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'courseCatalogue', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `courseCatalogue/${courseId}`);
  }
}

// --- Curriculum Template CRUD ---

export interface CurriculumTemplateInput {
  courseId: string;
  courseTitle: string;
  division: CourseDivision;
  category: string;
  gradeOrLevel: string;
  frameworkId: CurriculumFrameworkScope;
  termOrDuration: string;
  availableDurationMonths?: number[];
  defaultDurationMonths?: number;
  recommendedSessionsPerWeek?: number;
  expectedHoursPerWeek?: number;
  learningObjectives: string;
  expectedOutcomes: string;
  modules: CurriculumModuleSummary[];
  topics: CurriculumTopic[];
}

export async function createCurriculumTemplate(
  staffUid: string,
  input: CurriculumTemplateInput
): Promise<string> {
  if (!BLUEPRINT_LIMITS.idPattern.test(input.courseId)) {
    throw new Error('Select a valid course from the catalogue.');
  }
  const cleanTitle = clampStr(input.courseTitle, BLUEPRINT_LIMITS.curriculumTemplate.courseTitleMax);
  const gradeOrLevel = clampStr(
    input.gradeOrLevel,
    BLUEPRINT_LIMITS.curriculumTemplate.gradeOrLevelMax
  );
  const termOrDuration = clampStr(
    input.termOrDuration,
    BLUEPRINT_LIMITS.curriculumTemplate.termOrDurationMax
  );
  if (!cleanTitle) throw new Error('Course title is required.');
  if (!gradeOrLevel) throw new Error('Grade or skill level is required.');
  if (!termOrDuration) throw new Error('Term or duration is required.');

  const tplRef = doc(collection(db, 'curriculumTemplates'));
  const prefix = `tpl_${tplRef.id.slice(0, 8)}`;
  const topics = sanitizeTopics(input.topics, prefix);
  if (topics.length === 0) {
    throw new Error('Add at least one weekly topic to the curriculum template.');
  }
  const modules =
    input.modules.length > 0
      ? sanitizeModules(input.modules, prefix)
      : Array.from(new Set(topics.map((t) => `${t.termLabel}::${t.moduleTitle}`))).map(
          (key, idx) => {
            const [termLabel, title] = key.split('::');
            return {
              moduleId: `${prefix}_mod_${idx + 1}`,
              title: title || `Module ${idx + 1}`,
              termLabel: termLabel || 'Term 1',
              summary: `Structured scheme unit covering ${title}.`,
            };
          }
        );

  const defaultDurationMonths = input.defaultDurationMonths
    ? Math.max(1, Math.min(36, Math.round(input.defaultDurationMonths)))
    : undefined;

  try {
    const batch = writeBatch(db);
    batch.set(tplRef, {
      courseId: input.courseId,
      courseTitle: cleanTitle,
      division: input.division,
      category: clampStr(input.category, BLUEPRINT_LIMITS.curriculumTemplate.categoryMax) || 'Core',
      gradeOrLevel,
      frameworkId: input.frameworkId,
      termOrDuration,
      ...(input.availableDurationMonths?.length
        ? {
            availableDurationMonths: sanitizeDurationMonthsList(
              input.availableDurationMonths,
              defaultDurationMonths
            ),
          }
        : {}),
      ...(defaultDurationMonths !== undefined ? { defaultDurationMonths } : {}),
      ...(input.recommendedSessionsPerWeek !== undefined
        ? {
            recommendedSessionsPerWeek: Math.max(
              1,
              Math.min(14, Math.round(input.recommendedSessionsPerWeek))
            ),
          }
        : {}),
      ...(input.expectedHoursPerWeek !== undefined
        ? {
            expectedHoursPerWeek: Number(
              Math.max(1, Math.min(40, input.expectedHoursPerWeek)).toFixed(1)
            ),
          }
        : {}),
      learningObjectives: clampStr(
        input.learningObjectives,
        BLUEPRINT_LIMITS.curriculumTemplate.learningObjectivesMax
      ),
      expectedOutcomes: clampStr(
        input.expectedOutcomes,
        BLUEPRINT_LIMITS.curriculumTemplate.expectedOutcomesMax
      ),
      modules,
      topics,
      status: 'active',
      version: 1,
      visibility: 'catalog',
      createdByUid: staffUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return tplRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'curriculumTemplates');
  }
}

export async function updateCurriculumTemplate(
  templateId: string,
  existingVersion: number,
  input: Partial<Omit<CurriculumTemplateInput, 'courseId'>> & {
    status?: 'active' | 'archived';
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    version: Math.max(1, Math.min(1000, Math.round(existingVersion + 1))),
    updatedAt: serverTimestamp(),
  };
  const prefix = `tpl_${templateId.slice(0, 8)}`;

  if (input.courseTitle !== undefined) {
    payload.courseTitle = clampStr(
      input.courseTitle,
      BLUEPRINT_LIMITS.curriculumTemplate.courseTitleMax
    );
  }
  if (input.division !== undefined) payload.division = input.division;
  if (input.category !== undefined) {
    payload.category = clampStr(input.category, BLUEPRINT_LIMITS.curriculumTemplate.categoryMax);
  }
  if (input.gradeOrLevel !== undefined) {
    payload.gradeOrLevel = clampStr(
      input.gradeOrLevel,
      BLUEPRINT_LIMITS.curriculumTemplate.gradeOrLevelMax
    );
  }
  if (input.frameworkId !== undefined) payload.frameworkId = input.frameworkId;
  if (input.termOrDuration !== undefined) {
    payload.termOrDuration = clampStr(
      input.termOrDuration,
      BLUEPRINT_LIMITS.curriculumTemplate.termOrDurationMax
    );
  }
  if (input.availableDurationMonths !== undefined) {
    payload.availableDurationMonths = sanitizeDurationMonthsList(
      input.availableDurationMonths,
      input.defaultDurationMonths
    );
  }
  if (input.defaultDurationMonths !== undefined) {
    payload.defaultDurationMonths = Math.max(
      1,
      Math.min(36, Math.round(input.defaultDurationMonths))
    );
  }
  if (input.recommendedSessionsPerWeek !== undefined) {
    payload.recommendedSessionsPerWeek = Math.max(
      1,
      Math.min(14, Math.round(input.recommendedSessionsPerWeek))
    );
  }
  if (input.expectedHoursPerWeek !== undefined) {
    payload.expectedHoursPerWeek = Number(
      Math.max(1, Math.min(40, input.expectedHoursPerWeek)).toFixed(1)
    );
  }
  if (input.learningObjectives !== undefined) {
    payload.learningObjectives = clampStr(
      input.learningObjectives,
      BLUEPRINT_LIMITS.curriculumTemplate.learningObjectivesMax
    );
  }
  if (input.expectedOutcomes !== undefined) {
    payload.expectedOutcomes = clampStr(
      input.expectedOutcomes,
      BLUEPRINT_LIMITS.curriculumTemplate.expectedOutcomesMax
    );
  }
  if (input.modules !== undefined) {
    payload.modules = sanitizeModules(input.modules, prefix);
  }
  if (input.topics !== undefined) {
    const cleanTopics = sanitizeTopics(input.topics, prefix);
    if (cleanTopics.length === 0) {
      throw new Error('A curriculum template must retain at least one topic.');
    }
    payload.topics = cleanTopics;
  }
  if (input.status !== undefined) payload.status = input.status;

  try {
    await updateDoc(doc(db, 'curriculumTemplates', templateId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `curriculumTemplates/${templateId}`);
  }
}

export async function archiveCurriculumTemplate(
  templateId: string,
  status: 'active' | 'archived'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'curriculumTemplates', templateId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `curriculumTemplates/${templateId}`);
  }
}

// --- Automatic Curriculum Matching & Enrollment ---

export function findMatchingCurriculumTemplate(
  templates: CurriculumTemplate[],
  courseId: string,
  gradeOrLevel: string,
  frameworkId: CurriculumFrameworkId
): { template: CurriculumTemplate | null; matchReason: string } {
  const activeForCourseAndGrade = templates.filter(
    (t) =>
      t.status === 'active' &&
      t.courseId === courseId &&
      t.gradeOrLevel === gradeOrLevel
  );

  const exactFramework = activeForCourseAndGrade.find(
    (t) => t.frameworkId === frameworkId
  );
  if (exactFramework) {
    return {
      template: exactFramework,
      matchReason: `Matched ${exactFramework.courseTitle} (${exactFramework.gradeOrLevel}) for ${
        CURRICULUM_FRAMEWORKS[frameworkId]?.shortLabel ?? frameworkId
      }.`,
    };
  }

  const universalMatch = activeForCourseAndGrade.find(
    (t) => t.frameworkId === 'universal'
  );
  if (universalMatch) {
    return {
      template: universalMatch,
      matchReason: `Matched ${universalMatch.courseTitle} (${universalMatch.gradeOrLevel}) universal competency template.`,
    };
  }

  return {
    template: null,
    matchReason: `No active curriculum template exists for ${gradeOrLevel} under ${
      CURRICULUM_FRAMEWORKS[frameworkId]?.shortLabel ?? frameworkId
    }. Please create or assign an appropriate template.`,
  };
}

export function buildStudentTopicsFromTemplate(
  tpl: CurriculumTemplate,
  existingTopics: StudentTopicProgress[] = [],
  preserveProgress: boolean = false
): StudentTopicProgress[] {
  const existingByTopicId = new Map(existingTopics.map((t) => [t.topicId, t]));
  const existingByTitle = new Map(
    existingTopics.map((t) => [t.title.trim().toLowerCase(), t])
  );

  return tpl.topics.map((t) => {
    const prev = preserveProgress
      ? existingByTopicId.get(t.topicId) ?? existingByTitle.get(t.title.trim().toLowerCase())
      : undefined;
    const completed = Boolean(prev?.completed || prev?.status === 'completed');
    return {
      ...t,
      completed,
      status: completed ? 'completed' : prev?.status ?? 'pending',
      taughtDateIso: prev?.taughtDateIso ?? '',
      lessonNotes: prev?.lessonNotes ?? '',
      understandingLevel: prev?.understandingLevel ?? '',
      customActivities: prev?.customActivities ?? '',
      assessmentScore: prev?.assessmentScore ?? '',
      assessmentOutcome: prev?.assessmentOutcome ?? '',
      ...(prev?.targetDateIso ? { targetDateIso: prev.targetDateIso } : {}),
      ...(prev?.targetEndDateIso ? { targetEndDateIso: prev.targetEndDateIso } : {}),
      ...(prev?.paceAdjustedWeeks !== undefined
        ? { paceAdjustedWeeks: prev.paceAdjustedWeeks }
        : {}),
    };
  });
}

export interface EnrollStudentResult {
  enrollmentId: string;
  curriculumId?: string;
  hasMatchingTemplate: boolean;
  message: string;
}

export async function enrollStudentInCourse(params: {
  staffUid: string;
  student: Student;
  course: CatalogCourse;
  gradeOrLevel: string;
  frameworkId: CurriculumFrameworkId;
  templates: CurriculumTemplate[];
  existingEnrollments: StudentEnrollment[];
  durationMonths?: number;
  startDateIso?: string;
  sessionsPerWeek?: number;
  hoursPerWeek?: number;
  historicalRecords?: HistoricalMatchRecord[];
  migrationSource?: string;
}): Promise<EnrollStudentResult> {
  const {
    staffUid,
    student,
    course,
    gradeOrLevel,
    frameworkId,
    templates,
    existingEnrollments,
    historicalRecords,
    migrationSource,
  } = params;

  const eligibility = isCourseAvailableForEnrollment(course, gradeOrLevel, frameworkId);
  if (!eligibility.available) {
    throw new Error(
      eligibility.reason ||
        `${course.title} is not available for ${gradeOrLevel} under ${
          CURRICULUM_FRAMEWORKS[frameworkId]?.shortLabel ?? frameworkId
        }.`
    );
  }

  const duplicateInMemory = existingEnrollments.find(
    (e) =>
      e.studentId === student.id &&
      e.courseId === course.id &&
      (e.status === EnrollmentStatus.ACTIVE || e.status === EnrollmentStatus.PAUSED)
  );
  if (duplicateInMemory) {
    throw new Error(
      `${student.fullName} already has an active enrollment in ${course.title} (${duplicateInMemory.gradeOrLevel}). Archive or complete the existing enrollment first.`
    );
  }

  // Authoritative Firestore duplicate guard so stale UI state cannot create duplicates
  try {
    const liveDupSnap = await getDocs(
      query(
        collection(db, 'studentEnrollments'),
        where('studentId', '==', student.id),
        where('courseId', '==', course.id)
      )
    );
    const liveDup = liveDupSnap.docs.find((d) => {
      const st = d.data().status;
      return st === EnrollmentStatus.ACTIVE || st === EnrollmentStatus.PAUSED;
    });
    if (liveDup) {
      throw new Error(
        `${student.fullName} already has an active enrollment in ${course.title}.`
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already has an active enrollment')) {
      throw err;
    }
    // Non-fatal fallback to in-memory duplicate check if query requires index
  }

  const { template, matchReason } = findMatchingCurriculumTemplate(
    templates,
    course.id,
    gradeOrLevel,
    frameworkId
  );

  const cfg = getCourseDurationConfig(course);
  const resolvedDurationMonths = Math.max(
    1,
    Math.min(
      36,
      Math.round(
        params.durationMonths ??
          template?.defaultDurationMonths ??
          cfg.defaultDurationMonths
      )
    )
  );
  const resolvedStartDateIso = isValidIsoDate(params.startDateIso)
    ? params.startDateIso
    : todayIsoDate();
  const resolvedSessionsPerWeek = Math.max(
    1,
    Math.min(
      14,
      Math.round(
        params.sessionsPerWeek ??
          template?.recommendedSessionsPerWeek ??
          cfg.recommendedSessionsPerWeek
      )
    )
  );
  const resolvedHoursPerWeek = Number(
    Math.max(
      1,
      Math.min(
        40,
        params.hoursPerWeek ??
          template?.expectedHoursPerWeek ??
          cfg.expectedHoursPerWeek
      )
    ).toFixed(1)
  );

  let generatedPlan = template
    ? generateIndividualizedCurriculumPlan({
        course,
        template,
        durationMonths: resolvedDurationMonths,
        startDateIso: resolvedStartDateIso,
        sessionsPerWeek: resolvedSessionsPerWeek,
        hoursPerWeek: resolvedHoursPerWeek,
      })
    : null;

  if (generatedPlan && historicalRecords && historicalRecords.length > 0) {
    generatedPlan = applyHistoricalProgressToPlan(generatedPlan, historicalRecords);
  }

  const assignedTeacherIds = sanitizeUidList(
    student.assignedTeacherIds,
    BLUEPRINT_LIMITS.student.maxAssignedTeachers
  );
  const learnerAccessUids = sanitizeUidList(
    student.learnerAccessUids,
    BLUEPRINT_LIMITS.student.maxLearnerAccessUids
  );

  const enrollmentRef = doc(collection(db, 'studentEnrollments'));
  const curriculumRef = template ? doc(collection(db, 'studentCurricula')) : null;
  const studentTopics = generatedPlan ? generatedPlan.topics : [];
  const stats = generatedPlan
    ? {
        completedTopicsCount: generatedPlan.completedTopicsCount,
        totalTopicsCount: generatedPlan.totalTopicsCount,
        progressPercent: generatedPlan.progressPercent,
        plannedProgressPercent: generatedPlan.plannedProgressPercent,
      }
    : {
        completedTopicsCount: 0,
        totalTopicsCount: 0,
        progressPercent: 0,
        plannedProgressPercent: 0,
      };
  const ownerTeacherId = student.teacherId || staffUid;
  const adminAccessUids = await fetchActiveAdminUidsBestEffort();
  const migratedNowIso = migrationSource ? new Date().toISOString() : undefined;

  try {
    const batch = writeBatch(db);

    const enrollmentPayload: Record<string, unknown> = {
      teacherId: ownerTeacherId,
      studentId: student.id,
      studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
      courseId: course.id,
      courseTitle: clampStr(course.title, BLUEPRINT_LIMITS.studentEnrollment.courseTitleMax),
      division: course.division,
      category: clampStr(course.category, BLUEPRINT_LIMITS.studentEnrollment.categoryMax),
      gradeOrLevel: clampStr(gradeOrLevel, BLUEPRINT_LIMITS.studentEnrollment.gradeOrLevelMax),
      frameworkId,
      hasMatchingTemplate: Boolean(template),
      needsTemplateAttention: !template,
      templateMatchNote: clampStr(matchReason, BLUEPRINT_LIMITS.studentEnrollment.templateMatchNoteMax),
      status: EnrollmentStatus.ACTIVE,
      enrolledDateIso: resolvedStartDateIso,
      durationMonths: resolvedDurationMonths,
      startDateIso: resolvedStartDateIso,
      ...(generatedPlan
        ? { expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso }
        : {}),
      sessionsPerWeek: resolvedSessionsPerWeek,
      hoursPerWeek: resolvedHoursPerWeek,
      plannedProgressPercent: stats.plannedProgressPercent,
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      customizedManually: false,
      reviewPendingGradeChange: false,
      enrolmentSource: 'staff',
      ...(migratedNowIso ? { migratedAtIso: migratedNowIso } : {}),
      ...(migrationSource
        ? {
            migrationSource: clampStr(migrationSource, 60),
            migrationNeedsConfirmation: false,
          }
        : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (curriculumRef) enrollmentPayload.curriculumId = curriculumRef.id;
    if (assignedTeacherIds.length > 0) enrollmentPayload.assignedTeacherIds = assignedTeacherIds;
    if (learnerAccessUids.length > 0) enrollmentPayload.learnerAccessUids = learnerAccessUids;
    if (adminAccessUids.length > 0) enrollmentPayload.adminAccessUids = adminAccessUids;

    batch.set(enrollmentRef, enrollmentPayload);

    if (template && curriculumRef && generatedPlan) {
      const curriculumPayload: Record<string, unknown> = {
        teacherId: ownerTeacherId,
        studentId: student.id,
        studentName: clampStr(student.fullName, BLUEPRINT_LIMITS.student.fullNameMax),
        enrollmentId: enrollmentRef.id,
        courseId: course.id,
        courseTitle: clampStr(course.title, BLUEPRINT_LIMITS.studentCurriculum.courseTitleMax),
        division: course.division,
        category: clampStr(course.category, BLUEPRINT_LIMITS.studentCurriculum.categoryMax),
        gradeOrLevel: clampStr(gradeOrLevel, BLUEPRINT_LIMITS.studentCurriculum.gradeOrLevelMax),
        frameworkId,
        templateId: template.id,
        templateVersion: template.version,
        termOrDuration: generatedPlan.termOrDuration,
        durationMonths: generatedPlan.durationMonths,
        startDateIso: generatedPlan.startDateIso,
        expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso,
        sessionsPerWeek: generatedPlan.sessionsPerWeek,
        hoursPerWeek: generatedPlan.hoursPerWeek,
        plannedProgressPercent: generatedPlan.plannedProgressPercent,
        scheduleVersion: 1,
        ...(migratedNowIso ? { migratedAtIso: migratedNowIso } : {}),
        learningObjectives: clampStr(
          template.learningObjectives,
          BLUEPRINT_LIMITS.studentCurriculum.learningObjectivesMax
        ),
        expectedOutcomes: clampStr(
          template.expectedOutcomes,
          BLUEPRINT_LIMITS.studentCurriculum.expectedOutcomesMax
        ),
        paceStatus: 'on_track',
        paceAdjustmentNotes: '',
        customizedManually: false,
        reviewPendingGradeChange: false,
        status: 'active',
        modules: sanitizeModules(generatedPlan.modules, `cur_${curriculumRef.id.slice(0, 6)}`),
        topics: sanitizeStudentTopics(studentTopics, `cur_${curriculumRef.id.slice(0, 6)}`),
        completedTopicsCount: stats.completedTopicsCount,
        totalTopicsCount: stats.totalTopicsCount,
        progressPercent: stats.progressPercent,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (assignedTeacherIds.length > 0) curriculumPayload.assignedTeacherIds = assignedTeacherIds;
      if (learnerAccessUids.length > 0) curriculumPayload.learnerAccessUids = learnerAccessUids;
      if (adminAccessUids.length > 0) curriculumPayload.adminAccessUids = adminAccessUids;

      batch.set(curriculumRef, curriculumPayload);
    }

    await batch.commit();

    return {
      enrollmentId: enrollmentRef.id,
      curriculumId: curriculumRef?.id,
      hasMatchingTemplate: Boolean(template),
      message: template && generatedPlan
        ? `Enrolled ${student.fullName} in ${course.title} (${resolvedDurationMonths}-month individualized schedule from ${generatedPlan.startDateIso} to ${generatedPlan.expectedCompletionDateIso}).`
        : `Enrolled ${student.fullName} in ${course.title} (${gradeOrLevel}), but no matching curriculum template exists yet. Admin/teacher review is required.`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'studentEnrollments');
  }
}

export async function assignTemplateToExistingEnrollment(params: {
  enrollment: StudentEnrollment;
  template: CurriculumTemplate;
  course?: CatalogCourse | null;
  existingCurriculum?: StudentCurriculum;
  preserveCompletedTopics?: boolean;
  newGradeOrLevel?: string;
  newFrameworkId?: CurriculumFrameworkId;
  durationMonths?: number;
  startDateIso?: string;
  sessionsPerWeek?: number;
  hoursPerWeek?: number;
  historicalRecords?: HistoricalMatchRecord[];
  migrationSource?: string;
}): Promise<string> {
  const {
    enrollment,
    template,
    course,
    existingCurriculum,
    preserveCompletedTopics = true,
    newGradeOrLevel,
    newFrameworkId,
    historicalRecords,
    migrationSource,
  } = params;

  const targetGrade = newGradeOrLevel ?? enrollment.gradeOrLevel;
  const targetFramework = newFrameworkId ?? enrollment.frameworkId;
  const cfg = getCourseDurationConfig(course ?? undefined);

  const resolvedDurationMonths = Math.max(
    1,
    Math.min(
      36,
      Math.round(
        params.durationMonths ??
          enrollment.durationMonths ??
          existingCurriculum?.durationMonths ??
          template.defaultDurationMonths ??
          cfg.defaultDurationMonths
      )
    )
  );
  const resolvedStartDateIso = isValidIsoDate(params.startDateIso)
    ? params.startDateIso
    : isValidIsoDate(enrollment.startDateIso)
    ? enrollment.startDateIso
    : isValidIsoDate(enrollment.enrolledDateIso)
    ? enrollment.enrolledDateIso
    : todayIsoDate();
  const resolvedSessionsPerWeek = Math.max(
    1,
    Math.min(
      14,
      Math.round(
        params.sessionsPerWeek ??
          enrollment.sessionsPerWeek ??
          existingCurriculum?.sessionsPerWeek ??
          template.recommendedSessionsPerWeek ??
          cfg.recommendedSessionsPerWeek
      )
    )
  );
  const resolvedHoursPerWeek = Number(
    Math.max(
      1,
      Math.min(
        40,
        params.hoursPerWeek ??
          enrollment.hoursPerWeek ??
          existingCurriculum?.hoursPerWeek ??
          template.expectedHoursPerWeek ??
          cfg.expectedHoursPerWeek
      )
    ).toFixed(1)
  );

  let generatedPlan = generateIndividualizedCurriculumPlan({
    course,
    template,
    durationMonths: resolvedDurationMonths,
    startDateIso: resolvedStartDateIso,
    sessionsPerWeek: resolvedSessionsPerWeek,
    hoursPerWeek: resolvedHoursPerWeek,
    preservedTopics: preserveCompletedTopics ? existingCurriculum?.topics ?? [] : [],
  });
  if (historicalRecords && historicalRecords.length > 0) {
    generatedPlan = applyHistoricalProgressToPlan(generatedPlan, historicalRecords);
  }
  const migratedNowIso = migrationSource ? new Date().toISOString() : undefined;

  try {
    const batch = writeBatch(db);
    let curriculumId = existingCurriculum?.id ?? enrollment.curriculumId;

    if (existingCurriculum) {
      batch.update(doc(db, 'studentCurricula', existingCurriculum.id), {
        gradeOrLevel: clampStr(targetGrade, BLUEPRINT_LIMITS.studentCurriculum.gradeOrLevelMax),
        frameworkId: targetFramework,
        templateId: template.id,
        templateVersion: template.version,
        termOrDuration: generatedPlan.termOrDuration,
        durationMonths: generatedPlan.durationMonths,
        startDateIso: generatedPlan.startDateIso,
        expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso,
        sessionsPerWeek: generatedPlan.sessionsPerWeek,
        hoursPerWeek: generatedPlan.hoursPerWeek,
        plannedProgressPercent: generatedPlan.plannedProgressPercent,
        scheduleVersion: Math.max(1, (existingCurriculum.scheduleVersion ?? 0) + 1),
        ...(migratedNowIso ? { migratedAtIso: migratedNowIso } : {}),
        learningObjectives: clampStr(
          template.learningObjectives,
          BLUEPRINT_LIMITS.studentCurriculum.learningObjectivesMax
        ),
        expectedOutcomes: clampStr(
          template.expectedOutcomes,
          BLUEPRINT_LIMITS.studentCurriculum.expectedOutcomesMax
        ),
        modules: sanitizeModules(
          generatedPlan.modules,
          `cur_${existingCurriculum.id.slice(0, 6)}`
        ),
        topics: sanitizeStudentTopics(
          generatedPlan.topics,
          `cur_${existingCurriculum.id.slice(0, 6)}`
        ),
        completedTopicsCount: generatedPlan.completedTopicsCount,
        totalTopicsCount: generatedPlan.totalTopicsCount,
        progressPercent: generatedPlan.progressPercent,
        customizedManually: false,
        reviewPendingGradeChange: false,
        updatedAt: serverTimestamp(),
      });
      curriculumId = existingCurriculum.id;
    } else {
      const curRef = doc(collection(db, 'studentCurricula'));
      curriculumId = curRef.id;
      const curPayload: Record<string, unknown> = {
        teacherId: enrollment.teacherId,
        studentId: enrollment.studentId,
        studentName: enrollment.studentName,
        enrollmentId: enrollment.id,
        courseId: enrollment.courseId,
        courseTitle: enrollment.courseTitle,
        division: enrollment.division,
        category: enrollment.category,
        gradeOrLevel: clampStr(targetGrade, BLUEPRINT_LIMITS.studentCurriculum.gradeOrLevelMax),
        frameworkId: targetFramework,
        templateId: template.id,
        templateVersion: template.version,
        termOrDuration: generatedPlan.termOrDuration,
        durationMonths: generatedPlan.durationMonths,
        startDateIso: generatedPlan.startDateIso,
        expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso,
        sessionsPerWeek: generatedPlan.sessionsPerWeek,
        hoursPerWeek: generatedPlan.hoursPerWeek,
        plannedProgressPercent: generatedPlan.plannedProgressPercent,
        scheduleVersion: 1,
        ...(migratedNowIso ? { migratedAtIso: migratedNowIso } : {}),
        learningObjectives: clampStr(
          template.learningObjectives,
          BLUEPRINT_LIMITS.studentCurriculum.learningObjectivesMax
        ),
        expectedOutcomes: clampStr(
          template.expectedOutcomes,
          BLUEPRINT_LIMITS.studentCurriculum.expectedOutcomesMax
        ),
        paceStatus: 'on_track',
        paceAdjustmentNotes: '',
        customizedManually: false,
        reviewPendingGradeChange: false,
        status: enrollment.status === EnrollmentStatus.COMPLETED ? 'completed' : 'active',
        modules: sanitizeModules(generatedPlan.modules, `cur_${curRef.id.slice(0, 6)}`),
        topics: sanitizeStudentTopics(generatedPlan.topics, `cur_${curRef.id.slice(0, 6)}`),
        completedTopicsCount: generatedPlan.completedTopicsCount,
        totalTopicsCount: generatedPlan.totalTopicsCount,
        progressPercent: generatedPlan.progressPercent,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (enrollment.assignedTeacherIds?.length) {
        curPayload.assignedTeacherIds = enrollment.assignedTeacherIds;
      }
      if (enrollment.learnerAccessUids?.length) {
        curPayload.learnerAccessUids = enrollment.learnerAccessUids;
      }
      const adminAccessUids = enrollment.adminAccessUids?.length
        ? enrollment.adminAccessUids
        : await fetchActiveAdminUidsBestEffort();
      if (adminAccessUids.length > 0) {
        curPayload.adminAccessUids = adminAccessUids;
      }
      batch.set(curRef, curPayload);
    }

    batch.update(doc(db, 'studentEnrollments', enrollment.id), {
      gradeOrLevel: clampStr(targetGrade, BLUEPRINT_LIMITS.studentEnrollment.gradeOrLevelMax),
      frameworkId: targetFramework,
      curriculumId,
      hasMatchingTemplate: true,
      needsTemplateAttention: false,
      templateMatchNote: `Assigned ${generatedPlan.durationMonths}-month individualized scheme (${generatedPlan.startDateIso} to ${generatedPlan.expectedCompletionDateIso}) from template "${template.courseTitle}" v${template.version}.`,
      durationMonths: generatedPlan.durationMonths,
      startDateIso: generatedPlan.startDateIso,
      expectedCompletionDateIso: generatedPlan.expectedCompletionDateIso,
      sessionsPerWeek: generatedPlan.sessionsPerWeek,
      hoursPerWeek: generatedPlan.hoursPerWeek,
      plannedProgressPercent: generatedPlan.plannedProgressPercent,
      completedTopicsCount: generatedPlan.completedTopicsCount,
      totalTopicsCount: generatedPlan.totalTopicsCount,
      progressPercent: generatedPlan.progressPercent,
      customizedManually: false,
      reviewPendingGradeChange: false,
      ...(migratedNowIso ? { migratedAtIso: migratedNowIso } : {}),
      ...(migrationSource
        ? {
            migrationSource: clampStr(migrationSource, 60),
            migrationNeedsConfirmation: false,
          }
        : {}),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return curriculumId;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentEnrollments/${enrollment.id}`);
  }
}

export async function updateTopicProgress(
  curriculum: StudentCurriculum,
  topicId: string,
  patch: {
    completed?: boolean;
    status?: TopicProgressStatus;
    taughtDateIso?: string;
    targetDateIso?: string;
    lessonNotes?: string;
    understandingLevel?: UnderstandingLevel | '';
    customActivities?: string;
    assessmentScore?: string;
    assessmentOutcome?: string;
    paceAdjustedWeeks?: number;
  }
): Promise<void> {
  const nextTopics = curriculum.topics.map((t) => {
    if (t.topicId !== topicId) return t;
    let nextCompleted = patch.completed !== undefined ? patch.completed : t.completed;
    let nextStatus: TopicProgressStatus = patch.status ?? t.status ?? (nextCompleted ? 'completed' : 'pending');
    if (patch.status !== undefined) {
      nextCompleted = patch.status === 'completed';
    } else if (patch.completed !== undefined) {
      nextStatus = patch.completed ? 'completed' : 'pending';
    }
    return {
      ...t,
      completed: nextCompleted,
      status: nextStatus,
      taughtDateIso:
        patch.taughtDateIso !== undefined
          ? patch.taughtDateIso
          : nextCompleted && !t.taughtDateIso
          ? todayIsoDate()
          : t.taughtDateIso ?? '',
      ...(patch.targetDateIso !== undefined
        ? { targetDateIso: patch.targetDateIso }
        : t.targetDateIso
        ? { targetDateIso: t.targetDateIso }
        : {}),
      lessonNotes: patch.lessonNotes !== undefined ? patch.lessonNotes : t.lessonNotes ?? '',
      understandingLevel:
        patch.understandingLevel !== undefined
          ? patch.understandingLevel
          : t.understandingLevel ?? '',
      customActivities:
        patch.customActivities !== undefined
          ? patch.customActivities
          : t.customActivities ?? '',
      assessmentScore:
        patch.assessmentScore !== undefined
          ? patch.assessmentScore
          : t.assessmentScore ?? '',
      assessmentOutcome:
        patch.assessmentOutcome !== undefined
          ? patch.assessmentOutcome
          : t.assessmentOutcome ?? '',
      ...(patch.paceAdjustedWeeks !== undefined
        ? { paceAdjustedWeeks: patch.paceAdjustedWeeks }
        : t.paceAdjustedWeeks !== undefined
        ? { paceAdjustedWeeks: t.paceAdjustedWeeks }
        : {}),
    };
  });

  const cleanTopics = sanitizeStudentTopics(nextTopics, `cur_${curriculum.id.slice(0, 6)}`);
  const stats = computeTopicStats(cleanTopics);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studentCurricula', curriculum.id), {
      topics: cleanTopics,
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      plannedProgressPercent: stats.plannedProgressPercent,
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'studentEnrollments', curriculum.enrollmentId), {
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      plannedProgressPercent: stats.plannedProgressPercent,
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentCurricula/${curriculum.id}`);
  }
}

export async function addCustomCurriculumTopic(
  curriculum: StudentCurriculum,
  newTopic: Omit<CurriculumTopic, 'topicId'> & {
    targetDateIso?: string;
    isSupplementary?: boolean;
  }
): Promise<void> {
  if (curriculum.topics.length >= BLUEPRINT_LIMITS.studentCurriculum.maxTopics) {
    throw new Error(
      `A student scheme of work supports up to ${BLUEPRINT_LIMITS.studentCurriculum.maxTopics} topics.`
    );
  }
  const title = clampStr(newTopic.title, 240);
  if (!title) throw new Error('Topic title is required.');

  const added: StudentTopicProgress = {
    ...sanitizeTopics(
      [
        {
          ...newTopic,
          topicId: `custom_${Date.now().toString(36)}`,
          title,
        },
      ],
      `cur_${curriculum.id.slice(0, 6)}`
    )[0],
    completed: false,
    status: 'pending',
    taughtDateIso: '',
    lessonNotes: '',
    understandingLevel: '',
    customActivities: '',
    ...(isValidIsoDate(newTopic.targetDateIso) ? { targetDateIso: newTopic.targetDateIso } : {}),
    ...(newTopic.isSupplementary ? { isSupplementary: true } : {}),
  };

  const nextTopics = [...curriculum.topics, added];
  const stats = computeTopicStats(nextTopics);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studentCurricula', curriculum.id), {
      topics: sanitizeStudentTopics(nextTopics, `cur_${curriculum.id.slice(0, 6)}`),
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      plannedProgressPercent: stats.plannedProgressPercent,
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'studentEnrollments', curriculum.enrollmentId), {
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      plannedProgressPercent: stats.plannedProgressPercent,
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentCurricula/${curriculum.id}`);
  }
}

export async function updateCurriculumPaceAndNotes(
  curriculum: StudentCurriculum,
  updates: {
    paceStatus: CurriculumPaceStatus;
    paceAdjustmentNotes: string;
  }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studentCurricula', curriculum.id), {
      paceStatus: updates.paceStatus,
      paceAdjustmentNotes: clampStr(
        updates.paceAdjustmentNotes,
        BLUEPRINT_LIMITS.studentCurriculum.paceNotesMax
      ),
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'studentEnrollments', curriculum.enrollmentId), {
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentCurricula/${curriculum.id}`);
  }
}

export async function changeCurriculumDuration(params: {
  curriculum: StudentCurriculum;
  newDurationMonths: number;
  newSessionsPerWeek?: number;
  newHoursPerWeek?: number;
  rescheduleFromDateIso?: string;
}): Promise<{ expectedCompletionDateIso: string }> {
  const recalculated = recalculateCurriculumForDurationChange({
    curriculum: params.curriculum,
    newDurationMonths: params.newDurationMonths,
    newSessionsPerWeek: params.newSessionsPerWeek,
    newHoursPerWeek: params.newHoursPerWeek,
    rescheduleFromDateIso: params.rescheduleFromDateIso,
  });

  const cleanTopics = sanitizeStudentTopics(
    recalculated.topics,
    `cur_${params.curriculum.id.slice(0, 6)}`
  );
  const cleanModules = sanitizeModules(
    recalculated.modules,
    `cur_${params.curriculum.id.slice(0, 6)}`
  );

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studentCurricula', params.curriculum.id), {
      termOrDuration: recalculated.termOrDuration,
      durationMonths: recalculated.durationMonths,
      startDateIso: recalculated.startDateIso,
      expectedCompletionDateIso: recalculated.expectedCompletionDateIso,
      sessionsPerWeek: recalculated.sessionsPerWeek,
      hoursPerWeek: recalculated.hoursPerWeek,
      plannedProgressPercent: recalculated.plannedProgressPercent,
      scheduleVersion: Math.max(1, (params.curriculum.scheduleVersion ?? 1) + 1),
      modules: cleanModules,
      topics: cleanTopics,
      completedTopicsCount: recalculated.completedTopicsCount,
      totalTopicsCount: recalculated.totalTopicsCount,
      progressPercent: recalculated.progressPercent,
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'studentEnrollments', params.curriculum.enrollmentId), {
      durationMonths: recalculated.durationMonths,
      startDateIso: recalculated.startDateIso,
      expectedCompletionDateIso: recalculated.expectedCompletionDateIso,
      sessionsPerWeek: recalculated.sessionsPerWeek,
      hoursPerWeek: recalculated.hoursPerWeek,
      plannedProgressPercent: recalculated.plannedProgressPercent,
      completedTopicsCount: recalculated.completedTopicsCount,
      totalTopicsCount: recalculated.totalTopicsCount,
      progressPercent: recalculated.progressPercent,
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { expectedCompletionDateIso: recalculated.expectedCompletionDateIso };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentCurricula/${params.curriculum.id}`);
  }
}

export async function rescheduleCurriculumFutureTopics(params: {
  curriculum: StudentCurriculum;
  shiftDays?: number;
  rescheduleFromDateIso?: string;
}): Promise<void> {
  const shiftDays = Math.round(params.shiftDays ?? 7);
  const fromIso = isValidIsoDate(params.rescheduleFromDateIso)
    ? params.rescheduleFromDateIso
    : todayIsoDate();

  const updatedTopics = params.curriculum.topics.map((t) => {
    if (t.completed || t.status === 'completed' || t.status === 'in_progress') {
      return t;
    }
    const baseDate = isValidIsoDate(t.targetDateIso) ? t.targetDateIso : fromIso;
    const shiftedDate =
      baseDate >= fromIso ? addDaysIso(baseDate, shiftDays) : addDaysIso(fromIso, Math.max(0, shiftDays));
    const shiftedEnd = isValidIsoDate(t.targetEndDateIso)
      ? addDaysIso(t.targetEndDateIso >= fromIso ? t.targetEndDateIso : fromIso, Math.max(0, shiftDays))
      : shiftedDate;
    return {
      ...t,
      targetDateIso: shiftedDate,
      targetEndDateIso: shiftedEnd >= shiftedDate ? shiftedEnd : shiftedDate,
    };
  });

  const cleanTopics = sanitizeStudentTopics(updatedTopics, `cur_${params.curriculum.id.slice(0, 6)}`);
  const stats = computeTopicStats(cleanTopics);
  const latestTarget = cleanTopics.reduce<string>((mx, t) => {
    const candidate = t.targetEndDateIso || t.targetDateIso || '';
    return isValidIsoDate(candidate) && candidate > mx ? candidate : mx;
  }, params.curriculum.expectedCompletionDateIso || '');

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studentCurricula', params.curriculum.id), {
      topics: cleanTopics,
      ...(isValidIsoDate(latestTarget) ? { expectedCompletionDateIso: latestTarget } : {}),
      plannedProgressPercent: stats.plannedProgressPercent,
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      scheduleVersion: Math.max(1, (params.curriculum.scheduleVersion ?? 1) + 1),
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'studentEnrollments', params.curriculum.enrollmentId), {
      ...(isValidIsoDate(latestTarget) ? { expectedCompletionDateIso: latestTarget } : {}),
      plannedProgressPercent: stats.plannedProgressPercent,
      completedTopicsCount: stats.completedTopicsCount,
      totalTopicsCount: stats.totalTopicsCount,
      progressPercent: stats.progressPercent,
      customizedManually: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentCurricula/${params.curriculum.id}`);
  }
}

export async function runAutoMigrationForReadyEnrollments(params: {
  items: AutoReadyMigrationItem[];
}): Promise<{ migratedCount: number; skippedCount: number }> {
  let migratedCount = 0;
  let skippedCount = 0;

  for (const item of params.items) {
    if (isCurriculumAlreadyMigrated(item.enrollment, item.existingCurriculum)) {
      skippedCount += 1;
      continue;
    }

    await assignTemplateToExistingEnrollment({
      enrollment: item.enrollment,
      template: item.template,
      course: item.course,
      existingCurriculum: item.existingCurriculum,
      preserveCompletedTopics: true,
      durationMonths: item.durationMonths,
      startDateIso: item.startDateIso,
      sessionsPerWeek: item.sessionsPerWeek,
      hoursPerWeek: item.hoursPerWeek,
      historicalRecords: item.matchedHistoricalRecords,
      migrationSource: 'auto_migration',
    });
    migratedCount += 1;
  }

  return { migratedCount, skippedCount };
}

export async function confirmAndMigrateIncompleteRecord(params: {
  staffUid: string;
  item: NeedsConfirmationMigrationItem;
  course: CatalogCourse;
  template: CurriculumTemplate;
  durationMonths: number;
  startDateIso: string;
  sessionsPerWeek: number;
  hoursPerWeek: number;
  existingEnrollments: StudentEnrollment[];
  classReports: ClassReport[];
  lessonPlans: LessonPlan[];
  homework: Homework[];
}): Promise<string> {
  const {
    staffUid,
    item,
    course,
    template,
    durationMonths,
    startDateIso,
    sessionsPerWeek,
    hoursPerWeek,
    existingEnrollments,
    classReports,
    lessonPlans,
    homework,
  } = params;

  const historicalRecords = collectHistoricalRecordsForStudent({
    studentId: item.student.id,
    subjectHint: course.legacySubject,
    classReports,
    lessonPlans,
    homework,
  });

  if (item.kind === 'existing_enrollment' && item.enrollment) {
    return assignTemplateToExistingEnrollment({
      enrollment: item.enrollment,
      template,
      course,
      existingCurriculum: item.existingCurriculum,
      preserveCompletedTopics: true,
      durationMonths,
      startDateIso,
      sessionsPerWeek,
      hoursPerWeek,
      historicalRecords,
      migrationSource: 'admin_confirmed_enrollment',
    });
  }

  const res = await enrollStudentInCourse({
    staffUid,
    student: item.student,
    course,
    gradeOrLevel: template.gradeOrLevel,
    frameworkId:
      template.frameworkId === 'universal'
        ? item.student.curriculumFrameworkId ?? CurriculumFrameworkId.NG_NERDC
        : (template.frameworkId as CurriculumFrameworkId),
    templates: [template],
    existingEnrollments,
    durationMonths,
    startDateIso,
    sessionsPerWeek,
    hoursPerWeek,
    historicalRecords,
    migrationSource: 'admin_confirmed_legacy',
  });
  return res.curriculumId ?? res.enrollmentId;
}

export async function updateEnrollmentStatus(
  enrollment: StudentEnrollment,
  nextStatus: EnrollmentStatus
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studentEnrollments', enrollment.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (enrollment.curriculumId) {
      const curStatus =
        nextStatus === EnrollmentStatus.COMPLETED
          ? 'completed'
          : nextStatus === EnrollmentStatus.ARCHIVED
          ? 'archived'
          : 'active';
      batch.update(doc(db, 'studentCurricula', enrollment.curriculumId), {
        status: curStatus,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentEnrollments/${enrollment.id}`);
  }
}

export async function flagStudentEnrollmentsForGradeChange(params: {
  studentId: string;
  previousGradeOrLevel: string;
  enrollments: StudentEnrollment[];
}): Promise<void> {
  const { studentId, previousGradeOrLevel, enrollments } = params;
  const active = enrollments.filter(
    (e) =>
      e.studentId === studentId &&
      (e.status === EnrollmentStatus.ACTIVE || e.status === EnrollmentStatus.PAUSED)
  );
  if (active.length === 0) return;

  try {
    const batch = writeBatch(db);
    for (const enr of active) {
      batch.update(doc(db, 'studentEnrollments', enr.id), {
        reviewPendingGradeChange: true,
        previousGradeOrLevel: clampStr(
          previousGradeOrLevel || enr.gradeOrLevel,
          BLUEPRINT_LIMITS.studentEnrollment.gradeOrLevelMax
        ),
        updatedAt: serverTimestamp(),
      });
      if (enr.curriculumId) {
        batch.update(doc(db, 'studentCurricula', enr.curriculumId), {
          reviewPendingGradeChange: true,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'studentEnrollments');
  }
}

export async function resolveGradeChangeKeepCurrent(
  enrollment: StudentEnrollment
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'studentEnrollments', enrollment.id), {
      reviewPendingGradeChange: false,
      updatedAt: serverTimestamp(),
    });
    if (enrollment.curriculumId) {
      batch.update(doc(db, 'studentCurricula', enrollment.curriculumId), {
        reviewPendingGradeChange: false,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `studentEnrollments/${enrollment.id}`);
  }
}
