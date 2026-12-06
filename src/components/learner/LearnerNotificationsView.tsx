import { AlertTriangle, Bell, CalendarClock, FileBarChart2, Megaphone } from 'lucide-react';
import {
  getEffectiveHomeworkStatus,
  isScheduledLessonStatus,
  type Homework,
  type LessonPlan,
  type MonthlyReport,
  type PlatformAnnouncement,
} from '../../types/teaching';
import { todayIsoDate } from '../../lib/firestoreService';
import { CARD_CLASS } from '../../lib/uiTokens';

interface LearnerNotificationsViewProps {
  announcements: PlatformAnnouncement[];
  lessonPlans: LessonPlan[];
  homework: Homework[];
  monthlyReports: MonthlyReport[];
}

export function LearnerNotificationsView({
  announcements,
  lessonPlans,
  homework,
  monthlyReports,
}: LearnerNotificationsViewProps) {
  const today = todayIsoDate();

  const overdueHw = homework.filter((h) => getEffectiveHomeworkStatus(h, today) === 'overdue');
  const upcomingPlans = lessonPlans.filter(
    (p) => isScheduledLessonStatus(p.status) && p.scheduledDate >= today
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          Notifications &amp; Announcements
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5">
          Important updates from instructors, upcoming schedule alerts, and newly published reports.
        </p>
      </div>

      {/* Live Account Alerts */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className={`${CARD_CLASS} p-4 flex items-start gap-3`}>
          <div className="w-9 h-9 rounded-lg bg-orange-50 dark:bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Overdue Homework
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {overdueHw.length > 0
                ? `${overdueHw.length} assignment(s) past due date.`
                : 'No overdue homework right now.'}
            </p>
          </div>
        </div>

        <div className={`${CARD_CLASS} p-4 flex items-start gap-3`}>
          <div className="w-9 h-9 rounded-lg bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] flex items-center justify-center shrink-0">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Scheduled Lessons
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {upcomingPlans.length > 0
                ? `Next session on ${upcomingPlans[0].scheduledDate}: ${upcomingPlans[0].topic}`
                : 'No upcoming classes currently scheduled.'}
            </p>
          </div>
        </div>

        <div className={`${CARD_CLASS} p-4 flex items-start gap-3`}>
          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <FileBarChart2 className="w-4 h-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Approved Monthly Reports
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {monthlyReports.length > 0
                ? `${monthlyReports.length} official report(s) available for download.`
                : 'None published yet.'}
            </p>
          </div>
        </div>
      </div>

      {/* Announcements Feed */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#F97316]" />
            <h2 className="text-base font-bold text-[#172033] dark:text-white">
              Platform &amp; Instructor Announcements
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {announcements.length}
          </span>
        </div>

        {announcements.length === 0 ? (
          <div className="p-8 sm:p-10 text-center space-y-2">
            <Bell className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No announcements have been posted for your account yet.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {announcements.map((ann) => (
              <div key={ann.id} className="p-4 sm:p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      {ann.title}
                    </h3>
                    <span className="px-2 py-0.5 text-[11px] font-semibold capitalize rounded-md bg-[#F3E8FF] text-[#4C1D95] border border-[#6D28D9]/20 dark:bg-[#6D28D9]/20 dark:text-[#DDD6FE] dark:border-[#A78BFA]/30">
                      {ann.category}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    {ann.publishedAtIso.slice(0, 10)}
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {ann.body}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Posted by {ann.authorName}
                  {ann.studentName ? ` · For ${ann.studentName}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
