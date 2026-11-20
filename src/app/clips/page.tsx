import Link from 'next/link';
import { redirect } from 'next/navigation';
import { myTarget, requireParticipant } from '@/lib/participant';
import { clipDays, today } from '@/lib/event';
import { clipsFor } from '@/lib/clips';
import { shortDay } from '@/lib/time';
import { Icon, RulesButton, Snow, TabBar } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { Uploader } from './Uploader';

const PROMPTS = [
  `First reaction to your Secret Santa's codename`,
  'Brainstorm: what are you thinking?',
  'The hunt begins',
  'Shops, tabs, wrong turns',
  'Second thoughts?',
  'Found it (don’t show it)',
  'Wrapping, badly',
  'A message to your target',
];

export default async function Clips() {
  const { event, me } = await requireParticipant();
  const target = await myTarget(event.id, me.id);
  if (!target) redirect('/home');
  const days = clipDays(event);
  const t = today(event);
  const mine = new Map((await clipsFor(me.id)).map((c) => [c.day, c]));
  const prompt = (i: number) => (i === days.length - 1 ? `A message to ${target.codename}` : PROMPTS[Math.min(i, PROMPTS.length - 2)]);
  const todayIndex = days.indexOf(t);
  const open = todayIndex >= 0;
  const done = days.filter((d) => mine.has(d)).length;

  const upto = open ? (mine.has(t) ? todayIndex : todayIndex - 1) : days.length - 1;
  let streak = 0;
  for (let i = upto; i >= 0 && mine.has(days[i]); i--) streak++;

  return (
    <main className="screen">
      <div className="between">
        <Link href="/target" className="link-back">
          <Icon name="back" size={18} />
          {target.codename}
        </Link>
        <div className="row">
          <svg width="40" height="40" viewBox="0 0 64 64" role="img" aria-label={`${done} of ${days.length} clips uploaded`}>
            <circle cx="32" cy="32" r="28" fill="none" stroke="#E1EBF2" strokeWidth="7" />
            <circle cx="32" cy="32" r="28" fill="none" stroke="#1E6B47" strokeWidth="7" strokeLinecap="round" strokeDasharray="176" strokeDashoffset={176 - (176 * done) / days.length} transform="rotate(-90 32 32)" style={{ transition: 'stroke-dashoffset 1.4s var(--ease)' }} />
          </svg>
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {done} of {days.length}
          </span>
          <RulesButton from="/clips" />
        </div>
      </div>

      {open ? (
        <div className="card-pine stack rise" style={{ position: 'relative', gap: 12 }}>
          <Mascot pose="magnify" size={150} style={{ position: 'absolute', right: -18, bottom: -14 }} />
          <div className="between" style={{ position: 'relative' }}>
            <span className="pill outline-gold">
              DAY {todayIndex + 1} · {shortDay(t).toUpperCase()}
            </span>
            {!mine.has(t) && (
              <span className="row" style={{ gap: 6, fontSize: 12, fontWeight: 600, color: '#FFB3BD' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--red-bright)', animation: 'blink 1.2s ease-in-out infinite' }} />
                Due tonight
              </span>
            )}
          </div>
          <h1 className="h1" style={{ fontSize: 28, maxWidth: 230, position: 'relative' }}>
            {prompt(todayIndex)}
          </h1>
          <p className="lead" style={{ fontSize: 14, maxWidth: 220, position: 'relative' }}>
            Up to 20 seconds, facing the camera. Only the host sees it.
          </p>
          <div style={{ position: 'relative', maxWidth: 260 }}>
            <Uploader day={t} label={mine.has(t) ? 'Replace today’s video' : 'Upload today’s video'} pulse={!mine.has(t)} />
          </div>
          <span className="small" style={{ position: 'relative' }}>
            Film it with your camera app first, then pick it here.
          </span>
        </div>
      ) : (
        <div className="card-pine center rise">
          <h1 className="h1" style={{ fontSize: 28 }}>
            {t < days[0] ? 'Clips start soon' : 'That’s a wrap'}
          </h1>
          <p className="lead" style={{ marginTop: 6 }}>
            {t < days[0] ? `First clip on ${shortDay(days[0])}.` : 'Uploads are closed. See you at the party.'}
          </p>
        </div>
      )}

      <div className="card stack" style={{ padding: '14px 10px', gap: 2 }}>
        <span className="kicker" style={{ padding: '4px 10px 8px' }}>
          Your week
        </span>
        {days.map((d, i) => {
          const clip = mine.get(d);
          const state = clip ? 'done' : d === t ? 'today' : d < t ? 'missed' : 'locked';
          return (
            <div key={d} className={`day-row ${state}`} style={{ animation: `rise .6s var(--ease) ${(0.3 + i * 0.07).toFixed(2)}s both` }}>
              <span className="day-num">{clip ? <Icon name="check" size={14} stroke={3.2} /> : i + 1}</span>
              <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                <span className="small" style={{ fontSize: 12 }}>
                  {shortDay(d)}
                  {clip && clip.status !== 'ready' && (clip.status === 'failed' ? ' · processing failed, the host can retry' : ' · processing…')}
                </span>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{prompt(i)}</span>
              </span>
              {clip && open ? (
                <Uploader day={d} label="Replace" compact />
              ) : state === 'missed' && open ? (
                <Uploader day={d} label="Catch up" compact />
              ) : (
                <span style={{ fontSize: 12, fontWeight: 600, color: state === 'today' ? 'var(--red-ink)' : 'var(--green)' }}>{state === 'today' ? 'Today' : clip ? 'Sent' : ''}</span>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid2">
        <div className="row" style={{ background: '#FFF4DC', borderRadius: 22, padding: '14px 16px' }}>
          <svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true" style={{ animation: 'flicker 1.4s ease-in-out infinite', transformOrigin: '50% 100%' }}>
            <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9Z" fill="#F08A24" />
            <path d="M12 12c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1 1-2 1.5-2.5.2 1 .8 1.5 1.5 1.5 0-1.5-.5-2.5 0-4Z" fill="#F4B63F" />
          </svg>
          <span style={{ fontSize: 13, lineHeight: 1.3 }}>
            <b style={{ fontFamily: 'var(--serif)', fontSize: 22 }}>{streak}-day</b>
            <br />
            streak
          </span>
        </div>
        <div className="row" style={{ background: '#fff', borderRadius: 22, padding: '14px 16px', fontSize: 13, lineHeight: 1.3, boxShadow: 'var(--shadow)' }}>
          <span>
            <b>7pm reminder</b>
            <br />
            <span style={{ color: 'var(--muted)' }}>by email if today’s clip is missing</span>
          </span>
        </div>
      </div>
      <TabBar active="clips" />
    </main>
  );
}
