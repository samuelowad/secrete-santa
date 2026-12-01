import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { and, count, eq, gt, isNull, lt } from 'drizzle-orm';
import { db, schema } from '@/db';
import { adminEmails, env } from './env';
import { now } from './time';
import { getEvent } from './event';
import { sendMail, templates } from './mail';

const SESSION_COOKIE = 'ss_session';
const SESSION_DAYS = 60;
const LINK_MINUTES = 15;

const hash = (v: string) => createHash('sha256').update(v + env.AUTH_SECRET).digest('hex');
const token = () => randomBytes(32).toString('base64url');

export function normaliseEmail(email: string) {
  return email.trim().toLowerCase();
}

export type LinkResult = { ok: true } | { ok: false; reason: 'invite' | 'rate' };

const LIMIT_PER_EMAIL = 3; // per 15 minutes
const LIMIT_PER_IP = 10; // per hour

/**
 * Emails a sign-in link. New people need the invite code (from the host's invite link);
 * people who already signed up, and admins, don't. Rate limited per email and per IP.
 */
export async function sendMagicLink(rawEmail: string, opts: { invite?: string; ip: string; next?: string }): Promise<LinkResult> {
  const email = normaliseEmail(rawEmail);
  const ev = await getEvent();

  const since15 = new Date(Date.now() - 15 * 60000);
  const since60 = new Date(Date.now() - 60 * 60000);
  const [{ byEmail }] = await db
    .select({ byEmail: count() })
    .from(schema.authRequests)
    .where(and(eq(schema.authRequests.email, email), gt(schema.authRequests.createdAt, since15)));
  const [{ byIp }] = await db
    .select({ byIp: count() })
    .from(schema.authRequests)
    .where(and(eq(schema.authRequests.ip, opts.ip), gt(schema.authRequests.createdAt, since60)));
  if (byEmail >= LIMIT_PER_EMAIL || byIp >= LIMIT_PER_IP) return { ok: false, reason: 'rate' };
  await db.insert(schema.authRequests).values({ email, ip: opts.ip });
  // housekeeping: forget requests older than a day
  await db.delete(schema.authRequests).where(lt(schema.authRequests.createdAt, new Date(Date.now() - 86400000)));

  const [known] = await db
    .select({ id: schema.participants.id })
    .from(schema.participants)
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(and(eq(schema.users.email, email), eq(schema.participants.eventId, ev.id)));
  const invited = !!opts.invite && safeEqual(opts.invite, ev.inviteCode);
  if (!known && !adminEmails.has(email) && !invited) return { ok: false, reason: 'invite' };

  const [user] = await db
    .insert(schema.users)
    .values({ email })
    .onConflictDoUpdate({ target: schema.users.email, set: { email } })
    .returning();
  await issueLoginLink(user.id, email, opts.next);
  return { ok: true };
}

/** Creates a one-time sign-in link for a user and emails it. Used by sign-in and by the host's "Resend sign-in link". */
export async function issueLoginLink(userId: string, email: string, next = '/home') {
  const t = token();
  await db.insert(schema.loginTokens).values({
    tokenHash: hash(t),
    userId,
    expiresAt: new Date(Date.now() + LINK_MINUTES * 60000),
  });
  const url = `${env.APP_URL}/auth/confirm?token=${t}&next=${encodeURIComponent(next)}`;
  // Local testing: print the link in the terminal running `npm run dev` (never in production).
  if (process.env.NODE_ENV !== 'production') console.log(`\n[auth] Sign-in link for ${email}:\n${url}\n[mail] Preview every email: ${env.APP_URL}/admin/emails\n`);
  await sendMail(email, templates.magicLink(url)).catch((e) => {
    if (process.env.NODE_ENV === 'production') throw e;
    console.warn('[mail] could not send (fine locally, use the link above):', e.message);
  });
}

/** Signs a user out everywhere (e.g. after the host changes their email). */
export async function endAllSessions(userId: string) {
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, userId));
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Best-effort client IP (Vercel and most proxies set x-forwarded-for). */
export async function clientIp() {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
}

/** Consumes a magic-link token and returns the user id, or null if invalid/expired/used. */
export async function consumeLoginToken(t: string): Promise<string | null> {
  const [row] = await db
    .update(schema.loginTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(schema.loginTokens.tokenHash, hash(t)),
        isNull(schema.loginTokens.usedAt),
        gt(schema.loginTokens.expiresAt, new Date()),
      ),
    )
    .returning();
  return row?.userId ?? null;
}

export async function createSession(userId: string) {
  const id = token();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400000);
  await db.insert(schema.sessions).values({ idHash: hash(id), userId, expiresAt });
  (await cookies()).set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.APP_URL.startsWith('https://'),
    path: '/',
    expires: expiresAt,
  });
}

export async function signOut() {
  const jar = await cookies();
  const id = jar.get(SESSION_COOKIE)?.value;
  if (id) await db.delete(schema.sessions).where(eq(schema.sessions.idHash, hash(id)));
  jar.delete(SESSION_COOKIE);
}

export type SessionUser = { id: string; email: string; isAdmin: boolean };

export async function getUser(): Promise<SessionUser | null> {
  const id = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const [row] = await db
    .select({ id: schema.users.id, email: schema.users.email })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.idHash, hash(id)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  if (!row) return null;
  return { ...row, isAdmin: adminEmails.has(row.email) };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect('/');
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isAdmin) redirect('/home');
  return user;
}

/** For cron routes: `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this automatically). */
export function isCronRequest(req: Request): boolean {
  return req.headers.get('authorization') === `Bearer ${env.CRON_SECRET}`;
}

export { now };
