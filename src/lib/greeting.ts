import { useEffect, useState } from 'react';

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening' | 'night';

export type GreetingLabel =
  | 'Good morning'
  | 'Good afternoon'
  | 'Good evening'
  | 'Good night';

export const COMMON_TIMEZONES: Array<{ value: string; label: string }> = [
  { value: '', label: 'Device Local Timezone (Automatic)' },
  { value: 'Africa/Lagos', label: 'West Africa Time (Africa/Lagos)' },
  { value: 'Europe/London', label: 'UK / London (Europe/London)' },
  { value: 'America/New_York', label: 'US Eastern (America/New_York)' },
  { value: 'America/Chicago', label: 'US Central (America/Chicago)' },
  { value: 'America/Los_Angeles', label: 'US Pacific (America/Los_Angeles)' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (Asia/Dubai)' },
  { value: 'Asia/Singapore', label: 'Singapore (Asia/Singapore)' },
  { value: 'Africa/Johannesburg', label: 'South Africa (Africa/Johannesburg)' },
  { value: 'Africa/Nairobi', label: 'East Africa (Africa/Nairobi)' },
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
];

export function isValidTimeZone(timeZone: string | undefined): timeZone is string {
  const candidate = (timeZone ?? '').trim();
  if (!candidate) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return true;
  } catch {
    return false;
  }
}

export function getDetectedTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function resolveGreetingPeriod(hour: number): GreetingPeriod {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalized >= 5 && normalized <= 11) return 'morning';
  if (normalized >= 12 && normalized <= 16) return 'afternoon';
  if (normalized >= 17 && normalized <= 20) return 'evening';
  return 'night';
}

export function resolveGreetingForHour(hour: number): GreetingLabel {
  switch (resolveGreetingPeriod(hour)) {
    case 'morning':
      return 'Good morning';
    case 'afternoon':
      return 'Good afternoon';
    case 'evening':
      return 'Good evening';
    case 'night':
    default:
      return 'Good night';
  }
}

export function resolveZonedClock(
  date: Date = new Date(),
  preferredTimeZone?: string
): {
  hour: number;
  minute: number;
  second: number;
  timeZone: string;
  formattedDate: string;
} {
  const effectiveTz = isValidTimeZone(preferredTimeZone)
    ? preferredTimeZone.trim()
    : getDetectedTimeZone();

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: effectiveTz,
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hourCycle: 'h23',
    }).formatToParts(date);

    const getNum = (type: string, fallback: number): number => {
      const raw = parts.find((p) => p.type === type)?.value;
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) ? parsed : fallback;
    };

    const hour = getNum('hour', date.getHours()) % 24;
    const minute = getNum('minute', date.getMinutes());
    const second = getNum('second', date.getSeconds());

    const formattedDate = new Intl.DateTimeFormat('en-US', {
      timeZone: effectiveTz,
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(date);

    return { hour, minute, second, timeZone: effectiveTz, formattedDate };
  } catch {
    const hour = date.getHours();
    const minute = date.getMinutes();
    const second = date.getSeconds();
    const formattedDate = new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
    return { hour, minute, second, timeZone: getDetectedTimeZone(), formattedDate };
  }
}

export function resolveGreetingForDate(
  date: Date = new Date(),
  preferredTimeZone?: string
): {
  greeting: GreetingLabel;
  period: GreetingPeriod;
  hour: number;
  timeZone: string;
  formattedDate: string;
} {
  const clock = resolveZonedClock(date, preferredTimeZone);
  return {
    greeting: resolveGreetingForHour(clock.hour),
    period: resolveGreetingPeriod(clock.hour),
    hour: clock.hour,
    timeZone: clock.timeZone,
    formattedDate: clock.formattedDate,
  };
}

export function extractFirstName(fullName?: string | null): string {
  const cleaned = (fullName ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (/^(undefined|null)$/i.test(cleaned)) return '';
  return cleaned.split(' ')[0] || '';
}

export function formatGreetingHeadline(
  greeting: GreetingLabel,
  name?: string | null
): string {
  const firstName = extractFirstName(name);
  return firstName ? `${greeting}, ${firstName}` : greeting;
}

export function computeMsUntilNextGreetingBoundary(
  date: Date = new Date(),
  preferredTimeZone?: string
): number {
  const { hour, minute, second } = resolveZonedClock(date, preferredTimeZone);
  const boundaries = [0, 5, 12, 17, 21, 24];
  const nextBoundaryHour = boundaries.find((b) => b > hour) ?? 24;
  const hoursDelta = nextBoundaryHour - hour;
  const secondsIntoHour = minute * 60 + second;
  const msRemaining = (hoursDelta * 3600 - secondsIntoHour) * 1000 - date.getMilliseconds();
  return Math.max(1000, Math.min(msRemaining + 250, 6 * 60 * 60 * 1000));
}

export function useTimeAwareGreeting(
  name?: string | null,
  preferredTimeZone?: string
): {
  greeting: GreetingLabel;
  headline: string;
  period: GreetingPeriod;
  formattedDate: string;
  timeZone: string;
} {
  const [snapshot, setSnapshot] = useState(() =>
    resolveGreetingForDate(new Date(), preferredTimeZone)
  );

  useEffect(() => {
    const refresh = () => {
      setSnapshot(resolveGreetingForDate(new Date(), preferredTimeZone));
    };

    refresh();

    let timerId: number | undefined;
    const scheduleNext = () => {
      const delay = computeMsUntilNextGreetingBoundary(new Date(), preferredTimeZone);
      timerId = window.setTimeout(() => {
        refresh();
        scheduleNext();
      }, delay);
    };

    scheduleNext();

    const handleVisibilityOrFocus = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'hidden') {
        refresh();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [preferredTimeZone]);

  return {
    greeting: snapshot.greeting,
    headline: formatGreetingHeadline(snapshot.greeting, name),
    period: snapshot.period,
    formattedDate: snapshot.formattedDate,
    timeZone: snapshot.timeZone,
  };
}
