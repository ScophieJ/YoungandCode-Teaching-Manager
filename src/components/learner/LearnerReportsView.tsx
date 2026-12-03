import { useState } from 'react';
import {
  Download,
  Eye,
  FileBarChart2,
  Printer,
  Sparkles,
  X,
} from 'lucide-react';
import {
  MonthlyReportStatus,
  type ApprovedAiReport,
  type MonthlyReport,
} from '../../types/teaching';
import { downloadMonthlyReportPdf } from '../../lib/monthlyReportPdf';
import { CARD_CLASS, getSubjectBadgeClass } from '../../lib/uiTokens';

interface LearnerReportsViewProps {
  monthlyReports: MonthlyReport[];
  aiReports: ApprovedAiReport[];
}

export function LearnerReportsView({
  monthlyReports,
  aiReports,
}: LearnerReportsViewProps) {
  const [selectedMonthly, setSelectedMonthly] = useState<MonthlyReport | null>(null);
  const [selectedAi, setSelectedAi] = useState<ApprovedAiReport | null>(null);

  // Defensive client-side filter on top of Firestore rule enforcement
  const approvedMonthly = monthlyReports.filter(
    (r) => r.status === MonthlyReportStatus.APPROVED
  );
  const approvedClassReports = aiReports.filter((r) => r.status === 'approved');

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Approved Academic Progress Reports
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
          Only instructor-approved Monthly Academic Progress Reports and Class Reports are
          published here.
        </p>
      </div>

      {/* Approved Monthly Progress Reports */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileBarChart2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Monthly Academic Progress Reports
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {approvedMonthly.length} approved
          </span>
        </div>

        {approvedMonthly.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No approved monthly progress reports have been published yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {approvedMonthly.map((rep) => (
              <div
                key={rep.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {rep.studentName} · {rep.reportingMonthLabel}
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                      Approved
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {rep.subjectsCovered} · {rep.completedClassesCount} classes ·{' '}
                    {rep.homeworkCompletedCount}/{rep.homeworkAssignedCount} homework completed
                  </p>
                  {(rep.overallMonthlyAssessment || rep.conclusion) && (
                    <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 pt-0.5">
                      {rep.overallMonthlyAssessment || rep.conclusion}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadMonthlyReportPdf(rep, 'YoungAndCode Instructor')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 border border-emerald-200 dark:border-emerald-500/30 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMonthly(rep)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Read Report
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Approved Individual Class Reports */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Approved Session Progress Summaries
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {approvedClassReports.length} approved
          </span>
        </div>

        {approvedClassReports.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No approved session summaries available yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {approvedClassReports.map((rep) => (
              <div
                key={rep.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {rep.lessonTopic}
                    </h3>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                        rep.subject
                      )}`}
                    >
                      {rep.subject}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {rep.studentName} · {rep.dateAndDuration}
                  </p>
                  {rep.demonstratedUnderstanding && (
                    <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
                      {rep.demonstratedUnderstanding}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAi(rep)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 rounded-lg transition-colors shrink-0 self-start sm:self-center"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View Summary
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Full Monthly Report Reader Modal */}
      {selectedMonthly && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto print:static print:bg-transparent print:p-0">
          <div className="w-full max-w-3xl bg-white dark:bg-[#131D33] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl my-8 overflow-hidden print:shadow-none print:border-0 print:my-0">
            <div className="px-6 py-5 bg-gradient-to-r from-[#0F172A] via-[#0369A1] to-[#0D9488] text-white flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-200">
                  YoungAndCode Monthly Academic Progress Report
                </p>
                <h2 className="text-xl font-bold mt-0.5">
                  {selectedMonthly.studentName} · {selectedMonthly.reportingMonthLabel}
                </h2>
                <p className="text-xs text-sky-100 mt-1">
                  {selectedMonthly.gradeAndAge ? `${selectedMonthly.gradeAndAge} · ` : ''}
                  {selectedMonthly.subjectsCovered}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMonthly(null)}
                className="no-print p-1.5 text-white/80 hover:text-white rounded-lg"
                aria-label="Close monthly report"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 max-h-[70vh] print:max-h-none overflow-y-auto space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800 text-center">
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {selectedMonthly.completedClassesCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Classes</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800 text-center">
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {selectedMonthly.totalInstructionMinutes} min
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Instruction</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800 text-center">
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {selectedMonthly.homeworkCompletedCount}/{selectedMonthly.homeworkAssignedCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Homework</p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0E1629] border border-slate-200/70 dark:border-slate-800 text-center">
                  <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                    {selectedMonthly.approvedAiReportsCount}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Class Reports</p>
                </div>
              </div>

              {(
                [
                  { label: 'Topics Covered', value: selectedMonthly.topicsCovered },
                  { label: 'Skills & Concepts Introduced', value: selectedMonthly.skillsAndConceptsIntroduced },
                  { label: 'Practical Activities & Projects', value: selectedMonthly.practicalActivitiesAndProjects },
                  { label: 'Learning Objectives Achieved', value: selectedMonthly.learningObjectivesAchieved },
                  { label: 'Understanding of Concepts', value: selectedMonthly.conceptUnderstanding },
                  { label: 'Application of Learning', value: selectedMonthly.applicationOfLearning },
                  { label: 'Participation & Engagement', value: selectedMonthly.participationAndEngagement },
                  { label: 'Areas of Strength', value: selectedMonthly.areasOfStrength },
                  { label: 'Areas Requiring Further Development', value: selectedMonthly.areasRequiringDevelopment },
                  { label: 'Homework Assigned & Completion', value: `${selectedMonthly.homeworkAssignedSummary}\n\n${selectedMonthly.homeworkCompletionStatus}`.trim() },
                  { label: 'Assessment Results & Feedback', value: selectedMonthly.assessmentResultsAndFeedback },
                  { label: 'Specific Difficulties & Revision Areas', value: `${selectedMonthly.specificDifficultiesObserved}\n${selectedMonthly.conceptsNeedingRevision}`.trim() },
                  { label: 'Overall Monthly Assessment', value: selectedMonthly.overallMonthlyAssessment },
                  { label: 'Progress Made & Next Targets', value: `${selectedMonthly.progressMadeDuringMonth}\n\n${selectedMonthly.recommendedTeachingApproachAndTargets}`.trim() },
                  { label: 'Conclusion', value: selectedMonthly.conclusion },
                ] as Array<{ label: string; value?: string }>
              )
                .filter((s) => Boolean(s.value?.trim()))
                .map((s) => (
                  <div
                    key={s.label}
                    className="border-b border-slate-100 dark:border-slate-800 pb-4 last:border-b-0 last:pb-0"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                      {s.label}
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {s.value}
                    </p>
                  </div>
                ))}
            </div>

            <div className="no-print px-6 py-4 bg-slate-50 dark:bg-[#0E1629] border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={() => downloadMonthlyReportPdf(selectedMonthly, 'YoungAndCode Instructor')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 rounded-xl"
              >
                <Download className="w-3.5 h-3.5" />
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Approved Session Report Modal */}
      {selectedAi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white dark:bg-[#131D33] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selectedAi.lessonTopic}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedAi.studentName} · {selectedAi.subject} · {selectedAi.dateAndDuration}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAi(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 max-h-[70vh] overflow-y-auto space-y-4">
              {(
                [
                  { label: 'Learning Objectives Covered', value: selectedAi.learningObjectivesCovered },
                  { label: 'Concepts Taught', value: selectedAi.conceptsTaught },
                  { label: 'Activities & Exercises Completed', value: selectedAi.activitiesAndExercisesCompleted },
                  { label: 'Student Participation', value: selectedAi.studentParticipation },
                  { label: 'Demonstrated Understanding', value: selectedAi.demonstratedUnderstanding },
                  { label: 'Areas Requiring Improvement', value: selectedAi.areasRequiringImprovement },
                  { label: 'Homework Assigned', value: selectedAi.homeworkAssigned },
                  { label: "Teacher's Observations", value: selectedAi.teacherObservations },
                  { label: 'Recommended Next Steps', value: selectedAi.recommendedNextSteps },
                ] as Array<{ label: string; value?: string }>
              )
                .filter((s) => Boolean(s.value?.trim()))
                .map((s) => (
                  <div
                    key={s.label}
                    className="border-b border-slate-100 dark:border-slate-800 pb-3.5 last:border-b-0 last:pb-0"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                      {s.label}
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {s.value}
                    </p>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
