import 'server-only';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import type { Event } from '@/db/schema';
import { clipDays, today } from './event';

const EXT: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
  'video/x-m4v': 'm4v',
};

export function extFor(contentType: string, filename?: string) {
  const fromName = filename?.split('.').pop()?.toLowerCase();
  return EXT[contentType] ?? (fromName && /^[a-z0-9]{2,5}$/.test(fromName) ? fromName : 'bin');
}

export function clipKeyPrefix(eventId: string, participantId: string) {
  return `clips/${eventId}/${participantId}/`;
}

export function newOriginalKey(eventId: string, participantId: string, day: string, ext: string) {
  return `${clipKeyPrefix(eventId, participantId)}${day}-orig-${randomUUID().slice(0, 8)}.${ext}`;
}

/** Which day a participant may upload for: today, or an earlier clip day (replace / catch-up), until the window ends. */
export function uploadableDay(ev: Event, requested?: string | null): { ok: true; day: string } | { ok: false; error: string } {
  if (!ev.drawnAt) return { ok: false, error: 'Clips open after the draw.' };
  const days = clipDays(ev);
  const t = today(ev);
  if (t < days[0]) return { ok: false, error: 'Clips haven’t started yet.' };
  if (t > days[days.length - 1]) return { ok: false, error: 'Clip uploads are closed.' };
  const day = requested ?? t;
  if (!days.includes(day) || day > t) return { ok: false, error: 'You can only upload for today or an earlier day.' };
  return { ok: true, day };
}

export async function clipsFor(participantId: string) {
  return db.select().from(schema.clips).where(eq(schema.clips.participantId, participantId));
}
