interface ZetaHubLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'inverse';
  subtitle?: string;
  customBrandName?: string;
  showIcon?: boolean;
}

export function ZetaHubLogo({
  size = 'md',
  variant = 'default',
  subtitle,
  customBrandName,
  showIcon = true,
}: ZetaHubLogoProps) {
  const normalizedCustom = customBrandName?.trim();
  const isCustomOverride =
    Boolean(normalizedCustom) &&
    normalizedCustom !== 'YoungAndCode' &&
    normalizedCustom?.toLowerCase() !== 'zetahub acad';

  const iconSizeClass =
    size === 'sm'
      ? 'w-8 h-8 rounded-lg'
      : size === 'lg'
        ? 'w-11 h-11 rounded-xl'
        : 'w-9 h-9 rounded-xl';

  const wordmarkSizeClass =
    size === 'sm'
      ? 'text-[15px]'
      : size === 'lg'
        ? 'text-xl'
        : 'text-[17px]';

  const mainTextColor =
    variant === 'inverse'
      ? 'text-white'
      : 'text-slate-900 dark:text-white';

  const hubAccentColor =
    variant === 'inverse'
      ? 'text-sky-200'
      : 'text-blue-600 dark:text-sky-400';

  const exponentColor =
    variant === 'inverse'
      ? 'text-emerald-300'
      : 'text-sky-600 dark:text-emerald-400';

  const subtitleColor =
    variant === 'inverse'
      ? 'text-blue-200'
      : 'text-slate-500 dark:text-slate-400';

  return (
    <div className="flex items-center gap-3 min-w-0">
      {showIcon && (
        <div
          className={`${iconSizeClass} shrink-0 flex items-center justify-center shadow-sm ${
            variant === 'inverse'
              ? 'bg-white/15 border border-white/25 backdrop-blur-xs'
              : 'bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#0EA5E9] shadow-blue-600/20'
          }`}
          aria-hidden="true"
        >
          <svg viewBox="0 0 32 32" className="w-[62%] h-[62%]" fill="none">
            <path
              d="M6.5 7.5H24L12.5 21.5H25V25.5H6.5L18 11.5H6.5V7.5Z"
              fill="#FFFFFF"
            />
            <rect x="22.5" y="4.5" width="5" height="5" rx="1.5" fill="#38BDF8" />
          </svg>
        </div>
      )}

      <div className="min-w-0 overflow-hidden">
        {isCustomOverride ? (
          <span
            className={`block font-bold tracking-tight truncate leading-none ${wordmarkSizeClass} ${mainTextColor}`}
          >
            {normalizedCustom}
          </span>
        ) : (
          <span
            aria-label="ZetaHub Acad"
            className={`inline-flex items-baseline font-bold tracking-tight whitespace-nowrap leading-none ${wordmarkSizeClass} ${mainTextColor}`}
          >
            <span>Zeta</span>
            <span className={hubAccentColor}>Hub</span>
            <sup
              className={`relative -top-[0.44em] ml-[0.14em] text-[0.58em] font-semibold tracking-[0.03em] leading-none lowercase select-none ${exponentColor}`}
            >
              acad
            </sup>
          </span>
        )}
        {subtitle && (
          <span className={`hidden sm:block text-[11px] font-medium truncate mt-1 ${subtitleColor}`}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
