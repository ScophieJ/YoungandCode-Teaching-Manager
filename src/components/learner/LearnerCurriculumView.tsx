import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
} from 'lucide-react';
import { CURRICULUM_FRAMEWORKS, getGradeDisplayLabel } from '../../lib/courseCatalogueData';
import {
  CARD_CLASS,
  ELEVATED_CARD_CLASS,
  LAVENDER_PANEL_CLASS,
  SUBTLE_SURFACE_CLASS,
  TAB_STRIP_CLASS,
} from '../../lib/uiTokens';
import { getCourseCategoryAsset } from '../../lib/visualAssets';
import {
  EnrollmentStatus,
  type CurriculumPaceStatus,
  type Student,
  type StudentCurriculum,
  type StudentEnrollment,
} from '../../types/teaching';

interface LearnerCurriculumViewProps {
  linkedStudents: Student[];
  enrollments: StudentEnrollment[];
  curricula: StudentCurriculum[];
  initialEnrollmentId?: string | null;
}

const PACE_LABELS: Record<CurriculumPaceStatus, string> = {
  on_track: 'On Track',
  accelerated: 'Accelerated Pace',
  needs_reinforcement: 'Extra Reinforcement',
};

const PACE_CLASSES: Record<CurriculumPaceStatus, string> = {
  on_track:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  accelerated:
    'bg-[#F3E8FF] text-[#4C1D95] border-[#6D28D9]/25 dark:bg-[#6D28D9]/25 dark:text-[#DDD6FE] dark:border-[#A78BFA]/30',
  needs_reinforcement:
    'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/25 dark:bg-[#F97316]/20 dark:text-[#FDBA74] dark:border-[#FB923C]/30',
};

