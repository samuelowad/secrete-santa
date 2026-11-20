import Link from 'next/link';
import { redirect } from 'next/navigation';
import { and, count, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { requireParticipant } from '@/lib/participant';
import { clipDays } from '@/lib/event';
import { now, shortDay } from '@/lib/time';
import { env } from '@/lib/env';
import { Header, RulesButton, Snow } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { Countdown } from '@/components/Countdown';
import { InstallBanner, InviteButton } from './client';

export default async function Waiting() {
  const { event } = await requireParticipant();
  if (event.drawnAt) redirect('/home');
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.participants)
    .where(and(eq(schema.participants.eventId, event.id), eq(schema.participants.rsvp, 'yes')));
  const tones = ['#D7263D', '#F4B63F', '#2A8A5C', '#8EC5FF'];

  return (
    <main className="screen dark">
      <div aria-hidden="true" style={{ position: 'absolute', left: '50%', top: 40, width: 420, height: 420, marginLeft: -210, borderRadius: '50%', background: 'radial-gradient(circle, rgba(244,182,63,0.30) 0%, rgba(244,182,63,0.06) 45%, rgba(18,63,44,0) 70%)', animation: 'glow 5s ease-in-out infinite' }} />
      <Snow count={22} seed={83.1} />
      <Header
        right={
          <>
            <Link href="/signup" className="link-back">
              Edit answers
            </Link>
            <RulesButton from="/waiting" />
          </>
        }
      />

      <div className="stack center" style={{ alignItems: 'center', gap: 4 }}>
        <Mascot pose="sleep" size={200} style={{ animation: 'bob 4.2s ease-in-out infinite' }} />
        <h1 className="h1 rise" style={{ fontSize: 36, marginTop: 8 }}>
          You’re in. <i>Shh.</i>
        </h1>
        <p className="lead rise d1">Your codename drops here on the morning of {shortDay(clipDays(event)[0])}.</p>
      </div>

      <div className="card-glass stack rise d2" style={{ gap: 14, padding: '20px 18px', borderRadius: 28 }}>
        <span className="kicker">The draw happens in</span>
        <Countdown to={event.signupCloseAt.toISOString()} serverNow={now().toISOString()} />
      </div>

      <div className="stack rise d3" style={{ gap: 12 }}>
        <span className="small">
          <b style={{ color: '#fff' }}>{n} people</b> are in. You won’t know who’s who.
        </span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }} aria-hidden="true">
          {Array.from({ length: Math.min(n, 40) }, (_, i) => (
            <span key={i} style={{ width: 40, height: 40, borderRadius: '50%', background: tones[i % 4], color: i % 4 === 1 || i % 4 === 3 ? '#1B2430' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, border: '2px solid var(--pine)', boxShadow: '0 0 0 1.5px rgba(255,255,255,0.25)', animation: `pop .5s var(--spring) ${(0.4 + i * 0.06).toFixed(2)}s both` }}>
              ?
            </span>
          ))}
        </div>
      </div>

      <InstallBanner />
      <div className="grid2">
        <Link href="/party" className="btn gold">
          Party details
        </Link>
        <InviteButton url={`${env.APP_URL}/?invite=${event.inviteCode}`} />
      </div>
    </main>
  );
}

