import { redirect } from 'next/navigation';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getEvent, isPartyDay, signupsOpen } from '@/lib/event';
import { findParticipant, myTarget } from '@/lib/participant';
import { Header, Snow } from '@/components/ui';
import { Mascot } from '@/components/Mascot';

/** Sends each person to the right screen for where they are in the timeline. */
export default async function Home() {
  const user = await requireUser();
  const event = await getEvent();
  const me = await findParticipant(event.id, user.id);

  if (!me) {
    if (user.isAdmin) redirect('/admin');
    if (signupsOpen(event)) redirect('/signup');
    return (
      <main className="screen dark">
        <Snow />
        <Header />
        <div className="stack center" style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <Mascot pose="sleep" size={200} />
          <h1 className="h1">Signups are <i>closed.</i></h1>
          <p className="lead">The draw has happened. Message the host if you think this is a mistake.</p>
        </div>
      </main>
    );
  }

  if (me.rsvp === 'pending') redirect('/rsvp');
  if (me.rsvp === 'yes' && !me.onboardedAt) redirect('/how-it-works');
  if (!event.drawnAt) redirect(me.rsvp === 'yes' ? '/waiting' : '/party');

  const target = await myTarget(event.id, me.id);
  if (!target) redirect('/party');
  if (isPartyDay(event)) redirect('/party-night');
  redirect('/target');

  // unreachable, keeps TS happy about the return type
  return <Link href="/target">Continue</Link>;
}
