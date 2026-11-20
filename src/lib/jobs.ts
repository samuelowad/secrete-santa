import 'server-only';
import { and, eq, ne } from 'drizzle-orm';
import { db, schema } from '@/db';
import type { Event } from '@/db/schema';
import { env } from './env';
import { clipDays, today } from './event';
import { runDraw } from './draw';
import { sendMany, templates } from './mail';
import { now, shortDay } from './time';

/** Emails every giver their target's codename. */
export async function notifyDrawn(eventId: string) {
  const receiver = schema.participants;
  const rows = await db
    .select({ email: schema.users.email, giverId: schema.assignments.giverId, receiverId: schema.assignments.receiverId })
    .from(schema.assignments)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.assignments.giverId))
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(eq(schema.assignments.eventId, eventId));
  const codes = new Map(
    (await db.select({ id: receiver.id, codename: receiver.codename }).from(receiver).where(eq(receiver.eventId, eventId))).map((r) => [r.id, r.codename]),
  );
  return sendMany(rows.map((r) => ({ to: r.email, mail: templates.targetReady(`${env.APP_URL}/target`, codes.get(r.receiverId) ?? '') })));
}

/** Runs the draw once signups have closed (called by the daily cron and safe to call any time). */
export async function drawIfDue(ev: Event) {
  if (ev.drawnAt || now() < ev.signupCloseAt) return { drawn: false as const, reason: ev.drawnAt ? 'already drawn' : 'signups still open' };
  const ids = await runDraw(ev.id);
  await notifyDrawn(ev.id);
  return { drawn: true as const, count: ids.length };
}

/** 19:00 nudge: everyone in the draw without a clip for today, once per day. */
export async function sendClipReminders(ev: Event) {
  const t = today(ev);
  if (!ev.drawnAt || !clipDays(ev).includes(t)) return 0;
  const givers = await db
    .select({ id: schema.participants.id, email: schema.users.email })
    .from(schema.assignments)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.assignments.giverId))
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(eq(schema.assignments.eventId, ev.id));
  const haveClip = new Set(
    (await db.select({ id: schema.clips.participantId }).from(schema.clips).where(eq(schema.clips.day, t))).map((r) => r.id),
  );
  const items: { to: string; mail: ReturnType<typeof templates.clipReminder> }[] = [];
  for (const g of givers) {
    if (haveClip.has(g.id)) continue;
    const [claimed] = await db
      .insert(schema.reminderSends)
      .values({ participantId: g.id, day: t, kind: 'clip' })
      .onConflictDoNothing()
      .returning();
    if (claimed) items.push({ to: g.email, mail: templates.clipReminder(`${env.APP_URL}/clips`, shortDay(t)) });
  }
  return sendMany(items);
}

/** "Still coming?" to everyone who hasn't said no. */
export async function sendRsvpCheck(ev: Event) {
  const people = await db
    .select({ email: schema.users.email })
    .from(schema.participants)
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(and(eq(schema.participants.eventId, ev.id), ne(schema.participants.rsvp, 'no')));
  return sendMany(people.map((p) => ({ to: p.email, mail: templates.rsvpCheck(`${env.APP_URL}/rsvp?check=1`, shortDay(ev.partyDate)) })));
}

export async function sendEventChanged(ev: Event) {
  const people = await db
    .select({ email: schema.users.email })
    .from(schema.participants)
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(and(eq(schema.participants.eventId, ev.id), ne(schema.participants.rsvp, 'no')));
  return sendMany(people.map((p) => ({ to: p.email, mail: templates.eventChanged(`${env.APP_URL}/party`) })));
}
