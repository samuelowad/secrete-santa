import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { clipDays, getEvent } from '@/lib/event';
import { shortDateTime, shortDay } from '@/lib/time';
import { Icon, huf } from '@/components/ui';

export default async function Rules({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  await requireUser();
  const ev = await getEvent();
  const { from } = await searchParams;
  const back = from && from.startsWith('/') && !from.startsWith('//') ? from : '/home';
  const days = clipDays(ev);
  const rules: [string, string][] = [
    [`Max ${huf(ev.budgetHuf)}.`, 'Spend less if you like, never more.'],
    [`Sign up by ${shortDateTime(ev.signupCloseAt, ev.timezone)}.`, 'The draw runs once, then it’s final.'],
    ['Codename only.', 'Label the gift with it. No real names anywhere.'],
    [`One clip a day, ${shortDay(days[0])} to ${shortDay(days[days.length - 1])}.`, 'Up to 20 seconds, face the camera. You can replace a clip.'],
    ['Keep it secret.', 'Don’t tell anyone who you got, and don’t fish for who got you.'],
    [`Be there ${shortDay(ev.partyDate)}.`, 'Plans changed? Update your RSVP in the Party tab as early as you can.'],
    ['Wait for your number.', 'The host reveals one Santa at a time on the big screen.'],
  ];
  const tones = [
    ['#FDE7EA', '#9E1B2C'],
    ['#E2F2E8', '#14532F'],
    ['#FDF1D8', '#7A5200'],
  ];

  return (
    <main className="screen" style={{ padding: 0, background: 'rgba(11,32,22,0.55)' }}>
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'var(--ice)', zIndex: -1 }} />
      <div aria-hidden="true" style={{ position: 'absolute', inset: 0, background: 'rgba(11,32,22,0.6)', animation: 'fade .4s ease-out both' }} />
      <div role="dialog" aria-modal="true" aria-labelledby="rules-title" style={{ marginTop: 'auto', background: 'var(--paper)', borderRadius: '32px 32px 0 0', padding: '12px 22px 28px', display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 -20px 40px rgba(0,0,0,0.2)', animation: 'sheet .6s cubic-bezier(.2,.9,.3,1) both' }}>
        <span aria-hidden="true" style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 999, background: 'var(--line)' }} />
        <div className="between">
          <h1 id="rules-title" className="h1">
            The <i>rules</i>
          </h1>
          <Link href={back} className="icon-btn" aria-label="Close rules" style={{ background: '#EEF3F7', boxShadow: 'none' }}>
            <Icon name="x" size={18} stroke={2.4} />
          </Link>
        </div>
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {rules.map(([t, b], i) => (
            <li key={i} className="row rise" style={{ alignItems: 'flex-start', gap: 12, padding: '8px 4px', animationDelay: `${0.35 + i * 0.05}s` }}>
              <span style={{ flex: 'none', width: 30, height: 30, borderRadius: 10, background: tones[i % 3][0], color: tones[i % 3][1], fontFamily: 'var(--serif)', fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
              <span style={{ fontSize: 14, lineHeight: 1.45 }}>
                <b>{t}</b> <span style={{ color: 'var(--muted)' }}>{b}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="small center" style={{ margin: '4px 0 0' }}>
          Questions? Message the host.
        </p>
      </div>
    </main>
  );
}
