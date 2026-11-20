import { NextResponse } from 'next/server';
import { consumeLoginToken, createSession } from '@/lib/auth';
import { env } from '@/lib/env';

const safe = (next: string | null) => (next && next.startsWith('/') && !next.startsWith('//') ? next : '/home');

/**
 * GET never signs anyone in: email scanners (Outlook Safe Links etc.) open links automatically,
 * and that would burn the one-time token. GET just forwards to the confirm page.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const to = new URL('/auth/confirm', req.url);
  to.searchParams.set('token', url.searchParams.get('token') ?? '');
  to.searchParams.set('next', safe(url.searchParams.get('next')));
  return NextResponse.redirect(to);
}

/** The confirm page's button posts here: this is where the token is used up and the session starts. */
export async function POST(req: Request) {
  // Only accept the form from our own confirm page (blocks login-CSRF from other sites).
  // The confirm page sends no referrer, so browsers may send `Origin: null`; Sec-Fetch-Site is the reliable signal.
  const site = req.headers.get('sec-fetch-site');
  const origin = req.headers.get('origin');
  const crossSite = site ? site !== 'same-origin' && site !== 'none' : !!origin && origin !== 'null' && origin !== new URL(env.APP_URL).origin;
  if (crossSite) return new NextResponse('Forbidden', { status: 403 });
  const form = await req.formData();
  const token = String(form.get('token') ?? '');
  const next = safe(String(form.get('next') ?? ''));
  const userId = token ? await consumeLoginToken(token) : null;
  if (!userId) return NextResponse.redirect(new URL('/?error=link', req.url), { status: 303 });
  await createSession(userId);
  return NextResponse.redirect(new URL(next, req.url), { status: 303 });
}
