import {
  ClassReportStatus,
  HomeworkStatus,
  IntegrationConnectionStatus,
  IntegrationMethod,
  LessonPlanStatus,
  MonthlyReportStatus,
  Subject,
  UnderstandingLevel,
  type IntegrationAccentColor,
} from '../types/teaching';

export const INPUT_CLASS =
  'w-full px-3.5 py-2.5 min-h-[44px] sm:min-h-[40px] text-base sm:text-sm bg-white dark:bg-[#0F1526] text-[#172033] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-[#172033]/12 dark:border-white/12 rounded-xl focus:outline-none focus:border-[#6D28D9] dark:focus:border-[#A78BFA] focus:ring-2 focus:ring-[#6D28D9]/15 transition-colors';

export const FILTER_INPUT_CLASS =
  'w-full px-3.5 py-2 min-h-[44px] sm:min-h-[40px] text-base sm:text-sm bg-[#F8F7FC] dark:bg-[#0F1526] text-[#172033] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 border border-[#6D28D9]/12 dark:border-white/10 rounded-xl focus:outline-none focus:bg-white dark:focus:bg-[#14192B] focus:border-[#6D28D9] dark:focus:border-[#A78BFA] transition-colors';

export const CARD_CLASS =
  'bg-white dark:bg-[#14192B] border border-[#6D28D9]/10 dark:border-white/[0.08] rounded-2xl shadow-[0_1px_2px_rgba(23,32,51,0.04),0_8px_22px_-8px_rgba(109,40,217,0.08)] dark:shadow-[0_8px_24px_-10px_rgba(0,0,0,0.5)]';

export const ELEVATED_CARD_CLASS =
  'bg-white dark:bg-[#171E35] border border-[#6D28D9]/14 dark:border-[#A78BFA]/20 rounded-2xl shadow-[0_2px_4px_rgba(23,32,51,0.04),0_14px_32px_-12px_rgba(109,40,217,0.14)] dark:shadow-[0_14px_32px_-12px_rgba(0,0,0,0.65)]';

export const LAVENDER_PANEL_CLASS =
  'bg-[#F3E8FF]/65 dark:bg-[#6D28D9]/14 border border-[#6D28D9]/15 dark:border-[#A78BFA]/22 rounded-2xl';

export const NAVY_PANEL_CLASS =
  'bg-[#172033] dark:bg-[#0D1324] text-white border border-white/10 rounded-2xl shadow-[0_12px_32px_-10px_rgba(23,32,51,0.42)]';

export const SUBTLE_SURFACE_CLASS =
  'bg-[#F8F7FC] dark:bg-[#101628] border border-[#172033]/7 dark:border-white/[0.06] rounded-xl';

