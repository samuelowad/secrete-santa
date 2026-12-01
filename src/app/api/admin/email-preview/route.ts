import { NextResponse } from 'next/server';
import { getUser } from '@/lib/auth';
import { SAMPLES } from '@/lib/email-samples';

export const dynamic = 'force-dynamic';


/**
 * Host only (or anyone in local dev): /api/admin/email-preview?t=targetReady[&format=text]
 * Returns the email exactly as it would be sent.
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (process.env.NODE_ENV === 'production' && !user?.isAdmin) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const params = new URL(req.url).searchParams;
  const t = params.get('t') as keyof typeof SAMPLES | null;
  if (!t || !(t in SAMPLES)) return NextResponse.json({ templates: Object.keys(SAMPLES) });
  const mail = SAMPLES[t]();
  if (params.get('format') === 'text') {
    return new Response(`Subject: ${mail.subject}\n\n${mail.text}\n\n--\nPowered by Petezy · https://getpetezy.com`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }
  return new Response(mail.html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
}
