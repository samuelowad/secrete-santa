'use server';

import { randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { requireAdmin } from '@/lib/auth';
import { getEvent, redrawLockAt } from '@/lib/event';
import { DrawError, runDraw } from '@/lib/draw';
import { eventChanges, notifyDrawn, sendClipReminders, sendEventChanged, sendRsvpCheck } from '@/lib/jobs';
import { processPending } from '@/lib/video';
import { OpError, log, reshuffleOrder, resetTheDraw } from '@/lib/admin-ops';
import { now } from '@/lib/time';
import { sendMail, type SendReport } from '@/lib/mail';
import { SAMPLES } from '@/lib/email-samples';

const mailFailures = (r: SendReport) => (r.failed ? ` ${r.failed} failed: ${r.errors.join(' | ')}` : '');

/** Emails every Santa their target's codename again. Same targets, same codenames; nothing in the draw changes. */
export async function resendDrawEmails() {
  const user = await requireAdmin();
  const ev = await getEvent();
  if (!ev.drawnAt) done('There’s no draw yet, so there’s nothing to send.');
  const r = await notifyDrawn(ev.id);
  await log(ev, null, 'draw-mail', `Re-sent the target emails (${r.sent} sent${r.failed ? `, ${r.failed} failed` : ''}) by ${user.email}`);
  done(r.sent ? `Target emails sent to ${r.sent} Santas.${mailFailures(r)}` : `No target emails went out.${mailFailures(r)}`);
}

/** Sends the host a sample "draw is done" email, to check mail works before emailing everyone. */
export async function sendTestEmail() {
  const user = await requireAdmin();
  let error: string | null = null;
  try {
    await sendMail(user.email, SAMPLES.targetReady());
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  done(error ? `Test email failed: ${error}` : `Test email sent to ${user.email}. Check your inbox (and spam).`);
}

function done(msg: string): never {
  revalidatePath('/admin');
  redirect('/admin?msg=' + encodeURIComponent(msg));
}

export async function drawNow() {
  await requireAdmin();
  const ev = await getEvent();
  try {
    const ids = await runDraw(ev.id);
    const r = await notifyDrawn(ev.id);
    await log(ev, null, 'draw', `Ran the draw (${ids.length} people, ${r.sent} emails${r.failed ? `, ${r.failed} failed` : ''})`);
    done(`Draw done: ${ids.length} people, ${r.sent} emails sent.${mailFailures(r)}`);
  } catch (e) {
    if (e instanceof DrawError || (e instanceof Error && e.message.startsWith('Need at least'))) done(e.message);
    throw e;
  }
}

export async function redraw() {
  await requireAdmin();
  const ev = await getEvent();
  if (now() > redrawLockAt(ev)) done('Too late to re-draw: people have already seen their targets.');
  try {
    const ids = await runDraw(ev.id, { redraw: true });
    const r = await notifyDrawn(ev.id);
    await log(ev, null, 'redraw', `Re-drew (${ids.length} people, ${r.sent} emails${r.failed ? `, ${r.failed} failed` : ''})`);
    done(`Re-drawn: ${ids.length} people, ${r.sent} emails sent. No more re-draws left.${mailFailures(r)}`);
  } catch (e) {
    if (e instanceof DrawError || (e instanceof Error && e.message.startsWith('Need at least'))) done(e.message);
    throw e;
  }
}

export async function remindNow() {
  await requireAdmin();
  const ev = await getEvent();
  const n = await sendClipReminders(ev);
  await log(ev, null, 'remind', `Sent clip reminders to ${n} people`);
  done(n ? `Reminded ${n} people.` : 'Nobody to remind (or already reminded today).');
}

export async function askStillComing() {
  await requireAdmin();
  const ev = await getEvent();
  const n = await sendRsvpCheck(ev);
  await log(ev, null, 'rsvp-check', `Sent “still coming?” to ${n} people`);
  done(`Sent “still coming?” to ${n} people.`);
}

export async function retryClips() {
  await requireAdmin();
  after(() => processPending(50));
  done('Processing clips in the background. Refresh in a minute.');
}

export async function rotateInvite() {
  await requireAdmin();
  const ev = await getEvent();
  await db.update(schema.events).set({ inviteCode: randomBytes(8).toString('base64url') }).where(eq(schema.events.id, ev.id));
  await log(ev, null, 'invite', 'Made a new invite link (old one stopped working)');
  done('New invite link created. The old one no longer works for new sign-ups.');
}

export async function markAlertsSeen() {
  await requireAdmin();
  await db.update(schema.rsvpChanges).set({ seenByHostAt: new Date() }).where(isNull(schema.rsvpChanges.seenByHostAt));
  done('Alerts cleared.');
}

const opt = z
  .string()
  .trim()
  .transform((v) => v || null);
const EventForm = z.object({
  name: z.string().trim().min(1),
  partyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  doorsTime: opt,
  venueName: opt,
  address: opt,
  mapUrl: opt,
  addressVisibleFrom: opt,
  dressCode: opt,
  bring: opt,
  budgetHuf: z.coerce.number().int().min(0),
  signupCloseAt: z.string().min(1),
  giftDeadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hostInstagram: opt,
});

export async function saveEvent(formData: FormData) {
  await requireAdmin();
  const ev = await getEvent();
  const parsed = EventForm.safeParse(Object.fromEntries(formData));
  if (!parsed.success) done('Not saved: ' + parsed.error.issues[0].path.join('.') + ' ' + parsed.error.issues[0].message);
  const { signupCloseAt, ...rest } = parsed.data;
  // datetime-local has no zone: read it as the event's local time (Budapest).
  const close = localToUtc(signupCloseAt, ev.timezone);
  if (ev.drawnAt && close.getTime() !== ev.signupCloseAt.getTime()) done('Not saved: signups can’t move after the draw.');

  await db.update(schema.events).set({ ...rest, signupCloseAt: close }).where(eq(schema.events.id, ev.id));

  const times = formData.getAll('planTime').map(String);
  const labels = formData.getAll('planLabel').map(String);
  await db.delete(schema.eventPlanItems).where(eq(schema.eventPlanItems.eventId, ev.id));
  const plan = labels
    .map((label, i) => ({ eventId: ev.id, position: i + 1, time: times[i]?.trim() || null, label: label.trim() }))
    .filter((p) => p.label);
  if (plan.length) await db.insert(schema.eventPlanItems).values(plan.map((p, i) => ({ ...p, position: i + 1 })));

  await log(ev, null, 'event', 'Saved event details' + (formData.get('notify') === 'on' ? ' and emailed guests' : ''));
  let msg = 'Event details saved.';
  if (formData.get('notify') === 'on') {
    const updated = await getEvent();
    msg += ` Emailed ${await sendEventChanged(updated, eventChanges(ev, updated))} guests.`;
  }
  done(msg);
}

function localToUtc(local: string, tz: string): Date {
  const asUtc = new Date(local + (local.length === 16 ? ':00' : '') + 'Z');
  const inTz = new Date(asUtc.toLocaleString('en-US', { timeZone: tz }));
  const utc = new Date(asUtc.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(asUtc.getTime() - (inTz.getTime() - utc.getTime()));
}

export async function resetDrawAction(formData: FormData) {
  await requireAdmin();
  const ev = await getEvent();
  try {
    done(await resetTheDraw(ev, formData.get('confirm')));
  } catch (e) {
    if (e instanceof OpError) done(e.message);
    throw e;
  }
}

export async function reshuffleAction() {
  await requireAdmin();
  const ev = await getEvent();
  try {
    done(await reshuffleOrder(ev));
  } catch (e) {
    if (e instanceof OpError) done(e.message);
    throw e;
  }
}
