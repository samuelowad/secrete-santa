import { env } from './env';

/** "Now", overridable with DEV_NOW so you can walk through the whole timeline locally. */
export function now(): Date {
  return env.DEV_NOW ? new Date(env.DEV_NOW) : new Date();
}

/** Calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function dateInTz(d: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(isoDate + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(fromIso: string, toIso: string): string[] {
  const out: string[] = [];
  for (let d = fromIso; d <= toIso; d = addDays(d, 1)) out.push(d);
  return out;
}

/** "Fri 11 Dec" */
export function shortDay(isoDate: string): string {
  const d = new Date(isoDate + 'T12:00:00Z');
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d);
}

/** "Thu 10 Dec, 23:59" in the event's zone */
export function shortDateTime(d: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: tz,
  }).format(d);
}

/** Start of a calendar day in a zone, as a UTC instant (handles DST). */
export function startOfDayInTz(isoDate: string, tz: string): Date {
  const guess = new Date(isoDate + 'T00:00:00Z');
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asIfUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  const offset = asIfUtc - guess.getTime();
  return new Date(guess.getTime() - offset);
}
