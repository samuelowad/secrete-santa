import { asc, desc, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import type { Event } from '@/db/schema';
import { addDays, dateInTz, daysBetween, now, startOfDayInTz } from './time';

/** This app runs one event at a time: the most recently created one. */
export async function getEvent(): Promise<Event> {
  const [ev] = await db.select().from(schema.events).orderBy(desc(schema.events.createdAt)).limit(1);
  if (!ev) throw new Error('No event found. Run `npm run db:seed` to create one.');
  return ev;
}

export async function getPlan(eventId: string) {
  return db
    .select()
    .from(schema.eventPlanItems)
    .where(eq(schema.eventPlanItems.eventId, eventId))
    .orderBy(asc(schema.eventPlanItems.position));
}

export function today(ev: Event): string {
  return dateInTz(now(), ev.timezone);
}

export function signupsOpen(ev: Event): boolean {
  return now() < ev.signupCloseAt;
}

/** Clip days: the day after signups close through the gift deadline. */
export function clipDays(ev: Event): string[] {
  const first = addDays(dateInTz(ev.signupCloseAt, ev.timezone), 1);
  return daysBetween(first, ev.giftDeadline);
}

export function clipWindowOpen(ev: Event): boolean {
  const t = today(ev);
  const days = clipDays(ev);
  return !!ev.drawnAt && t >= days[0] && t <= days[days.length - 1];
}

export function isPartyDay(ev: Event): boolean {
  return today(ev) >= ev.partyDate;
}

export function addressVisible(ev: Event): boolean {
  return !ev.addressVisibleFrom || today(ev) >= ev.addressVisibleFrom;
}

/** One free re-draw is allowed until 08:00 the morning after signups close. */
export function redrawLockAt(ev: Event): Date {
  const next = addDays(dateInTz(ev.signupCloseAt, ev.timezone), 1);
  return new Date(startOfDayInTz(next, ev.timezone).getTime() + 8 * 3600000);
}
