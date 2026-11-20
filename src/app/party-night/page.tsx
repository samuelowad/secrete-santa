import Link from 'next/link';
import { requireParticipant } from '@/lib/participant';
import { RulesButton, Snow } from '@/components/ui';
import { Mascot } from '@/components/Mascot';

export default async function PartyNight() {
  const { event } = await requireParticipant();
  return (
    <main className="screen deep">
      <Snow count={26} seed={71.9} />
      <div className="between">
        <span className="logo">Secret Santa</span>
        <RulesButton from="/party-night" />
      </div>
      <div className="stack center" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Mascot pose="party" size={230} style={{ animation: 'bob 3.6s ease-in-out infinite' }} />
        <span className="pill gold">Party night</span>
        <h1 className="h1" style={{ fontSize: 38 }}>
          Eyes on the <i>big screen.</i>
        </h1>
        <p className="lead" style={{ maxWidth: 300 }}>
          The host runs the reveals. Find your number on the running order. When it’s called, bring your gift up.
        </p>
      </div>
      <Link href="/party" className="btn white block">
        Party details
      </Link>
      <p className="small center" style={{ margin: 0 }}>
        Everyone gets tagged in the final video{event.hostInstagram ? ` from ${event.hostInstagram}` : ''}.
      </p>
    </main>
  );
}