export function LearnerCurriculumView({
  linkedStudents,
  enrollments,
  curricula,
  initialEnrollmentId,
}: LearnerCurriculumViewProps) {
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string>('');
  const [expandedTopicId, setExpandedTopicId] = useState<string | null>(null);
  const [topicViewFilter, setTopicViewFilter] = useState<
    'all' | 'upcoming' | 'assessments' | 'completed'
  >('all');

  const sortedEnrollments = useMemo(
    () =>
      [...enrollments].sort((a, b) => {
        if (a.status === EnrollmentStatus.ACTIVE && b.status !== EnrollmentStatus.ACTIVE) {
          return -1;
        }
        if (a.status !== EnrollmentStatus.ACTIVE && b.status === EnrollmentStatus.ACTIVE) {
          return 1;
        }
        return a.courseTitle.localeCompare(b.courseTitle);
      }),
    [enrollments]
  );

  useEffect(() => {
    if (
      initialEnrollmentId &&
      sortedEnrollments.some((e) => e.id === initialEnrollmentId)
    ) {
      setSelectedEnrollmentId(initialEnrollmentId);
    }
  }, [initialEnrollmentId, sortedEnrollments]);

  useEffect(() => {
    if (
      sortedEnrollments.length > 0 &&
      !sortedEnrollments.some((e) => e.id === selectedEnrollmentId)
    ) {
      setSelectedEnrollmentId(sortedEnrollments[0].id);
    } else if (sortedEnrollments.length === 0) {
      setSelectedEnrollmentId('');
    }
  }, [sortedEnrollments, selectedEnrollmentId]);

  const selectedEnrollment = useMemo(
    () => sortedEnrollments.find((e) => e.id === selectedEnrollmentId) ?? null,
    [sortedEnrollments, selectedEnrollmentId]
  );

  const selectedCurriculum = useMemo(() => {
    if (!selectedEnrollment) return null;
    return (
      curricula.find(
        (c) => c.id === selectedEnrollment.curriculumId || c.enrollmentId === selectedEnrollment.id
      ) ?? null
    );
  }, [curricula, selectedEnrollment]);

  if (linkedStudents.length === 0) {
    return (
      <div className={`${CARD_CLASS} p-8 text-center text-sm text-slate-500 dark:text-slate-400`}>
        Link a student profile from your dashboard to view enrolled courses and weekly schemes of work.
      </div>
    );
  }

  const courseAsset = selectedEnrollment
    ? getCourseCategoryAsset(selectedEnrollment.division, selectedEnrollment.category)
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#172033] dark:text-white tracking-tight flex items-center gap-2.5">
          <Layers className="w-5 h-5 sm:w-6 sm:h-6 text-[#6D28D9] dark:text-[#C4B5FD] shrink-0" />
          Enrolled Courses &amp; Schemes of Work
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
          Track active courses, structured weekly topics, practical activities, and teacher progress updates.
        </p>
      </div>

      {sortedEnrollments.length === 0 ? (
        <div className={`${CARD_CLASS} p-8 text-center space-y-2`}>
          <BookOpen className="w-8 h-8 text-[#6D28D9]/50 mx-auto" />
          <p className="text-sm font-semibold text-[#172033] dark:text-slate-100">
            No Courses Enrolled Yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Your instructor will enroll courses and publish your weekly scheme of work here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Course Selector List (no border-l-4 stripe) */}
          <div className={`lg:col-span-4 ${CARD_CLASS} p-2 space-y-1.5 self-start`}>
            {sortedEnrollments.map((enr) => {
              const active = enr.id === selectedEnrollmentId;
              return (
                <button
                  key={enr.id}
                  type="button"
                  onClick={() => {
                    setSelectedEnrollmentId(enr.id);
                    setExpandedTopicId(null);
                  }}
                  className={`w-full text-left p-3.5 rounded-xl space-y-2 transition-all ${
                    active
                      ? 'bg-[#F3E8FF]/90 dark:bg-[#6D28D9]/22 ring-1 ring-inset ring-[#6D28D9]/35'
                      : 'hover:bg-[#F8F7FC] dark:hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-sm font-bold ${
                        active ? 'text-[#4C1D95] dark:text-white' : 'text-[#172033] dark:text-white'
                      }`}
                    >
                      {enr.courseTitle}
                    </p>
                    <span className="text-[11px] font-semibold capitalize text-slate-500 dark:text-slate-400 shrink-0">
                      {enr.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {enr.studentName} · {getGradeDisplayLabel(enr.gradeOrLevel, enr.frameworkId)}
                  </p>
                  <div className="flex items-center gap-2 text-xs">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#6D28D9] to-[#F97316]"
                        style={{ width: `${enr.progressPercent}%` }}
                      />
                    </div>
                    <span className="font-mono tabular-nums font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
                      {enr.progressPercent}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Scheme Details */}
          <div className="lg:col-span-8 space-y-5">
            {selectedEnrollment && (
              <div className={`${ELEVATED_CARD_CLASS} overflow-hidden`}>
                {courseAsset && (
                  <div
                    className={`relative h-36 sm:h-44 bg-gradient-to-br ${courseAsset.fallbackGradient}`}
                  >
                    <img
                      src={courseAsset.src}
                      alt={courseAsset.alt}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#172033]/90 via-[#172033]/35 to-transparent" />
                    <div className="absolute bottom-3 sm:bottom-4 left-4 sm:left-5 right-4 sm:right-5 flex flex-wrap items-end justify-between gap-2 sm:gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FDBA74]">
                          {selectedEnrollment.category}
                        </p>
                        <h2 className="text-lg sm:text-xl font-bold text-white mt-0.5">
                          {selectedEnrollment.courseTitle}
                        </h2>
                      </div>
                      {selectedCurriculum && (
                        <span
                          className={`px-2.5 py-1 text-xs font-semibold rounded-lg border shrink-0 ${
                            PACE_CLASSES[selectedCurriculum.paceStatus]
                          }`}
                        >
                          {PACE_LABELS[selectedCurriculum.paceStatus]}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span>
                      {selectedEnrollment.studentName} ·{' '}
                      {getGradeDisplayLabel(
                        selectedEnrollment.gradeOrLevel,
                        selectedEnrollment.frameworkId
                      )}{' '}
                      ({CURRICULUM_FRAMEWORKS[selectedEnrollment.frameworkId]?.shortLabel})
                    </span>
                    {selectedCurriculum?.startDateIso &&
                      selectedCurriculum?.expectedCompletionDateIso && (
                        <span className="font-mono text-[11px] text-[#6D28D9] dark:text-[#C4B5FD]">
                          {selectedCurriculum.startDateIso} -&gt;{' '}
                          {selectedCurriculum.expectedCompletionDateIso} ·{' '}
                          {selectedCurriculum.sessionsPerWeek ?? 2}x/wk (
                          {selectedCurriculum.hoursPerWeek ?? 3}h/wk)
                        </span>
                      )}
                  </div>

                  {selectedCurriculum ? (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-slate-600 dark:text-slate-300 font-medium">
                            {selectedCurriculum.termOrDuration}
                          </span>
                          <span className="font-mono tabular-nums font-bold text-[#172033] dark:text-white">
                            {selectedCurriculum.completedTopicsCount} /{' '}
                            {selectedCurriculum.totalTopicsCount} Topics Completed (Actual{' '}
                            {selectedCurriculum.progressPercent}%
                            {selectedCurriculum.plannedProgressPercent !== undefined
                              ? ` · Planned ${selectedCurriculum.plannedProgressPercent}%`
                              : ''}
                            )
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[#F3E8FF] dark:bg-slate-800 overflow-hidden relative">
                          {selectedCurriculum.plannedProgressPercent !== undefined && (
                            <div
                              className="absolute inset-y-0 left-0 bg-slate-300/80 dark:bg-slate-600/60"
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

                      {(() => {
                        const activeTopic =
                          selectedCurriculum.topics.find((t) => t.status === 'in_progress') ??
                          selectedCurriculum.topics.find((t) => !t.completed);
                        if (!activeTopic) return null;
                        return (
                          <div className={`${LAVENDER_PANEL_CLASS} p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs`}>
                            <div>
                              <p className="font-bold text-[#4C1D95] dark:text-[#DDD6FE]">
                                Current Module &amp; Active Topic: {activeTopic.moduleTitle}
                              </p>
                              <p className="text-slate-700 dark:text-slate-200 mt-0.5">
                                Week {activeTopic.weekNumber}: {activeTopic.title}
                              </p>
                            </div>
                            {activeTopic.targetDateIso && (
                              <span className="font-mono text-[11px] text-[#6D28D9] dark:text-[#C4B5FD]">
                                Target {activeTopic.targetDateIso}
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      {(selectedCurriculum.learningObjectives ||
                        selectedCurriculum.expectedOutcomes) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                          {selectedCurriculum.learningObjectives && (
                            <div className={`${SUBTLE_SURFACE_CLASS} p-3.5`}>
                              <p className="font-bold text-[#172033] dark:text-slate-200 mb-1">
                                Course Goals &amp; Objectives
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">
                                {selectedCurriculum.learningObjectives}
                              </p>
                            </div>
                          )}
                          {selectedCurriculum.expectedOutcomes && (
                            <div className={`${SUBTLE_SURFACE_CLASS} p-3.5`}>
                              <p className="font-bold text-[#172033] dark:text-slate-200 mb-1">
                                Expected Learning Outcomes
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">
                                {selectedCurriculum.expectedOutcomes}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {selectedCurriculum.paceAdjustmentNotes && (
                        <div className={`${LAVENDER_PANEL_CLASS} p-3.5 text-xs text-[#4C1D95] dark:text-[#DDD6FE]`}>
                          <span className="font-bold">Instructor Pace Note: </span>
                          {selectedCurriculum.paceAdjustmentNotes}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className={`${SUBTLE_SURFACE_CLASS} p-4 text-xs text-slate-600 dark:text-slate-300`}>
                      The weekly scheme of work for this enrollment is currently being prepared by your instructor.
                    </div>
                  )}
                </div>
              </div>
            )}

            {selectedCurriculum && (
              <div className="space-y-3">
                <div className={TAB_STRIP_CLASS}>
                  {(
                    [
                      { id: 'all', label: `Weekly Plan (${selectedCurriculum.topics.length})` },
                      {
                        id: 'upcoming',
                        label: `Upcoming (${
                          selectedCurriculum.topics.filter((t) => !t.completed).length
                        })`,
                      },
                      {
                        id: 'assessments',
                        label: `Projects & Assessments (${
                          selectedCurriculum.topics.filter(
                            (t) =>
                              t.topicKind === 'project' ||
                              t.topicKind === 'assessment' ||
                              Boolean(t.projects) ||
                              Boolean(t.assessmentTasks)
                          ).length
                        })`,
                      },
                      {
                        id: 'completed',
                        label: `Completed (${
                          selectedCurriculum.topics.filter((t) => t.completed).length
                        })`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTopicViewFilter(tab.id)}
                      className={`px-3 py-1.5 min-h-[38px] sm:min-h-[34px] text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                        topicViewFilter === tab.id
                          ? 'bg-[#6D28D9] text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-[#F3E8FF]/60 dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

              <div className={`${CARD_CLASS} divide-y divide-[#6D28D9]/8 dark:divide-white/8 overflow-hidden`}>
                {selectedCurriculum.topics
                  .filter((t) => {
                    if (topicViewFilter === 'upcoming') return !t.completed;
                    if (topicViewFilter === 'completed') return t.completed;
                    if (topicViewFilter === 'assessments') {
                      return (
                        t.topicKind === 'project' ||
                        t.topicKind === 'assessment' ||
                        Boolean(t.projects) ||
                        Boolean(t.assessmentTasks)
                      );
                    }
                    return true;
                  })
                  .map((topic) => {
                  const expanded = expandedTopicId === topic.topicId;
                  return (
                    <div key={topic.topicId} className="p-4 sm:px-5 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                              topic.completed
                                ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                                : 'bg-[#F3E8FF] dark:bg-slate-800 text-[#6D28D9] dark:text-slate-400'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]">
                              <span className="font-mono font-bold text-[#6D28D9] dark:text-[#C4B5FD]">
                                Week {topic.weekNumber} · {topic.termLabel}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                {topic.moduleTitle}
                              </span>
                              {topic.topicKind && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                                  {topic.topicKind}
                                </span>
                              )}
                              {topic.targetDateIso && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600">·</span>
                                  <span className="font-mono text-slate-500 dark:text-slate-400">
                                    Target {topic.targetDateIso}
                                  </span>
                                </>
                              )}
                              {topic.taughtDateIso && (
                                <>
                                  <span className="text-slate-300 dark:text-slate-600">·</span>
                                  <span className="inline-flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-300">
                                    <Clock className="w-3 h-3" />
                                    Taught {topic.taughtDateIso}
                                  </span>
                                </>
                              )}
                              {topic.understandingLevel && (
                                <span className="px-2 py-0.5 text-[10px] font-semibold capitalize rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  {topic.understandingLevel}
                                </span>
                              )}
                            </div>
                            <p className="text-sm font-bold text-[#172033] dark:text-white mt-1">
                              {topic.title}
                            </p>
                            {topic.subtopics.length > 0 && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Topics: {topic.subtopics.join(' · ')}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTopicId(expanded ? null : topic.topicId)
                          }
                          className="inline-flex items-center justify-center gap-1 px-3 py-1.5 min-h-[42px] sm:min-h-[36px] w-full sm:w-auto text-xs font-semibold text-[#172033] dark:text-slate-200 bg-[#F8F7FC] dark:bg-white/8 hover:bg-[#F3E8FF] rounded-xl shrink-0 transition-colors"
                        >
                          {expanded ? (
                            <>
                              Hide <ChevronUp className="w-3.5 h-3.5" />
                            </>
                          ) : (
                            <>
                              Details <ChevronDown className="w-3.5 h-3.5" />
                            </>
                          )}
                        </button>
                      </div>

                      {expanded && (
                        <div className={`${SUBTLE_SURFACE_CLASS} ml-0 sm:ml-9 p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs`}>
                          {topic.learningObjectives && (
                            <div>
                              <p className="font-bold text-[#172033] dark:text-slate-200">
                                Learning Objectives
                              </p>
                              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                {topic.learningObjectives}
                              </p>
                            </div>
                          )}
                          {topic.practicalActivities && (
                            <div>
                              <p className="font-bold text-[#172033] dark:text-slate-200">
                                Practical Activities
                              </p>
                              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                {topic.practicalActivities}
                              </p>
                            </div>
                          )}
                          {topic.projects && (
                            <div>
                              <p className="font-bold text-[#172033] dark:text-slate-200">
                                Project Focus
                              </p>
                              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                {topic.projects}
                              </p>
                            </div>
                          )}
                          {topic.homework && (
                            <div>
                              <p className="font-bold text-[#172033] dark:text-slate-200">
                                Homework Expectation
                              </p>
                              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                {topic.homework}
                              </p>
                            </div>
                          )}
                          {topic.expectedOutcomes && (
                            <div className="md:col-span-2">
                              <p className="font-bold text-[#172033] dark:text-slate-200">
                                Expected Outcome
                              </p>
                              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                {topic.expectedOutcomes}
                              </p>
                            </div>
                          )}
                          {(topic.assessmentScore || topic.assessmentOutcome) && (
                            <div className="md:col-span-2 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30">
                              <p className="font-bold text-emerald-800 dark:text-emerald-200">
                                Assessment Result {topic.assessmentScore ? `· ${topic.assessmentScore}` : ''}
                              </p>
                              {topic.assessmentOutcome && (
                                <p className="text-emerald-700 dark:text-emerald-300 mt-0.5">
                                  {topic.assessmentOutcome}
                                </p>
                              )}
                            </div>
                          )}
                          {topic.lessonNotes && (
                            <div className="md:col-span-2 p-3 rounded-xl bg-white dark:bg-[#14192B] border border-[#6D28D9]/10 dark:border-white/10">
                              <p className="font-bold text-[#172033] dark:text-slate-200">
                                Instructor Notes
                              </p>
                              <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                                {topic.lessonNotes}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
