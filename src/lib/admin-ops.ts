import 'server-only';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import type { Event, Participant } from '@/db/schema';
import { endAllSessions, issueLoginLink, normaliseEmail } from './auth';
import { DrawError, addLateJoiner, renameCodename, rerouteDropout, resetDraw, reshuffleRunningOrder } from './draw';
import { env } from './env';
import { sendMail, templates } from './mail';
import { setRsvp } from './participant';
import { deleteObject } from './storage';

/**
 * Host fixes for mistakes. Every function here:
 *  - checks the guest belongs to the current event,
 *  - keeps the draw a single loop (no one buys for themselves, no little circles),
 *  - writes a plain-words line to the activity log (never who-buys-for-whom),
 *  - returns a short message for the console, or throws OpError with a message for the host.
 */
export class OpError extends Error {}

type Guest = Participant & { email: string };

export async function getGuest(event: Event, participantId: string): Promise<Guest> {
  if (!/^[0-9a-f-]{36}$/i.test(participantId)) throw new OpError('Guest not found.');
  const [row] = await db
    .select({ p: schema.participants, email: schema.users.email })
    .from(schema.participants)
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(and(eq(schema.participants.id, participantId), eq(schema.participants.eventId, event.id)));
  if (!row) throw new OpError('Guest not found.');
  return { ...row.p, email: row.email };
}

export async function log(event: Event, participantId: string | null, action: string, details: string) {
  await db.insert(schema.adminActions).values({ eventId: event.id, participantId, action, details });
}

export async function activity(event: Event, limit = 100) {
  return db
    .select()
    .from(schema.adminActions)
    .where(eq(schema.adminActions.eventId, event.id))
    .orderBy(desc(schema.adminActions.createdAt))
    .limit(limit);
}

async function isInDraw(event: Event, id: string) {
  const [row] = await db
    .select({ id: schema.assignments.giverId })
    .from(schema.assignments)
    .where(and(eq(schema.assignments.eventId, event.id), eq(schema.assignments.giverId, id)));
  return !!row;
}

async function personOf(participantId: string) {
  const [row] = await db
    .select({ email: schema.users.email, name: schema.participants.name })
    .from(schema.participants)
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(eq(schema.participants.id, participantId));
  return row ?? null;
}

const quietly = (p: Promise<unknown>) => p.catch((e) => console.error('[mail]', e));

// ---------- One guest ----------

const Details = z.object({
  name: z.string().trim().min(1, 'Name can’t be empty').max(60),
  instagram: z
    .string()
    .trim()
    .min(2, 'Instagram is required')
    .max(31)
    .transform((v) => (v.startsWith('@') ? v : '@' + v))
    .refine((v) => /^@[A-Za-z0-9._]{1,30}$/.test(v), 'That doesn’t look like an Instagram handle'),
});

export async function editDetails(event: Event, id: string, input: { name: unknown; instagram: unknown }) {
  const g = await getGuest(event, id);
  const parsed = Details.safeParse(input);
  if (!parsed.success) throw new OpError(parsed.error.issues[0].message);
  const { name, instagram } = parsed.data;
  if (name === g.name && instagram === g.instagram) return 'Nothing changed.';
  await db.update(schema.participants).set({ name, instagram }).where(eq(schema.participants.id, id));
  const changes = [name !== g.name && `name “${g.name}” → “${name}”`, instagram !== g.instagram && `Instagram ${g.instagram} → ${instagram}`].filter(Boolean).join(', ');
  await log(event, id, 'edit', `Edited ${g.name}: ${changes}`);
  return `Saved: ${changes}.`;
}

export async function changeEmail(event: Event, id: string, rawEmail: unknown) {
  const g = await getGuest(event, id);
  const email = normaliseEmail(String(rawEmail ?? ''));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) throw new OpError('That email doesn’t look right.');
  if (email === g.email) return 'That’s already their email.';

  const [other] = await db.select().from(schema.users).where(eq(schema.users.email, email));
  if (other) {
    const [taken] = await db
      .select({ id: schema.participants.id })
      .from(schema.participants)
      .where(and(eq(schema.participants.eventId, event.id), eq(schema.participants.userId, other.id)));
    if (taken) throw new OpError('Another guest already uses that email.');
    // An account with that email exists but isn't in this event: move this guest onto it.
    await db.update(schema.participants).set({ userId: other.id }).where(eq(schema.participants.id, id));
  } else {
    await db.update(schema.users).set({ email }).where(eq(schema.users.id, g.userId));
  }
  await endAllSessions(g.userId);
  await log(event, id, 'email', `Changed ${g.name}’s email ${g.email} → ${email} (signed out everywhere)`);
  return `Email changed to ${email}. They’re signed out and can sign in with the new address.`;
}

export async function resendLink(event: Event, id: string) {
  const g = await getGuest(event, id);
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, g.userId));
  await issueLoginLink(user.id, user.email, '/home', { byHost: true });
  await log(event, id, 'link', `Sent ${g.name} a new sign-in link`);
  return `New sign-in link sent to ${user.email}.`;
}

export async function setGuestRsvp(event: Event, id: string, answer: 'yes' | 'no', notify: boolean) {
  const g = await getGuest(event, id);
  if (g.rsvp === answer) return `${g.name} is already marked as ${answer === 'yes' ? 'coming' : 'not coming'}.`;
  const wasInDraw = answer === 'no' && event.drawnAt ? await isInDraw(event, id) : false;
  const res = await setRsvp({ event, me: g }, answer, { notify, byHost: true });
  if (!res.ok) throw new OpError(res.error);
  const extra = wasInDraw ? ` Their gift was rerouted${notify ? ' and their Santa’s new target emailed' : ''}.` : '';
  await log(event, id, 'rsvp', `Marked ${g.name} as ${answer === 'yes' ? 'coming' : 'not coming'}.${extra}`);
  return `${g.name} marked as ${answer === 'yes' ? 'coming' : 'not coming'}.${extra}`;
}