export const PRIMARY_BTN_CLASS =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] max-w-full text-sm font-semibold text-center text-white bg-[#6D28D9] hover:bg-[#5B21B6] active:bg-[#4C1D95] rounded-xl shadow-sm shadow-[#6D28D9]/25 transition-all sm:whitespace-nowrap sm:shrink-0 disabled:opacity-60';

export const ACCENT_BTN_CLASS =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] max-w-full text-sm font-semibold text-center text-white bg-[#F97316] hover:bg-[#EA580C] active:bg-[#C2410C] rounded-xl shadow-sm shadow-[#F97316]/25 transition-all sm:whitespace-nowrap sm:shrink-0 disabled:opacity-60';

export const SECONDARY_BTN_CLASS =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] sm:min-h-[40px] max-w-full text-sm font-semibold text-center text-[#172033] dark:text-slate-100 bg-white dark:bg-[#1A2238] border border-[#172033]/12 dark:border-white/12 hover:bg-[#F3E8FF]/60 dark:hover:bg-[#6D28D9]/20 rounded-xl transition-colors sm:whitespace-nowrap sm:shrink-0 disabled:opacity-60';

export const MODAL_BACKDROP_CLASS =
  'fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto';

export const MODAL_PANEL_CLASS =
  'my-auto w-full bg-white dark:bg-[#14192B] border border-[#6D28D9]/15 dark:border-white/12 rounded-2xl shadow-2xl max-h-[90dvh] overflow-y-auto';

export const TAB_STRIP_CLASS =
  'flex items-center gap-1.5 p-1.5 bg-white dark:bg-[#14192B] border border-[#6D28D9]/12 dark:border-white/10 rounded-2xl overflow-x-auto no-scrollbar shadow-xs';

export const ICON_BTN_MOBILE_CLASS =
  'min-w-[44px] min-h-[44px] sm:min-w-[34px] sm:min-h-[34px] inline-flex items-center justify-center rounded-xl transition-colors';

const AVATAR_GRADIENTS = [
  'from-[#6D28D9] to-[#4C1D95]',
  'from-[#F97316] to-[#EA580C]',
  'from-[#172033] to-[#4C1D95]',
  'from-[#7C3AED] to-[#F97316]',
  'from-[#0D9488] to-[#0F766E]',
];

export function getStudentInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ST';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getStudentAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

export function getSubjectBadgeClass(subject: Subject): string {
  if (subject === Subject.MATHEMATICS) {
    return 'bg-[#F3E8FF] text-[#4C1D95] border-[#6D28D9]/20 dark:bg-[#6D28D9]/20 dark:text-[#DDD6FE] dark:border-[#A78BFA]/30';
  }
  return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/25 dark:bg-[#F97316]/18 dark:text-[#FDBA74] dark:border-[#FB923C]/30';
}

export function getLessonStatusClass(status: LessonPlanStatus): string {
  switch (status) {
    case LessonPlanStatus.DRAFT:
      return 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case LessonPlanStatus.SCHEDULED:
    case LessonPlanStatus.UPCOMING:
      return 'bg-[#F3E8FF] text-[#4C1D95] border-[#6D28D9]/20 dark:bg-[#6D28D9]/20 dark:text-[#DDD6FE] dark:border-[#A78BFA]/30';
    case LessonPlanStatus.COMPLETED:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case LessonPlanStatus.CANCELLED:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
  }
}

export function getClassReportStatusClass(status: ClassReportStatus): string {
  switch (status) {
    case ClassReportStatus.IN_PROGRESS:
      return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/25 dark:bg-[#F97316]/20 dark:text-[#FDBA74] dark:border-[#FB923C]/30';
    case ClassReportStatus.DRAFT:
      return 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    case ClassReportStatus.COMPLETED:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
  }
}

export function getUnderstandingBadgeClass(level: UnderstandingLevel): string {
  switch (level) {
    case UnderstandingLevel.MASTERED:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case UnderstandingLevel.STRONG:
      return 'bg-[#F3E8FF] text-[#4C1D95] border-[#6D28D9]/20 dark:bg-[#6D28D9]/20 dark:text-[#DDD6FE] dark:border-[#A78BFA]/30';
    case UnderstandingLevel.STEADY:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30';
    case UnderstandingLevel.DEVELOPING:
    default:
      return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/25 dark:bg-[#F97316]/18 dark:text-[#FDBA74] dark:border-[#FB923C]/30';
  }
}

export function getHomeworkStatusClass(status: HomeworkStatus | string): string {
  switch (status) {
    case HomeworkStatus.ASSIGNED:
    case HomeworkStatus.PENDING:
      return 'bg-[#F3E8FF] text-[#4C1D95] border-[#6D28D9]/20 dark:bg-[#6D28D9]/20 dark:text-[#DDD6FE] dark:border-[#A78BFA]/30';
    case HomeworkStatus.SUBMITTED:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30';
    case HomeworkStatus.UNDER_REVIEW:
      return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/25 dark:bg-[#F97316]/18 dark:text-[#FDBA74] dark:border-[#FB923C]/30';
    case HomeworkStatus.OVERDUE:
      return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
    case HomeworkStatus.COMPLETED:
    case HomeworkStatus.REVIEWED:
    default:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
  }
}

export function getMonthlyReportStatusClass(status: MonthlyReportStatus | string): string {
  if (status === MonthlyReportStatus.APPROVED) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
  }
  return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/25 dark:bg-[#F97316]/18 dark:text-[#FDBA74] dark:border-[#FB923C]/30';
}

export function getIntegrationStatusClass(
  status: IntegrationConnectionStatus | string
): string {
  switch (status) {
    case IntegrationConnectionStatus.CONNECTED:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30';
    case IntegrationConnectionStatus.CONFIGURATION_REQUIRED:
      return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/25 dark:bg-[#F97316]/18 dark:text-[#FDBA74] dark:border-[#FB923C]/30';
    case IntegrationConnectionStatus.DISCONNECTED:
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  }
}

export function getIntegrationMethodBadgeClass(
  method: IntegrationMethod | string
): string {
  switch (method) {
    case IntegrationMethod.DIRECT_LINK:
      return 'bg-[#F3E8FF] text-[#4C1D95] border-[#6D28D9]/20 dark:bg-[#6D28D9]/20 dark:text-[#DDD6FE] dark:border-[#A78BFA]/30';
    case IntegrationMethod.OAUTH:
      return 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30';
    case IntegrationMethod.API:
      return 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30';
    case IntegrationMethod.WEBHOOK:
      return 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30';
    case IntegrationMethod.CUSTOM:
    default:
      return 'bg-[#FFF7ED] text-[#C2410C] border-[#F97316]/25 dark:bg-[#F97316]/18 dark:text-[#FDBA74] dark:border-[#FB923C]/30';
  }
}

export function getIntegrationAccentClasses(color: IntegrationAccentColor | string): {
  iconBox: string;
  softTint: string;
} {
  switch (color) {
    case 'indigo':
      return {
        iconBox: 'bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#4C1D95] dark:text-[#DDD6FE] border-[#6D28D9]/20 dark:border-[#A78BFA]/30',
        softTint: 'from-[#6D28D9]/10 to-indigo-500/10',
      };
    case 'violet':
      return {
        iconBox: 'bg-[#F3E8FF] dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#DDD6FE] border-[#6D28D9]/20 dark:border-[#A78BFA]/30',
        softTint: 'from-[#6D28D9]/10 to-[#4C1D95]/10',
      };
    case 'teal':
      return {
        iconBox: 'bg-teal-50 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-200/70 dark:border-teal-500/30',
        softTint: 'from-teal-500/10 to-emerald-500/10',
      };
    case 'emerald':
      return {
        iconBox: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-500/30',
        softTint: 'from-emerald-500/10 to-teal-500/10',
      };
    case 'orange':
      return {
        iconBox: 'bg-[#FFF7ED] dark:bg-[#F97316]/15 text-[#EA580C] dark:text-[#FDBA74] border-[#F97316]/25 dark:border-[#FB923C]/30',
        softTint: 'from-[#F97316]/12 to-amber-500/10',
      };
    case 'amber':
      return {
        iconBox: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/70 dark:border-amber-500/30',
        softTint: 'from-amber-500/10 to-orange-500/10',
      };
    case 'rose':
      return {
        iconBox: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200/70 dark:border-rose-500/30',
        softTint: 'from-rose-500/10 to-orange-500/10',
      };
    case 'slate':
      return {
        iconBox: 'bg-slate-100 dark:bg-slate-800 text-[#172033] dark:text-slate-200 border-slate-200 dark:border-slate-700',
        softTint: 'from-slate-500/10 to-slate-400/10',
      };
    case 'blue':
    default:
      return {
        iconBox: 'bg-[#F3E8FF]/80 dark:bg-[#6D28D9]/20 text-[#6D28D9] dark:text-[#C4B5FD] border-[#6D28D9]/20 dark:border-[#A78BFA]/30',
        softTint: 'from-[#6D28D9]/10 to-[#F97316]/10',
      };
  }
}
