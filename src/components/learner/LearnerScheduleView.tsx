import { useState } from 'react';
import { CalendarClock, Clock, Target } from 'lucide-react';
import {
  formatLessonStatusLabel,
  isScheduledLessonStatus,
  LessonPlanStatus,
  Subject,
  type LessonPlan,
} from '../../types/teaching';
import { todayIsoDate } from '../../lib/firestoreService';
import {
  CARD_CLASS,
  FILTER_INPUT_CLASS,
  getLessonStatusClass,
  getSubjectBadgeClass,
} from '../../lib/uiTokens';

interface LearnerScheduleViewProps {
  lessonPlans: LessonPlan[];
}

export function LearnerScheduleView({ lessonPlans }: LearnerScheduleViewProps) {
  const [filterMode, setFilterMode] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [subjectFilter, setSubjectFilter] = useState<'all' | Subject>('all');

  const today = todayIsoDate();

  const filtered = lessonPlans
    .filter((p) => p.status !== LessonPlanStatus.DRAFT)
    .filter((p) => {
      if (subjectFilter !== 'all' && p.subject !== subjectFilter) return false;
      if (filterMode === 'upcoming') {
        return isScheduledLessonStatus(p.status) && p.scheduledDate >= today;
      }
      if (filterMode === 'past') {
        return p.status === LessonPlanStatus.COMPLETED || p.scheduledDate < today;
      }
      return true;
    })
    .sort((a, b) =>
      filterMode === 'past'
        ? b.scheduledDate.localeCompare(a.scheduledDate)
        : a.scheduledDate.localeCompare(b.scheduledDate)
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Class Schedules
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            Scheduled lessons, session topics, learning objectives, and preparation notes.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <div className="flex sm:inline-flex p-1 rounded-xl bg-white dark:bg-[#14192B] border border-[#6D28D9]/15 dark:border-white/10 w-full sm:w-auto">
            {(['upcoming', 'past', 'all'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`flex-1 sm:flex-initial px-3.5 py-2 min-h-[40px] sm:min-h-[38px] text-xs font-semibold rounded-lg capitalize transition-colors ${
                  filterMode === m
                    ? 'bg-[#6D28D9] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-[#F3E8FF]/60 dark:hover:bg-white/[0.06]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value as 'all' | Subject)}
            aria-label="Filter schedule by subject"
            className={`${FILTER_INPUT_CLASS} w-full sm:w-auto`}
          >
            <option value="all">All Subjects</option>
            <option value={Subject.MATHEMATICS}>Mathematics</option>
            <option value={Subject.TECHNOLOGY}>Technology</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={`${CARD_CLASS} p-8 sm:p-10 text-center space-y-2`}>
          <CalendarClock className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            No {filterMode === 'all' ? '' : filterMode} classes found.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Scheduled lessons published by your instructor appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((plan) => (
            <div key={plan.id} className={`${CARD_CLASS} p-4 sm:p-6 space-y-3`}>
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {plan.topic}
                    </h2>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                        plan.subject
                      )}`}
                    >
                      {plan.subject}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getLessonStatusClass(
                        plan.status
                      )}`}
                    >
                      {formatLessonStatusLabel(plan.status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 font-mono tabular-nums">
                    <span className="font-sans font-semibold text-slate-700 dark:text-slate-200">
                      {plan.studentName}
                    </span>
                    <span>·</span>
                    <span>{plan.scheduledDate}</span>
                    {plan.scheduledTime && (
                      <>
                        <span>·</span>
                        <span>{plan.scheduledTime}</span>
                      </>
                    )}
                    {plan.durationMinutes && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {plan.durationMinutes} min
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              {plan.learningObjectives && (
                <div className="p-3.5 rounded-xl bg-[#F8F7FC] dark:bg-[#0F1526] border border-[#6D28D9]/12 dark:border-white/[0.08]">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mb-1">
                    <Target className="w-3.5 h-3.5 text-[#6D28D9] dark:text-[#C4B5FD]" />
                    Learning Objectives
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {plan.learningObjectives}
                  </p>
                </div>
              )}

              {plan.teachingMaterials && (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    Materials needed:{' '}
                  </span>
                  {plan.teachingMaterials}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
