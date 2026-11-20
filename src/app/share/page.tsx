import { redirect } from 'next/navigation';
import { myTarget, requireParticipant } from '@/lib/participant';
import { shortDay } from '@/lib/time';
import { BackLink } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { StoryMaker } from './StoryMaker';

export default async function Share() {
  const { event, me } = await requireParticipant();
  const t = await myTarget(event.id, me.id);
  if (!t?.codename) redirect('/home');
  return (
    <main className="screen deep">
      <div className="between">
        <BackLink href="/target" />
        <span className="small">Story preview</span>
      </div>
      {/* Hidden source for the mascot drawn into the image */}
      <div style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true">
        <Mascot id="story-mascot" pose="shades" size={480} />
      </div>
      <StoryMaker codename={t.codename} partyLabel={shortDay(event.partyDate)} handle={event.hostInstagram ?? ''} />
    </main>
  );
}
