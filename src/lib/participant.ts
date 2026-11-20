import 'server-only';
import { and, eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { db, schema } from '@/db';
import type { Event, Participant } from '@/db/schema';
import { adminEmails, env } from './env';
import { getEvent } from './event';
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

/** Records an RSVP. After the draw, switching to "no" reroutes the gift and alerts the host. */
export async function setRsvp(ctx: Ctx, answer: 'yes' | 'no'): Promise<RsvpResult> {
  const { event, me } = ctx;
  if (event.drawnAt && answer === 'yes' && me.rsvp !== 'yes') {
    return { ok: false, error: 'The draw has already happened. Message the host if you can come after all.' };
  }
  if (me.rsvp === answer && me.rsvpAt) {
    await db.update(schema.participants).set({ rsvpAt: new Date() }).where(eq(schema.participants.id, me.id));
    return { ok: true };
  }

  await db.update(schema.participants).set({ rsvp: answer, rsvpAt: new Date() }).where(eq(schema.participants.id, me.id));
  await db.insert(schema.rsvpChanges).values({ participantId: me.id, status: answer, afterDraw: !!event.drawnAt });

  if (answer === 'no' && event.drawnAt) {
    const result = await rerouteDropout(event.id, me.id);
    if (result?.santaId && result.targetCodename) {
      const [santa] = await db
        .select({ email: schema.users.email })
        .from(schema.participants)
        .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
        .where(eq(schema.participants.id, result.santaId));
      if (santa) await sendMail(santa.email, templates.newTarget(`${env.APP_URL}/target`, result.targetCodename)).catch(console.error);
    }
    await sendMany(
      [...adminEmails].map((to) => ({ to, mail: templates.hostDropout(`${env.APP_URL}/admin`, me.name, !!result) })),
    );
  }
  return { ok: true };
}
