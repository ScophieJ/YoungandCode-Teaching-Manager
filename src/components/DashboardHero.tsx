import type { ReactNode } from 'react';
import { VISUAL_ASSETS, type VisualAsset } from '../lib/visualAssets';

interface DashboardHeroProps {
  eyebrow: string;
  mainHeading: string;
  supportingHeading: string;
  description: string;
  dateLabel?: string;
  roleLabel?: string;
  secondaryContext?: string;
  visual?: VisualAsset;
  visualTitle?: string;
  actions?: ReactNode;
  secondaryRow?: ReactNode;
}

export function DashboardHero({
  eyebrow,
  mainHeading,
  supportingHeading,
  description,
  dateLabel,
  roleLabel,
  secondaryContext,
  visual = VISUAL_ASSETS.educatorAnalytics,
  visualTitle = 'Academic Workspace',
  actions,
  secondaryRow,
}: DashboardHeroProps) {
  const secondaryMeta = [dateLabel, roleLabel, secondaryContext]
    .filter((item): item is string => Boolean(item && item.trim()))
    .join(' · ');

  return (
    <section
      aria-label={eyebrow}
      className="relative overflow-hidden rounded-2xl bg-[#131B2E] text-white border border-[#6D28D9]/25 dark:border-white/12 shadow-[0_22px_50px_-18px_rgba(19,27,46,0.58)]"
    >
      {/* Top brand accent hairline */}
      <div
        aria-hidden="true"
        className="h-[2.5px] w-full bg-gradient-to-r from-[#6D28D9] via-[#A78BFA]/75 to-[#F97316]"
      />

      {/* Deep navy & royal purple architectural atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#131B2E] via-[#22174A] to-[#4C1D95]/90"
      />
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.05] sm:opacity-[0.06]"
      >
        <defs>
          <pattern
            id="zh-dashboard-hero-grid"
            width="36"
            height="36"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 36 0 L 0 0 0 36"
              fill="none"
              stroke="white"
              strokeWidth="0.75"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#zh-dashboard-hero-grid)" />
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -top-28 -right-20 w-96 h-96 rounded-full bg-[#6D28D9]/32 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute -bottom-28 -left-16 w-80 h-80 rounded-full bg-[#F97316]/16 blur-3xl"
      />

      <div className="relative z-10 p-4 sm:p-8 lg:p-9 space-y-4 sm:space-y-6">
        {/* Quiet top bar: prominent workspace eyebrow + subtle secondary date & role */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 pb-3 sm:pb-4 border-b border-white/10">
          <div className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-4 sm:w-5 h-[2px] rounded-full bg-[#F97316] shrink-0"
            />
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.16em] sm:tracking-[0.18em] text-[#FDBA74]">
              {eyebrow}
            </span>
          </div>

          {secondaryMeta && (
            <p className="text-[11px] sm:text-xs font-medium text-slate-300/80 tabular-nums leading-snug">
              {secondaryMeta}
            </p>
          )}
        </div>

        {/* Main 12-column editorial hero split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-7 lg:gap-8 items-center">
          <div className="lg:col-span-8 space-y-3.5 sm:space-y-4 min-w-0">
            <div className="space-y-2 sm:space-y-2.5">
              <h1 className="text-[1.45rem] min-[375px]:text-2xl sm:text-3xl lg:text-[2.375rem] font-extrabold tracking-[-0.028em] leading-[1.14] sm:leading-[1.12] text-white text-balance">
                {mainHeading}
              </h1>
              <p className="text-[15px] sm:text-lg lg:text-[1.225rem] font-semibold tracking-[-0.012em] leading-[1.35] text-[#DDD6FE] max-w-2xl text-balance">
                {supportingHeading}
              </p>
              <p className="text-xs sm:text-[15px] font-normal leading-relaxed text-slate-300/95 max-w-xl pt-0.5">
                {description}
              </p>
            </div>

            {actions && (
              <div className="pt-1.5 grid grid-cols-1 min-[380px]:grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 sm:gap-2.5 [&>button]:w-full [&>button]:justify-center [&>button]:min-h-[44px] sm:[&>button]:w-auto sm:[&>button]:justify-start sm:[&>button]:min-h-[42px] [&>button:first-child]:min-[380px]:col-span-2 sm:[&>button:first-child]:col-span-1">
                {actions}
              </div>
            )}
          </div>

          {/* Right visual frame on tablet/desktop */}
          <div className="hidden md:block lg:col-span-4">
            <div
              className={`relative aspect-[16/10] rounded-xl overflow-hidden border border-white/15 shadow-[0_18px_38px_-14px_rgba(0,0,0,0.6)] bg-gradient-to-br ${visual.fallbackGradient}`}
            >
              <img
                src={visual.src}
                alt={visual.alt}
                loading="eager"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#131B2E]/90 via-[#131B2E]/20 to-transparent" />
              <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white truncate">
                  {visualTitle}
                </span>
                <span className="font-semibold text-[#FDBA74] whitespace-nowrap shrink-0">
                  ZetaHub Acad
                </span>
              </div>
            </div>
          </div>
        </div>

        {secondaryRow && (
          <div className="pt-3.5 sm:pt-4 border-t border-white/10">
            {secondaryRow}
          </div>
        )}
      </div>
    </section>
  );
}
