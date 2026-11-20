import { NextResponse, after } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, schema } from '@/db';
import { getUser } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import { findParticipant } from '@/lib/participant';
import { clipKeyPrefix, uploadableDay } from '@/lib/clips';
import { MAX_UPLOAD_BYTES, deleteObject, headObject } from '@/lib/storage';
import { processClip } from '@/lib/video';

export const maxDuration = 300; // compression runs after the response, inside this budget

const Body = z.object({ key: z.string().min(1), day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

/** Step 2: the phone says "done". We check the file really landed, save the row, then compress in the background. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  const { key, day } = parsed.data;

  const event = await getEvent();
  const me = await findParticipant(event.id, user.id);
  if (!me) return NextResponse.json({ error: 'Not a participant' }, { status: 403 });
  if (!key.startsWith(clipKeyPrefix(event.id, me.id)) || !key.includes(`/${day}-orig-`)) {
    return NextResponse.json({ error: 'That upload doesn’t belong to you.' }, { status: 403 });
  }
  const d = uploadableDay(event, day);
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: 400 });

  const head = await headObject(key);
  if (!head) return NextResponse.json({ error: 'Upload not found. Try again.' }, { status: 400 });
  if (head.size > MAX_UPLOAD_BYTES) {
    await deleteObject(key);
    return NextResponse.json({ error: 'That video is too big.' }, { status: 413 });
  }

  const [existing] = await db
    .select()
    .from(schema.clips)
    .where(and(eq(schema.clips.participantId, me.id), eq(schema.clips.day, day)));

  const values = {
    objectKey: key,
    originalKey: key,
    contentType: head.contentType ?? 'video/mp4',
    sizeBytes: head.size,
    status: 'uploaded' as const,
    error: null,
    uploadedAt: new Date(),
    processedAt: null,
  };
  const [clip] = existing
    ? await db.update(schema.clips).set(values).where(eq(schema.clips.id, existing.id)).returning()
    : await db.insert(schema.clips).values({ ...values, participantId: me.id, day }).returning();

  // Replacing: clean up the previous files once the new row is in place.
  if (existing) {
    const old = new Set([existing.objectKey, existing.originalKey]);
    old.delete(key);
    for (const k of old) await deleteObject(k).catch(() => {});
  }

  after(() => processClip(clip.id));
  return NextResponse.json({ ok: true, id: clip.id, replaced: !!existing });
}
