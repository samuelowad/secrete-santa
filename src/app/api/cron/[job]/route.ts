import { NextResponse } from 'next/server';
import { isCronRequest } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import { drawIfDue, sendClipReminders } from '@/lib/jobs';
import { processPending } from '@/lib/video';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * Scheduled jobs (see vercel.json). Locally: curl -H "Authorization: Bearer $CRON_SECRET" localhost:3001/api/cron/draw
 *   draw       daily just after signups close: runs the draw if it's due
 *   reminders  daily at 19:00 Budapest: emails anyone missing today's clip
 *   clips      safety net: compresses anything that didn't get processed
 */
export async function GET(req: Request, { params }: { params: Promise<{ job: string }> }) {
  if (!isCronRequest(req)) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const { job } = await params;
  const ev = await getEvent();
  if (job === 'draw') return NextResponse.json(await drawIfDue(ev));
  if (job === 'reminders') return NextResponse.json({ sent: await sendClipReminders(ev) });
  if (job === 'clips') return NextResponse.json({ processed: await processPending(5) });
  return NextResponse.json({ error: 'unknown job' }, { status: 404 });
}
