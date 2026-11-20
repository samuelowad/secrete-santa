import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { getEvent } from '@/lib/event';
import { revealScript } from '@/lib/draw';
import { Icon, Lights, Snow } from '@/components/ui';
import { Stage } from '../Stage';

export const dynamic = 'force-dynamic';

export default async function Queue() {
  await requireAdmin();
  const ev = await getEvent();
  const script = await revealScript(ev.id);
  const tones = ['#F4B63F', '#EF4A5C', '#7BD3A8'];
  const cols = script.length > 15 ? 6 : 5;

  return (
    <Stage>
      <Snow count={40} seed={13.7} />
      <Lights width={1280} count={20} />
      <div style={{ position: 'relative', height: '100%', padding: '60px 64px 44px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div className="between" style={{ alignItems: 'flex-end', gap: 24 }}>
          <div className="stack rise" style={{ gap: 6 }}>
            <span className="logo" style={{ color: '#fff', fontSize: 28 }}>{ev.name}</span>
            <h1 className="h1" style={{ fontSize: 60, lineHeight: 1 }}>
              Tonight’s <i style={{ color: 'var(--gold)' }}>running order</i>
            </h1>
          </div>
          <p className="rise d2" style={{ margin: '0 0 8px', maxWidth: 320, fontSize: 18, lineHeight: 1.45, color: 'var(--mint)', textAlign: 'right' }}>
            Find your name. <b style={{ color: '#fff' }}>Remember your number.</b> When it’s called, you’re the Santa.
          </p>
        </div>

        {script.length === 0 ? (
          <p className="lead" style={{ fontSize: 22, flex: 1 }}>
            No draw yet. Run the draw from the host console first.
          </p>
        ) : (
          <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)', gap: 12 }}>
            {script.map((s, i) => (
              <div key={s.position} className="row" style={{ gap: 12, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 20, padding: '10px 18px', animation: `pop .5s var(--spring) ${(0.3 + i * 0.05).toFixed(2)}s both` }}>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 38, fontWeight: 700, lineHeight: 1, color: tones[i % 3], flex: 'none', width: 54 }}>{s.position}</span>
                <span style={{ fontSize: 19, fontWeight: 600, lineHeight: 1.2 }}>{s.santa}</span>
              </div>
            ))}
          </div>
        )}

        <div className="between">
          <Link href="/admin" className="present-hide" style={{ color: 'var(--mint)', fontSize: 15 }}>
            ← Host console
          </Link>
          <Link href="/admin/unwrap" className="btn" style={{ minHeight: 60, padding: '0 34px', fontSize: 20 }}>
            Start the unwrapping <Icon name="arrow" size={22} stroke={2.4} />
          </Link>
        </div>
      </div>
    </Stage>
  );
}
