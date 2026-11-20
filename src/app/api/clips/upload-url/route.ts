import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getUser } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import { findParticipant, myTarget } from '@/lib/participant';
import { extFor, newOriginalKey, uploadableDay } from '@/lib/clips';
import { MAX_UPLOAD_BYTES, presignUpload } from '@/lib/storage';

const Body = z.object({
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  size: z.number().int().positive(),
  contentType: z.string().regex(/^video\//, 'Only video files'),
  filename: z.string().max(200).optional(),
});

/** Step 1 of an upload: check the request and hand back a short-lived URL the phone uploads to directly. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  const { day: requested, size, contentType, filename } = parsed.data;

  const event = await getEvent();
  const me = await findParticipant(event.id, user.id);
  if (!me || !(await myTarget(event.id, me.id))) return NextResponse.json({ error: 'You’re not in the draw.' }, { status: 403 });
  if (size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: `That video is too big (max ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB). Trim it to 20 seconds.` }, { status: 413 });
  }
  const d = uploadableDay(event, requested);
  if (!d.ok) return NextResponse.json({ error: d.error }, { status: 400 });

  const key = newOriginalKey(event.id, me.id, d.day, extFor(contentType, filename));
  const url = await presignUpload(key, contentType);
  return NextResponse.json({ url, key, day: d.day });
}
