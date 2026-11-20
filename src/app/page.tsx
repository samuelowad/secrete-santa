import { redirect } from 'next/navigation';
import { clientIp, getUser, sendMagicLink } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import { shortDay } from '@/lib/time';
import { Mascot } from '@/components/Mascot';
import { Lights, Snow, huf } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';

async function requestLink(formData: FormData) {
  'use server';
  const email = String(formData.get('email') ?? '').trim();
  const invite = String(formData.get('invite') ?? '').trim();
  const back = (q: string) => redirect(`/?${q}${invite ? `&invite=${encodeURIComponent(invite)}` : ''}`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) back('error=email');
  const res = await sendMagicLink(email, { invite, ip: await clientIp() });
  if (!res.ok) back(`error=${res.reason}`);
  back('sent=' + encodeURIComponent(email));
}

const ERRORS: Record<string, string> = {
  email: 'That email doesn’t look right.',
  invite: 'This Secret Santa is invite-only. Open the invite link the host sent you, then try again.',
  rate: 'Too many sign-in emails. Wait a few minutes and try again.',
  link: 'That sign-in link has expired or was already used. Request a new one.',
};

export default async function Landing({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string; invite?: string }> }) {
  if (await getUser()) redirect('/home');
  const { sent, error, invite } = await searchParams;
  const ev = await getEvent();

  return (
    <main className="screen" style={{ padding: 0, gap: 0 }}>
      <div style={{ position: 'relative', height: 600, background: 'var(--pine)', overflow: 'hidden', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div aria-hidden="true" style={{ position: 'absolute', left: '50%', top: 150, width: 420, height: 420, marginLeft: -210, borderRadius: '50%', background: 'radial-gradient(circle, rgba(244,182,63,0.35) 0%, rgba(244,182,63,0.08) 45%, rgba(18,63,44,0) 70%)', animation: 'glow 5s ease-in-out infinite' }} />
        <Snow count={24} />
        <Lights />
        <div className="between rise" style={{ width: '100%', padding: '54px 24px 0', position: 'relative' }}>
          <span className="logo" style={{ color: '#fff', fontSize: 26 }}>Secret Santa</span>
          <span className="pill outline-gold">MMXXVI</span>
        </div>
        <div className="bob" style={{ marginTop: 30, position: 'relative' }}>
          <Mascot pose="shades" size={240} />
        </div>
        <h1 className="h1 rise d2 center" style={{ color: '#fff', padding: '0 24px', marginTop: 10, position: 'relative' }}>
          Someone’s shopping
          <br />
          for <i style={{ color: 'var(--gold)' }}>you.</i>
        </h1>
        <svg width="100%" height="70" viewBox="0 0 390 70" preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', left: 0, bottom: -1 }}>
          <path d="M0 40 C 90 6, 200 8, 290 28 C 340 38, 370 40, 390 34 L390 70 L0 70 Z" fill="#F3F8FC" />
        </svg>
      </div>

      <div style={{ overflow: 'hidden', background: 'var(--red)', color: '#fff', transform: 'rotate(-2deg)', margin: '4px -10px 0', padding: '10px 0' }}>
        <div style={{ display: 'flex', width: 'max-content', gap: 28, fontSize: 14, fontWeight: 600, letterSpacing: '0.06em', whiteSpace: 'nowrap', animation: 'marquee 18s linear infinite' }}>
          {[0, 1].map((k) => (
            <span key={k} style={{ display: 'flex', gap: 28 }} aria-hidden={k === 1}>
              <span>{huf(ev.budgetHuf).toUpperCase()} MAX</span>
              <span style={{ color: 'var(--gold)' }}>✦</span>
              <span>GIFTS BY {shortDay(ev.giftDeadline).toUpperCase()}</span>
              <span style={{ color: 'var(--gold)' }}>✦</span>
              <span>PARTY {shortDay(ev.partyDate).toUpperCase()}</span>
              <span style={{ color: 'var(--gold)' }}>✦</span>
              <span>NAMES STAY SECRET</span>
              <span style={{ color: 'var(--gold)' }}>✦</span>
            </span>
          ))}
        </div>
      </div>

      <div style={{ padding: '26px 22px 32px', display: 'flex', flexDirection: 'column', gap: 18, flex: 1 }}>
        <p className="lead center rise d3">You’ll know them only by a codename. Every name comes out at the party.</p>
        {[
          ['1', 'Sign up', 'A few taps on what you like. No wishlist.'],
          ['2', 'Get a codename', 'That’s the only thing you know about them.'],
          ['3', 'Film a clip every day', 'It all plays on the big screen at the party.'],
        ].map(([n, t, b], i) => (
          <div key={n} className="card row rise" style={{ padding: '16px 18px', gap: 14, animationDelay: `${0.45 + i * 0.12}s` }}>
            <span style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 34, fontWeight: 600, color: 'var(--red)', width: 34, textAlign: 'center', flex: 'none' }}>{n}</span>
            <span className="stack" style={{ gap: 2 }}>
              <b style={{ fontSize: 15 }}>{t}</b>
              <span className="small">{b}</span>
            </span>
          </div>
        ))}

        {sent ? (
          <div className="card center pop grow" role="status">
            <h2 className="h2">Check your email</h2>
            <p className="lead" style={{ marginTop: 6 }}>
              We sent a sign-in link to <b>{sent}</b>. It works for 15 minutes.
            </p>
          </div>
        ) : (
          <form action={requestLink} className="stack grow rise d5">
            <label htmlFor="email" style={{ fontSize: 14, fontWeight: 600 }}>
              Your email
            </label>
            <input id="email" name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="input round" />
            {invite && <input type="hidden" name="invite" value={invite} />}
            {error && (
              <p className="alert red" role="alert">
                {ERRORS[error] ?? 'Something went wrong. Try again.'}
              </p>
            )}
            <SubmitButton pending="Sending your link…">Send me a sign-in link</SubmitButton>
            <p className="small center" style={{ margin: 0 }}>
              {invite ? 'You’re invited. ' : 'Invite-only. Already signed up? Just enter your email. '}No password. The link works for 15 minutes.
            </p>
          </form>
        )}
      </div>
    </main>
  );
}
