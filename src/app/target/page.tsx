import Link from 'next/link';
import { redirect } from 'next/navigation';
import { myTarget, requireParticipant } from '@/lib/participant';
import { shortDay } from '@/lib/time';
import { ALCOHOL_LABEL, DRINK_LABEL, GENDER_LABEL, Header, Icon, RulesButton, Snow, TASTE_LABEL, TabBar, VIBE_LABEL, huf } from '@/components/ui';
import { Scramble } from './Scramble';

export default async function Target() {
  const { event, me } = await requireParticipant();
  const t = await myTarget(event.id, me.id);
  if (!t?.codename) redirect('/home');
  const [first, ...rest] = t.codename.split(' ');
  const chips = [
    [GENDER_LABEL[t.gender], '#E2F2E8', '#14532F'],
    [TASTE_LABEL[t.taste], '#FDE7EA', '#9E1B2C'],
    [VIBE_LABEL[t.vibe], '#FDF1D8', '#7A5200'],
    [DRINK_LABEL[t.drink], '#E4EEF8', '#1F4E7A'],
    [ALCOHOL_LABEL[t.alcohol], '#EEEAF6', '#4B3A7A'],
  ];

  return (
    <main className="screen">
      <Snow count={18} color="#C9DDED" seed={51.3} />
      <Header right={<RulesButton from="/target" />} />
      <p className="center rise" style={{ margin: '6px 0 0', fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 20, fontWeight: 600, color: 'var(--muted)' }}>
        You’re buying for…
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', animation: 'drop 1.1s cubic-bezier(.2,.9,.3,1) .2s both' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', transformOrigin: '50% 0', animation: 'swing 4s ease-in-out 1.3s infinite', width: '100%' }}>
          <svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true">
            <path d="M15 40 C 13 24, 5 14, 4 0" fill="none" stroke="#B08A55" strokeWidth="2" />
          </svg>
          <div className="tag-card">
            <span className="tag-hole" aria-hidden="true" />
            <span className="kicker" style={{ letterSpacing: '0.18em' }}>Codename</span>
            <h1 className="codename" aria-label={t.codename} style={{ marginTop: -8, minHeight: 88 }}>
              <Scramble text={first} />
              <i>
                <Scramble text={rest.join(' ')} delay={150} />
              </i>
            </h1>
            <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
              {chips.map(([label, bg, fg], i) => (
                <span key={label} className="tag-chip" style={{ background: bg, color: fg, animation: `pop .5s var(--spring) ${(1.9 + i * 0.08).toFixed(2)}s both` }}>
                  {label}
                </span>
              ))}
            </div>
            {t.hardNo && (
              <div className="alert red row" style={{ width: '100%', animation: 'rise .6s var(--ease) 2.1s both' }}>
                <Icon name="no" />
                <span>
                  <b>Hard no:</b> {t.hardNo}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid2" style={{ animation: 'rise .8s var(--ease) 2.2s both' }}>
        <div className="tile green" style={{ background: 'var(--pine)' }}>
          <span className="k">Max spend</span>
          <span className="v">{huf(event.budgetHuf)}</span>
        </div>
        <div className="tile white">
          <span className="k" style={{ color: 'var(--muted)' }}>
            Gift ready by
          </span>
          <span className="v">{shortDay(event.giftDeadline)}</span>
        </div>
      </div>
      <p className="small center" style={{ margin: 0 }}>
        Label the gift <b style={{ color: 'var(--ink)' }}>{t.codename}</b>. No real names.
      </p>

      <Link href="/share" className="btn block" style={{ animation: 'shimmer 3.5s linear infinite, rise .8s var(--ease) 2.35s both' }}>
        <Icon name="instagram" />
        Share to story
      </Link>
      <TabBar active="target" />
    </main>
  );
}
