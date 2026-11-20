import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { getUser } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import { presignDownload } from '@/lib/storage';

export const dynamic = 'force-dynamic';

const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'guest';
/** "Anna K (@anna.k)": the handle keeps two guests with the same name from overwriting each other's files. */
const label = (name: string, handle: string) => `${safe(name)} (${safe(handle)})`;

/**
 * Host only. Short-lived download links for clips.
 *   ?participant=<id>  one person's clips   -> "<Name (@handle)>/<day>.mp4"
 *   ?day=YYYY-MM-DD    everyone's for a day -> "<day>/<Name (@handle)>.mp4"
 *   (neither)          everything           -> "<Name (@handle)>/<day>.mp4"
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const ev = await getEvent();
  const params = new URL(req.url).searchParams;
  const participant = params.get('participant');
  const day = params.get('day');
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return NextResponse.json({ error: 'bad day' }, { status: 400 });

  const rows = await db
    .select({ name: schema.participants.name, handle: schema.participants.instagram, day: schema.clips.day, key: schema.clips.objectKey })
    .from(schema.clips)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.clips.participantId))
    .where(
      and(
        eq(schema.participants.eventId, ev.id),
        participant ? eq(schema.participants.id, participant) : undefined,
        day ? eq(schema.clips.day, day) : undefined,
      ),
    )
    .orderBy(schema.participants.name, schema.clips.day);

  const files = await Promise.all(
    rows.map(async (r) => {
      const ext = r.key.split('.').pop() ?? 'mp4';
      const who = label(r.name, r.handle);
      const name = day ? `${r.day}/${who}.${ext}` : `${who}/${r.day}.${ext}`;
      return { name, url: await presignDownload(r.key, name.replace('/', ' - ')) };
    }),
  );
  return NextResponse.json(files);
}
