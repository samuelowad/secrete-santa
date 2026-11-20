import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { requireParticipant } from '@/lib/participant';
import { huf } from '@/components/ui';
import { shortDay } from '@/lib/time';
import { clipDays } from '@/lib/event';
import { Snow } from '@/components/ui';
import { Carousel } from './Carousel';

async function done() {
  'use server';
  const { me } = await requireParticipant();
  await db.update(schema.participants).set({ onboardedAt: new Date() }).where(eq(schema.participants.id, me.id));
  redirect('/home');
}

export default async function HowItWorks() {
  const { event } = await requireParticipant();
  const days = clipDays(event);
  const cards = [
    { glyph: '?', ink: '#D7263D', bg: '#FDE7EA', kicker: 'You get a codename', title: 'Someone, but who?', body: `On ${shortDay(days[0])} you see who you’re buying for: a codename, their gender and a few hints. Never a name.` },
    { glyph: `${Math.round(event.budgetHuf / 1000)}k`, ink: '#1E6B47', bg: '#E2F2E8', kicker: 'The gift', title: `${huf(event.budgetHuf)}. Ready by ${shortDay(event.giftDeadline)}.`, body: `Wrap it, label it with the codename only, and bring it to the party on ${shortDay(event.partyDate)}.` },
    { glyph: String(days.length), ink: '#A86F00', bg: '#FDF1D8', kicker: 'The clips', title: 'Upload one clip a day.', body: `Up to 20 seconds, ${shortDay(days[0])} to ${shortDay(days[days.length - 1])}. Only the host sees them. They all play on the big screen on the night.` },
    { glyph: 'shh', ink: '#123F2C', bg: '#E4EEF8', kicker: 'The secret', title: 'Tell no one.', body: 'Don’t say who you got, don’t hint, don’t ask around. Every name comes out at the party, one at a time.' },
  ];
  return (
    <main className="screen dark">
      <Snow count={20} seed={41.7} />
      <Carousel cards={cards} done={done} />
    </main>
  );
}
