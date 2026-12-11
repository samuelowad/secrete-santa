import 'server-only';
import { and, eq, ne } from 'drizzle-orm';
import { db, schema } from '@/db';
import type { Event } from '@/db/schema';
import { env } from './env';
import { clipDays, today } from './event';
import { runDraw } from './draw';
import { sendMany, sendManyReport, templates, type ClipDay, type EventChange } from './mail';
import { now, shortDay } from './time';

/** Emails every giver their target's codename. */
export async function notifyDrawn(eventId: string) {
  const [ev] = await db.select().from(schema.events).where(eq(schema.events.id, eventId));
  const receiver = schema.participants;
  const rows = await db
    .select({ email: schema.users.email, name: schema.participants.name, giverId: schema.assignments.giverId, receiverId: schema.assignments.receiverId })
    .from(schema.assignments)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.assignments.giverId))
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(eq(schema.assignments.eventId, eventId));
  const codes = new Map(
    (await db.select({ id: receiver.id, codename: receiver.codename }).from(receiver).where(eq(receiver.eventId, eventId))).map((r) => [r.id, r.codename]),
  );
  return sendManyReport(rows.map((r) => ({ to: r.email, mail: templates.targetReady(`${env.APP_URL}/target`, codes.get(r.receiverId) ?? '', { name: r.name, ev }) })));
}

/** Runs the draw once signups have closed (called by the daily cron and safe to call any time). */
export async function drawIfDue(ev: Event) {
  if (ev.drawnAt || now() < ev.signupCloseAt) return { drawn: false as const, reason: ev.drawnAt ? 'already drawn' : 'signups still open' };
  const ids = await runDraw(ev.id);
  const mail = await notifyDrawn(ev.id);
  // Show it in the host console's Activity tab, so a failed send isn't silent.
  await db.insert(schema.adminActions).values({
    eventId: ev.id,
    participantId: null,
    action: 'draw',
    details: `Draw ran automatically (${ids.length} people, ${mail.sent} emails sent${mail.failed ? `, ${mail.failed} failed: ${mail.errors.join(' | ')}` : ''})`,
  });
  return { drawn: true as const, count: ids.length, mail };
}

/** 19:00 nudge: everyone in the draw without a clip for today, once per day. */
export async function sendClipReminders(ev: Event) {
  const t = today(ev);
  if (!ev.drawnAt || !clipDays(ev).includes(t)) return 0;
  const givers = await db
    .select({ id: schema.participants.id, email: schema.users.email, name: schema.participants.name })
    .from(schema.assignments)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.assignments.giverId))
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(eq(schema.assignments.eventId, ev.id));
  const haveClip = new Set(
    (await db.select({ id: schema.clips.participantId }).from(schema.clips).where(eq(schema.clips.day, t))).map((r) => r.id),
  );
  // Every clip day each giver already has, for the week-at-a-glance dots.
  const days = clipDays(ev);
  const sent = new Map<string, Set<string>>();
  for (const c of await db
    .select({ id: schema.clips.participantId, day: schema.clips.day })
    .from(schema.clips)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.clips.participantId))
    .where(eq(schema.participants.eventId, ev.id))) {
    if (!sent.has(c.id)) sent.set(c.id, new Set());
    sent.get(c.id)!.add(c.day);
  }
  const week = (id: string): ClipDay[] =>
    days.map((day) => ({ day, state: sent.get(id)?.has(day) ? 'done' : day === t ? 'today' : day < t ? 'missed' : 'later' }));
  const items: { to: string; mail: ReturnType<typeof templates.clipReminder> }[] = [];
  for (const g of givers) {
    if (haveClip.has(g.id)) continue;
    const [claimed] = await db
      .insert(schema.reminderSends)
      .values({ participantId: g.id, day: t, kind: 'clip' })
      .onConflictDoNothing()
      .returning();
    if (claimed) items.push({ to: g.email, mail: templates.clipReminder(`${env.APP_URL}/clips`, { name: g.name, ev, day: t, days: week(g.id) }) });
  }
  return sendMany(items);
}

/** "Still coming?" to everyone who hasn't said no. */
export async function sendRsvpCheck(ev: Event) {
  const people = await db
    .select({ email: schema.users.email, name: schema.participants.name })
    .from(schema.participants)
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(and(eq(schema.participants.eventId, ev.id), ne(schema.participants.rsvp, 'no')));
  return sendMany(people.map((p) => ({ to: p.email, mail: templates.rsvpCheck(`${env.APP_URL}/rsvp?check=1`, { name: p.name, ev }) })));
}

export async function sendEventChanged(ev: Event, changes: EventChange[] = []) {
  const people = await db
    .select({ email: schema.users.email, name: schema.participants.name })
    .from(schema.participants)
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(and(eq(schema.participants.eventId, ev.id), ne(schema.participants.rsvp, 'no')));
  return sendMany(people.map((p) => ({ to: p.email, mail: templates.eventChanged(`${env.APP_URL}/party`, { name: p.name, ev, changes }) })));
}

/**
 * What guests should know changed, for the "plan moved" email. The address itself is never put in an email
 * (it may still be hidden until addressVisibleFrom), only that it changed.
 */
export function eventChanges(before: Event, after: Event): EventChange[] {
  const out: EventChange[] = [];
  const add = (label: string, a: string | null, b: string | null) => {
    if ((a ?? '') !== (b ?? '')) out.push({ label, from: a ?? '', to: b ?? '' });
  };
  add('When', shortDay(before.partyDate), shortDay(after.partyDate));
  add('Starts', before.doorsTime, after.doorsTime);
  add('Venue', before.venueName, after.venueName);
  if ((before.address ?? '') !== (after.address ?? '') || (before.mapUrl ?? '') !== (after.mapUrl ?? ''))
    out.push({ label: 'Address', from: '', to: 'Updated: see it on the site' });
  add('Dress code', before.dressCode, after.dressCode);
  add('Bring', before.bring, after.bring);
  if (before.budgetHuf !== after.budgetHuf)
    out.push({ label: 'Budget', from: `${before.budgetHuf.toLocaleString('en-US')} HUF`, to: `${after.budgetHuf.toLocaleString('en-US')} HUF` });
  add('Gift by', shortDay(before.giftDeadline), shortDay(after.giftDeadline));
  return out;
}
