import 'server-only';
import { and, eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { db, schema } from '@/db';
import type { Event, Participant } from '@/db/schema';
import { adminEmails, env } from './env';
import { getEvent, today } from './event';
import { requireUser, type SessionUser } from './auth';
import { rerouteDropout } from './draw';
import { sendMail, sendMany, templates } from './mail';

export async function findParticipant(eventId: string, userId: string) {
  const [p] = await db
    .select()
    .from(schema.participants)
    .where(and(eq(schema.participants.eventId, eventId), eq(schema.participants.userId, userId)));
  return p ?? null;
}

export type Ctx = { user: SessionUser; event: Event; me: Participant };

/** Signed-in guest with a completed sign-up, or a redirect to the right step. */
export async function requireParticipant(): Promise<Ctx> {
  const user = await requireUser();
  const event = await getEvent();
  const me = await findParticipant(event.id, user.id);
  if (!me) redirect('/signup');
  return { user, event, me };
}

/**
 * What the giver is allowed to see about their target: codename and the taps. Never the name or id.
 * This is the only function that reads the assignment for a guest.
 */
export async function myTarget(eventId: string, giverId: string) {
  const [row] = await db
    .select({
      codename: schema.participants.codename,
      gender: schema.participants.gender,
      taste: schema.participants.taste,
      vibe: schema.participants.vibe,
      drink: schema.participants.drink,
      alcohol: schema.participants.alcohol,
      hardNo: schema.participants.hardNo,
    })
    .from(schema.assignments)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.assignments.receiverId))
    .where(and(eq(schema.assignments.eventId, eventId), eq(schema.assignments.giverId, giverId)));
  return row ?? null;
}

export type RsvpResult = { ok: true } | { ok: false; error: string };

/**
 * Records an RSVP. After the draw, switching to "no" reroutes the gift and alerts the host.
 * The host can also call this for a guest (byHost: no alert to themselves; notify: email the affected Santa or not).
 */
export async function setRsvp(
  ctx: Pick<Ctx, 'event' | 'me'>,
  answer: 'yes' | 'no',
  opts: { notify?: boolean; byHost?: boolean } = {},
): Promise<RsvpResult> {
  const { event, me } = ctx;
  const notify = opts.notify ?? true;
  if (event.drawnAt && answer === 'yes' && me.rsvp !== 'yes') {
    return {
      ok: false,
      error: opts.byHost ? 'The draw has already happened: use “Add to the draw” instead.' : 'The draw has already happened. Message the host if you can come after all.',
    };
  }
  if (me.rsvp === answer && me.rsvpAt) {
    await db.update(schema.participants).set({ rsvpAt: new Date() }).where(eq(schema.participants.id, me.id));
    return { ok: true };
  }

  await db.update(schema.participants).set({ rsvp: answer, rsvpAt: new Date() }).where(eq(schema.participants.id, me.id));
  await db.insert(schema.rsvpChanges).values({
    participantId: me.id,
    status: answer,
    afterDraw: !!event.drawnAt,
    note: opts.byHost ? 'changed by host' : null,
    seenByHostAt: opts.byHost ? new Date() : null,
  });

  if (answer === 'no' && event.drawnAt) {
    const result = await rerouteDropout(event.id, me.id);
    if (result?.santaId && result.targetCodename) {
      const [santa] = await db
        .select({ email: schema.users.email, name: schema.participants.name })
        .from(schema.participants)
        .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
        .where(eq(schema.participants.id, result.santaId));
      if (santa && notify) await sendMail(santa.email, templates.newTarget(`${env.APP_URL}/target`, result.targetCodename, 'dropout', { name: santa.name, ev: event, previous: me.codename })).catch(console.error);
    }
    const stats = opts.byHost ? undefined : await hostStats(event);
    if (!opts.byHost) await sendMany(
      [...adminEmails].map((to) => ({ to, mail: templates.hostDropout(`${env.APP_URL}/admin`, me.name, !!result, stats) })),
    );
  }
  return { ok: true };
}

/** Numbers for the host's "someone can't make it" email. */
async function hostStats(event: Event) {
  const people = await db.select({ id: schema.participants.id, rsvp: schema.participants.rsvp }).from(schema.participants).where(eq(schema.participants.eventId, event.id));
  const givers = new Set(
    (await db.select({ id: schema.assignments.giverId }).from(schema.assignments).where(eq(schema.assignments.eventId, event.id))).map((r) => r.id),
  );
  const t = today(event);
  const clipped = new Set(
    (await db.select({ id: schema.clips.participantId }).from(schema.clips).where(eq(schema.clips.day, t))).map((r) => r.id).filter((id) => givers.has(id)),
  );
  return { inDraw: givers.size, out: people.filter((p) => p.rsvp === 'no').length, clipsToday: clipped.size };
}
