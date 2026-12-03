import { BookOpen, CalendarClock, Code2, FileBarChart2, GraduationCap, Sigma } from 'lucide-react';

export function HeroAcademicGraphic() {
  return (
    <div
      className="relative w-full max-w-xl mx-auto lg:max-w-none select-none"
      aria-hidden="true"
    >
      {/* Soft ambient architectural glow behind canvas */}
      <div className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-sky-500/20 via-blue-600/10 to-emerald-500/20 dark:from-sky-500/15 dark:via-blue-600/10 dark:to-emerald-500/15 blur-2xl" />

      {/* Main layered architectural frame */}
      <div className="relative rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 shadow-2xl shadow-slate-900/8 dark:shadow-black/40 overflow-hidden backdrop-blur-sm">
        {/* Subtle coordinate top bar */}
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800/90 flex items-center justify-between gap-4 bg-slate-50/80 dark:bg-[#131D33]/80">
          <div className="flex items-center gap-2.5">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#0EA5E9] flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none">
                <path d="M5 6H18.5L9.5 16.5H19V19.5H5L14 9H5V6Z" fill="#FFFFFF" />
              </svg>
            </div>
            <span className="text-xs font-semibold tracking-tight text-slate-800 dark:text-slate-100">
              ZetaHub<sup className="ml-0.5 text-[10px] text-sky-600 dark:text-emerald-400">acad</sup> Workspace
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Mathematics · Technology · Progress
          </span>
        </div>

        {/* Center geometric SVG + academic workflow stage */}
        <div className="relative p-5 sm:p-6 space-y-5">
          {/* Precision Math & Technology Coordinate Canvas */}
          <div className="relative rounded-xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-slate-50 via-white to-sky-50/50 dark:from-[#0B1222] dark:via-[#0F172A] dark:to-[#112240] overflow-hidden p-5">
            {/* Blueprint SVG Grid, Curve & Nodes */}
            <svg
              viewBox="0 0 460 190"
              className="w-full h-auto block"
              fill="none"
            >
              <defs>
                <pattern id="zh-hero-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path
                    d="M 24 0 L 0 0 0 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.6"
                    className="text-slate-300/60 dark:text-slate-700/50"
                  />
                </pattern>
                <linearGradient id="zh-curve-grad" x1="28" y1="150" x2="432" y2="36" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#0EA5E9" />
                  <stop offset="55%" stopColor="#2563EB" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
                <linearGradient id="zh-area-grad" x1="230" y1="36" x2="230" y2="165" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#0EA5E9" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0" />
                </linearGradient>
              </defs>

              <rect width="460" height="190" fill="url(#zh-hero-grid)" />

              {/* Axes */}
              <line x1="28" y1="162" x2="436" y2="162" stroke="currentColor" strokeWidth="1" className="text-slate-300 dark:text-slate-700" />
              <line x1="28" y1="20" x2="28" y2="162" stroke="currentColor" strokeWidth="1" className="text-slate-300 dark:text-slate-700" />

              {/* Area fill under academic trajectory */}
              <path
                d="M 28 148 C 105 144, 155 112, 225 88 C 292 65, 352 44, 428 32 L 428 162 L 28 162 Z"
                fill="url(#zh-area-grad)"
              />

              {/* Smooth growth trajectory curve */}
              <path
                d="M 28 148 C 105 144, 155 112, 225 88 C 292 65, 352 44, 428 32"
                stroke="url(#zh-curve-grad)"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Subtle dashed geometry triangle / tangent */}
              <line
                x1="152"
                y1="115"
                x2="310"
                y2="58"
                stroke="#6366F1"
                strokeOpacity="0.35"
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />

              {/* Milestone Nodes along curve */}
              <g>
                <circle cx="116" cy="130" r="6" className="fill-white dark:fill-slate-900" stroke="#0EA5E9" strokeWidth="2.5" />
                <circle cx="225" cy="88" r="6.5" className="fill-white dark:fill-slate-900" stroke="#2563EB" strokeWidth="2.5" />
                <circle cx="332" cy="52" r="6" className="fill-white dark:fill-slate-900" stroke="#0D9488" strokeWidth="2.5" />
                <circle cx="428" cy="32" r="7" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" />
              </g>

              {/* Floating geometric Z emblem badge inside SVG */}
              <g transform="translate(342, 92)">
                <rect width="84" height="54" rx="10" className="fill-white/95 dark:fill-slate-900/95" stroke="currentColor" strokeOpacity="0.16" />
                <text x="12" y="23" className="fill-slate-400 dark:fill-slate-500" fontSize="9" fontFamily="Plus Jakarta Sans, sans-serif" fontWeight="600">
                  FORMULA
                </text>
                <text x="12" y="40" className="fill-slate-800 dark:fill-slate-100" fontSize="13" fontFamily="JetBrains Mono, monospace" fontWeight="600">
                  f(x) = Zᵃ
                </text>
              </g>
            </svg>

            {/* Clean overlay caption strip */}
            <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-medium">
                <Sigma className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                <span>Math &amp; Logic</span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <Code2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Coding &amp; Systems</span>
              </div>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Unified Workflow
              </span>
            </div>
          </div>

          {/* Three connected academic workflow modules */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-[#131D33] p-3.5 transition-transform duration-200 hover:-translate-y-0.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-2.5">
                <CalendarClock className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Lesson Planning
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                Schedules, objectives &amp; guided instruction
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-[#131D33] p-3.5 transition-transform duration-200 hover:-translate-y-0.5">
              <div className="w-8 h-8 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-2.5">
                <GraduationCap className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Learner Portal
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                Homework, resources &amp; family visibility
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-[#131D33] p-3.5 transition-transform duration-200 hover:-translate-y-0.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-2.5">
                <FileBarChart2 className="w-4 h-4" />
              </div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Progress Reports
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                Session documentation &amp; monthly reviews
              </p>
            </div>
          </div>

          {/* Synchronized connection bar */}
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#131D33]/90 border border-slate-200/75 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <BookOpen className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span className="font-medium">Teacher, Student &amp; Guardian Sync</span>
            </div>
            <span className="text-[11px] font-semibold text-blue-700 dark:text-sky-400 whitespace-nowrap">
              Role-Based Access
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
