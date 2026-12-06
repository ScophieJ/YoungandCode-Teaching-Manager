import { Award, CheckCircle2, Clock, FileBarChart2, Sparkles } from 'lucide-react';
import {
  isHomeworkCompleted,
  LessonPlanStatus,
  Subject,
  type ApprovedAiReport,
  type Homework,
  type LessonPlan,
  type MonthlyReport,
  type Student,
} from '../../types/teaching';
import { CARD_CLASS, getSubjectBadgeClass } from '../../lib/uiTokens';

interface LearnerAchievementsViewProps {
  linkedStudents: Student[];
  lessonPlans: LessonPlan[];
  homework: Homework[];
  aiReports: ApprovedAiReport[];
  monthlyReports: MonthlyReport[];
}

export function LearnerAchievementsView({
  linkedStudents,
  lessonPlans,
  homework,
  aiReports,
  monthlyReports,
}: LearnerAchievementsViewProps) {
  const completedLessons = lessonPlans.filter(
    (p) => p.status === LessonPlanStatus.COMPLETED
  );
  const completedHw = homework.filter((h) => isHomeworkCompleted(h));
  const mathCount =
    completedLessons.filter((p) => p.subject === Subject.MATHEMATICS).length +
    aiReports.filter((a) => a.subject === Subject.MATHEMATICS).length;
  const techCount =
    completedLessons.filter((p) => p.subject === Subject.TECHNOLOGY).length +
    aiReports.filter((a) => a.subject === Subject.TECHNOLOGY).length;

  const milestones = [
    {
      title: 'First Completed Class',
      description: 'Completed an instructor-led session on the platform.',
      unlocked: completedLessons.length + aiReports.length >= 1,
      progress: `${completedLessons.length + aiReports.length} sessions`,
    },
    {
      title: 'Homework Finisher',
      description: 'Completed 3 or more assigned homework tasks.',
      unlocked: completedHw.length >= 3,
      progress: `${completedHw.length} / 3 completed`,
    },
    {
      title: 'Mathematics Problem Solver',
      description: 'Completed 2 or more Mathematics sessions & assessments.',
      unlocked: mathCount >= 2,
      progress: `${mathCount} / 2 Math milestones`,
    },
    {
      title: 'Technology Builder',
      description: 'Completed 2 or more Technology & coding sessions.',
      unlocked: techCount >= 2,
      progress: `${techCount} / 2 Tech milestones`,
    },
    {
      title: 'Monthly Progress Honor',
      description: 'Received an official approved Monthly Academic Progress Report.',
      unlocked: monthlyReports.length >= 1,
      progress: `${monthlyReports.length} approved`,
    },
  ];

  // Unified chronological timeline built strictly from real persisted records
  const timeline = [
    ...aiReports.map((a) => ({
      id: `ai-${a.id}`,
      date: a.sessionDate,
      title: a.lessonTopic,
      subtitle: `${a.studentName} · Approved Class Report (${a.subject})`,
      subject: a.subject,
    })),
    ...completedLessons.map((p) => ({
      id: `lp-${p.id}`,
      date: p.scheduledDate,
      title: p.topic,
      subtitle: `${p.studentName} · Completed Lesson (${p.subject})`,
      subject: p.subject,
    })),
    ...completedHw.map((h) => ({
      id: `hw-${h.id}`,
      date: h.submittedDate || h.dueDate,
      title: h.title,
      subtitle: `${h.studentName} · Completed Homework${h.score ? ` · Score: ${h.score}` : ''}`,
      subject: h.subject,
    })),
    ...monthlyReports.map((m) => ({
      id: `mr-${m.id}`,
      date: `${m.monthKey}-28`,
      title: `${m.reportingMonthLabel} Academic Progress Report`,
      subtitle: `${m.studentName} · ${m.subjectsCovered}`,
      subject: undefined,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Learning History &amp; Achievements
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
          Real learning milestones and completed session history for{' '}
          {linkedStudents.length > 0
            ? linkedStudents.map((s) => s.fullName).join(', ')
            : 'your linked account'}
          .
        </p>
      </div>

      {/* Achievement Milestones */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {milestones.map((m) => (
          <div
            key={m.title}
            className={`${CARD_CLASS} p-4 sm:p-5 flex items-start gap-3.5 ${
              m.unlocked
                ? 'border-emerald-300/80 dark:border-emerald-500/40'
                : 'opacity-80'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                m.unlocked
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
              }`}
            >
              {m.unlocked ? <Award className="w-5 h-5" /> : <Clock className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {m.title}
                </h2>
                {m.unlocked && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{m.description}</p>
              <p className="text-[11px] font-mono tabular-nums font-semibold text-slate-500 dark:text-slate-400 mt-2">
                {m.unlocked ? 'Unlocked' : 'In Progress'} · {m.progress}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Chronological Learning Timeline */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#6D28D9] dark:text-[#C4B5FD]" />
            <h2 className="text-base font-bold text-[#172033] dark:text-white">
              Recorded Learning Timeline
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {timeline.length} entries
          </span>
        </div>

        {timeline.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Completed classes, finished homework, and approved reports will build your timeline here.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {timeline.map((item) => (
              <div
                key={item.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.title}
                    </p>
                    {item.subject ? (
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-md border ${getSubjectBadgeClass(
                          item.subject
                        )}`}
                      >
                        {item.subject}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30">
                        <FileBarChart2 className="w-3 h-3" />
                        Monthly Report
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {item.subtitle}
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                  {item.date}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