export async function addToDraw(event: Event, id: string, notify: boolean) {
  const g = await getGuest(event, id);
  if (!event.drawnAt) throw new OpError('There’s no draw yet: mark them as coming and they’ll be included when it runs.');
  if (await isInDraw(event, id)) throw new OpError(`${g.name} is already in the draw.`);
  let res;
  try {
    res = await addLateJoiner(event.id, id);
  } catch (e) {
    if (e instanceof DrawError) throw new OpError(e.message);
    throw e;
  }
  if (g.rsvp !== 'yes') {
    await db.update(schema.participants).set({ rsvp: 'yes', rsvpAt: new Date() }).where(eq(schema.participants.id, id));
    await db.insert(schema.rsvpChanges).values({ participantId: id, status: 'yes', afterDraw: true, note: 'added by host', seenByHostAt: new Date() });
  }
  if (!g.onboardedAt) await db.update(schema.participants).set({ onboardedAt: new Date() }).where(eq(schema.participants.id, id));
  if (notify) {
    const santa = await personOf(res.santaId);
    if (santa)
      await quietly(
        sendMail(santa.email, templates.newTarget(`${env.APP_URL}/target`, res.joinerCodename, 'joined', { name: santa.name, ev: event, previous: res.joinerTargetCodename })),
      );
    await quietly(sendMail(g.email, templates.targetReady(`${env.APP_URL}/target`, res.joinerTargetCodename, { name: g.name, ev: event })));
  }
  await log(event, id, 'add', `Added ${g.name} to the draw. One Santa got a new target${notify ? ' (both emailed)' : ''}.`);
  return `${g.name} is in the draw. One other Santa now buys for them${notify ? '; both have been emailed' : ' (nobody emailed)'}.`;
}

export async function newCodename(event: Event, id: string, notify: boolean) {
  const g = await getGuest(event, id);
  let res;
  try {
    res = await renameCodename(event.id, id);
  } catch (e) {
    if (e instanceof DrawError) throw new OpError(e.message);
    throw e;
  }
  if (notify && res.santaId) {
    const santa = await personOf(res.santaId);
    if (santa) await quietly(sendMail(santa.email, templates.codenameChanged(`${env.APP_URL}/target`, res.codename, { name: santa.name, ev: event, previous: g.codename })));
  }
  await log(event, id, 'codename', `Gave ${g.name} a new codename${notify ? ' (their Santa was emailed)' : ''}`);
  return `New codename: ${res.codename}.${notify && res.santaId ? ' Their Santa has been emailed.' : ''}`;
}

export async function deleteClip(event: Event, id: string, day: string) {
  const g = await getGuest(event, id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new OpError('Bad day.');
  const [clip] = await db
    .select()
    .from(schema.clips)
    .where(and(eq(schema.clips.participantId, id), eq(schema.clips.day, day)));
  if (!clip) return 'That clip was already gone.';
  await db.delete(schema.clips).where(eq(schema.clips.id, clip.id));
  for (const key of new Set([clip.objectKey, clip.originalKey])) await deleteObject(key).catch(() => {});
  await log(event, id, 'clip', `Deleted ${g.name}’s clip for ${day}`);
  return `Deleted ${g.name}’s clip for ${day}. They can upload that day again.`;
}

export async function removeGuest(event: Event, id: string, confirm: unknown, notify: boolean) {
  const g = await getGuest(event, id);
  if (String(confirm ?? '').trim().toUpperCase() !== 'REMOVE') throw new OpError('Type REMOVE to confirm.');
  let rerouted = false;
  if (event.drawnAt && (await isInDraw(event, id))) {
    const res = await rerouteDropout(event.id, id);
    rerouted = !!res;
    if (notify && res?.santaId && res.targetCodename) {
      const santa = await personOf(res.santaId);
      if (santa)
        await quietly(sendMail(santa.email, templates.newTarget(`${env.APP_URL}/target`, res.targetCodename, 'dropout', { name: santa.name, ev: event, previous: g.codename })));
    }
  }
  const clips = await db.select().from(schema.clips).where(eq(schema.clips.participantId, id));
  for (const c of clips) for (const key of new Set([c.objectKey, c.originalKey])) await deleteObject(key).catch(() => {});
  await endAllSessions(g.userId);
  await log(event, id, 'remove', `Removed ${g.name} (${g.email})${rerouted ? '. Their gift was rerouted' + (notify ? ' and their Santa emailed' : '') : ''}. ${clips.length} clip(s) deleted.`);
  await db.delete(schema.participants).where(eq(schema.participants.id, id));
  return `${g.name} removed.${rerouted ? ' Their gift was rerouted.' : ''}`;
}

// ---------- The draw ----------

export async function resetTheDraw(event: Event, confirm: unknown) {
  if (String(confirm ?? '').trim().toUpperCase() !== 'RESET') throw new OpError('Type RESET to confirm.');
  if (!event.drawnAt) throw new OpError('There’s no draw to reset.');
  const n = await resetDraw(event.id);
  await log(event, null, 'reset-draw', `Reset the draw (${n} people). Codenames and running order cleared.`);
  return `Draw reset. ${n} people are back to “not drawn”. Run the draw again when you’re ready.`;
}

export async function reshuffleOrder(event: Event) {
  try {
    const n = await reshuffleRunningOrder(event.id);
    await log(event, null, 'reshuffle', `Reshuffled the running order (${n} people)`);
    return `Running order reshuffled for ${n} people. Nobody’s target changed.`;
  } catch (e) {
    if (e instanceof DrawError) throw new OpError(e.message);
    throw e;
  }
}
