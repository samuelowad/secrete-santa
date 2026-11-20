import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { getUser } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import { presignDownload } from '@/lib/storage';

export const dynamic = 'force-dynamic';

/** Host only: download one clip. /api/admin/clips/file?participant=<id>&day=YYYY-MM-DD */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user?.isAdmin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const ev = await getEvent();
  const params = new URL(req.url).searchParams;
  const participant = params.get('participant') ?? '';
  const day = params.get('day') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(participant) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return NextResponse.json({ error: 'bad request' }, { status: 400 });

  const [row] = await db
    .select({ name: schema.participants.name, handle: schema.participants.instagram, key: schema.clips.objectKey })
    .from(schema.clips)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.clips.participantId))
    .where(and(eq(schema.participants.eventId, ev.id), eq(schema.participants.id, participant), eq(schema.clips.day, day)));
  if (!row) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'guest';
  const ext = row.key.split('.').pop() ?? 'mp4';
  return NextResponse.redirect(await presignDownload(row.key, `${safe(row.name)} (${safe(row.handle)}) - ${day}.${ext}`));
}
