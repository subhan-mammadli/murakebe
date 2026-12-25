/**
 * Date formatting helpers shared by the local-first pages. All output goes
 * through `Intl` so dates follow the active interface language (TR / EN).
 */

export function localeFor(language: string): string {
  return language === 'tr' ? 'tr-TR' : 'en-US';
}

function localDate(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** "19 Aralık 2026" / "December 19, 2026" from a `YYYY-MM-DD` key. */
export function formatLongDate(date: string, locale: string): string {
  const parsed = localDate(date);
  if (!parsed) return date;
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(parsed);
  } catch {
    return date;
  }
}

/** Weekday + day + month (+ optional year) from a `YYYY-MM-DD` key. */
export function formatDay(date: string, locale: string, withYear = false): string {
  const parsed = localDate(date);
  if (!parsed) return date;
  try {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(withYear ? { year: 'numeric' } : {}),
    }).format(parsed);
  } catch {
    return date;
  }
}

/** Short numeric timestamp, e.g. "19 Ara 2026, 14:05". */
export function formatStamp(timestamp: number, locale: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return parsed.toLocaleString();
  }
}

/** Day + short month + year for a timestamp (reviewed words, etc.). */
export function formatShortDate(timestamp: number, locale: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(parsed);
  } catch {
    return parsed.toLocaleDateString();
  }
}

/** A timestamp that is only a `YYYY-MM-DD` calendar day (telemetry ping). */
export function formatStoredDay(value: string, locale: string): string {
  return localDate(value) ? formatLongDate(value, locale) : value;
}
