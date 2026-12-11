import { redirect } from 'next/navigation';
import { requireParticipant, setRsvp } from '@/lib/participant';
import { shortDay, shortDateTime } from '@/lib/time';
import { BackLink, Snow } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { SubmitButton } from '@/components/SubmitButton';

async function answer(formData: FormData) {
  'use server';
  const ctx = await requireParticipant();
  const value = formData.get('rsvp');
  if (value !== 'yes' && value !== 'no') redirect('/rsvp');
  const res = await setRsvp(ctx, value);
  if (!res.ok) redirect('/rsvp?check=1&error=' + encodeURIComponent(res.error));
  if (value === 'yes' && !ctx.me.onboardedAt) redirect('/how-it-works');
  redirect(value === 'yes' ? '/home' : '/party');
}

/** First-time RSVP, and the "Still coming?" check (?check=1) the host can resend any time. */
export default async function Rsvp({ searchParams }: { searchParams: Promise<{ check?: string; error?: string; pick?: string }> }) {
  const { event, me } = await requireParticipant();
  const { check, error, pick } = await searchParams;
  const recheck = !!check || me.rsvp !== 'pending';
  const drawn = !!event.drawnAt;
  const party = `${shortDay(event.partyDate)}${event.doorsTime ? ', ' + event.doorsTime : ''}`;

  return (
    <main className="screen dark">
      <Snow count={22} seed={37.7} />
      <div className="between">
        <BackLink href={recheck ? '/party' : '/signup'} />
        <span className="small">{recheck ? 'Quick check' : 'Last step'}</span>
      </div>

      <div className="stack center" style={{ alignItems: 'center', gap: 8 }}>
        <Mascot pose="party" size={190} style={{ animation: 'bob 3.8s ease-in-out infinite' }} />
        <h1 className="h1 rise">
          {recheck ? 'Still' : 'Are you'} <i>coming?</i>
        </h1>
        <p className="lead rise d1">
          {recheck
            ? `Checking numbers for ${party}. One tap, done.`
            : `${party}. Only people who come are in the draw, so every gift has someone to open it.`}
        </p>
        {recheck && me.rsvpAt && (
          <span className="pill" style={{ background: 'rgba(255,255,255,0.1)', color: 'var(--mint)', fontWeight: 400 }}>
            Your last answer: <b style={{ color: '#fff' }}>{me.rsvp === 'yes' ? 'Coming' : me.rsvp === 'no' ? 'Not coming' : '—'}</b> ·{' '}
            {shortDateTime(me.rsvpAt, event.timezone)}
          </span>
        )}
      </div>

      <form action={answer} className="stack grow" style={{ gap: 18, flex: 1 }}>
        <div role="radiogroup" aria-label={`Are you coming on ${shortDay(event.partyDate)}?`} className="stack rise d2">
          <label className="choice yes">
            <input type="radio" name="rsvp" value="yes" defaultChecked={pick ? pick === 'yes' : recheck && me.rsvp === 'yes'} />
            <span className="dot" />
            <span>
              <b>{recheck ? 'Yes, still coming' : 'Yes, I’ll be there'}</b>
              <small>Put me in the draw</small>
            </span>
          </label>
          <label className="choice no">
            <input type="radio" name="rsvp" value="no" defaultChecked={pick ? pick === 'no' : recheck && me.rsvp === 'no'} />
            <span className="dot" />
            <span>
              <b>I can’t make it</b>
              <small>Keep me out of the draw</small>
            </span>
          </label>
        </div>

        <p className="alert glass rsvp-no-note">
          {drawn
            ? 'Thanks for saying. The host is told right away, your gift gets rerouted and your target gets a new Santa. Nobody else is told why.'
            : 'No worries. You won’t get a codename or a gift this year. Switch back any time before signups close.'}
        </p>
        {error && (
          <p className="alert red" role="alert">
            {error}
          </p>
        )}

        <div className="stack grow">
          <SubmitButton className="btn block rsvp-yes-btn" pending="Saving…">{recheck ? 'Yes, still coming' : 'Confirm, I’m coming'}</SubmitButton>
          <SubmitButton className="btn ghost block rsvp-no-btn" pending="Saving…">Confirm, I can’t make it</SubmitButton>
          <span className="small center">Plans change. You can update this any time from the Party tab.</span>
        </div>
      </form>
    </main>
  );
}
