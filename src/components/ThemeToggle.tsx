import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../lib/theme';

interface ThemeToggleProps {
  variant?: 'full' | 'compact';
  className?: string;
}

export function ThemeToggle({ variant = 'full', className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className={`inline-flex items-center justify-center min-w-[40px] min-h-[40px] p-2 rounded-xl border border-[#6D28D9]/15 dark:border-white/15 bg-[#F8F7FC] dark:bg-[#171E35] text-[#172033] dark:text-slate-200 hover:bg-[#F3E8FF] dark:hover:bg-[#6D28D9]/25 transition-colors shrink-0 ${className}`}
      >
        {isDark ? (
          <Sun className="w-4 h-4 text-[#FB923C] shrink-0" />
        ) : (
          <Moon className="w-4 h-4 text-[#6D28D9] shrink-0" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[42px] text-sm font-medium rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 transition-colors whitespace-nowrap ${className}`}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        {isDark ? (
          <Sun className="w-4 h-4 text-[#FB923C] shrink-0" />
        ) : (
          <Moon className="w-4 h-4 text-[#C4B5FD] shrink-0" />
        )}
        <span className="truncate">{isDark ? 'Light Mode' : 'Dark Mode'}</span>
      </span>
      <span
        className={`inline-flex items-center w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
          isDark ? 'bg-[#6D28D9] justify-end' : 'bg-white/25 justify-start'
        }`}
        aria-hidden="true"
      >
        <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
      </span>
    </button>
  );
}
