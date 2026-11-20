'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Icon, Lights, Snow } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { Stage } from '../Stage';

type Step = { position: number; santa: string; codename: string; receiver: string };

/**
 * Host-only reveal. Santa's real name -> the codename they bought for -> click the gift -> the codename's real name.
 * Keys: Space/Enter unwraps, → goes to the next Santa. Progress survives a refresh.
 */
export function Unwrap({ script, eventId, title, handle }: { script: Step[]; eventId: string; title: string; handle: string }) {
  const storeKey = `unwrap:${eventId}`;
  const [idx, setIdx] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? 'null');
      if (saved && typeof saved.idx === 'number') {
        setIdx(saved.idx);
        setOpen(!!saved.open);
      }
    } catch {}
  }, [storeKey]);
  useEffect(() => {
    try {
      localStorage.setItem(storeKey, JSON.stringify({ idx, open }));
    } catch {}
  }, [storeKey, idx, open]);

  const total = script.length;
  const finished = idx >= total;
  const cur = script[Math.min(idx, total - 1)];
  const nextStep = script[idx + 1];

  const unwrap = useCallback(() => setOpen(true), []);
  const next = useCallback(() => {
    if (!open) return;
    setIdx((i) => i + 1);
    setOpen(false);
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'BUTTON') return; // let buttons handle their own keys
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        unwrap();
      } else if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [unwrap, next]);

  return (
    <Stage>
      <div aria-hidden="true" style={{ position: 'absolute', left: 640, top: 90, width: 560, height: 560, borderRadius: '50%', background: 'radial-gradient(circle, rgba(244,182,63,0.30) 0%, rgba(244,182,63,0.05) 45%, rgba(15,52,36,0) 70%)', animation: 'glow 5s ease-in-out infinite' }} />
      <Snow count={40} seed={13.7} />
      <Lights width={1280} count={20} />
      <div style={{ position: 'relative', height: '100%', padding: '60px 64px 40px', display: 'flex', flexDirection: 'column' }}>
        <div className="between">
          <span className="logo" style={{ color: '#fff', fontSize: 28 }}>{title}</span>
          <span className="pill gold" style={{ fontSize: 18, padding: '10px 20px' }}>
            {total === 0 ? 'No draw yet' : finished ? `All ${total} unwrapped` : `${idx + 1} of ${total}`}
          </span>
        </div>

        {total === 0 ? (
          <p className="lead" style={{ fontSize: 22, marginTop: 60 }}>
            Run the draw first. <Link href="/admin">Back to the console</Link>
          </p>
        ) : finished ? (
          <div className="stack center" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            <Mascot pose="party" size={260} style={{ animation: 'bob 3.6s ease-in-out infinite' }} />
            <h1 className="h1" style={{ fontSize: 80, animation: 'namein .8s var(--spring) both' }}>
              That’s <i style={{ color: 'var(--gold)' }}>everyone.</i>
            </h1>
            <p className="lead" style={{ fontSize: 22 }}>Merry Christmas.{handle ? ` Tag ${handle}.` : ''}</p>
            <button type="button" className="btn ghost present-hide" onClick={() => { setIdx(0); setOpen(false); }}>
              Back to the start
            </button>
          </div>
        ) : (
          <>
            <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 520px', gap: 40, alignItems: 'center' }}>
              <div className="stack" style={{ gap: 10 }} key={`s-${idx}`}>
                <span style={{ fontSize: 18, fontWeight: 600, letterSpacing: '0.2em', color: 'var(--gold)' }}>SANTA #{cur.position}</span>
                <h1 style={{ margin: 0, fontFamily: 'var(--serif)', fontWeight: 700, fontSize: 84, lineHeight: 1, animation: 'namein .9s var(--spring) both' }}>{cur.santa}</h1>
                <div className="stack rise d4" style={{ marginTop: 14, gap: 6 }}>
                  <span style={{ fontSize: 20, color: 'var(--mint)' }}>was Secret Santa for</span>
                  <span style={{ alignSelf: 'flex-start', background: 'var(--paper)', color: 'var(--pine)', border: '2px solid var(--gold)', borderRadius: 18, padding: '10px 20px', fontFamily: 'var(--serif)', fontSize: 40, fontWeight: 700, lineHeight: 1.1, transform: 'rotate(-2deg)' }}>
                    {cur.codename}
                  </span>
                </div>
                <p style={{ margin: '14px 0 0', fontSize: 19, lineHeight: 1.4, color: 'var(--mint)', maxWidth: 480 }}>
                  {open ? 'Hand it over. Phones up for the reaction.' : `Bring the gift up. Who is ${cur.codename}?`}
                </p>
              </div>

              <button
                type="button"
                key={`g-${idx}`}
                onClick={unwrap}
                aria-label={open ? `${cur.codename} is ${cur.receiver}` : `Unwrap to see who ${cur.codename} is`}
                style={{
                  position: 'relative',
                  height: 430,
                  border: 'none',
                  borderRadius: 40,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  boxShadow: '0 30px 60px rgba(0,0,0,0.45)',
                  fontFamily: 'inherit',
                  ...(open ? { background: 'var(--paper)', overflow: 'hidden' } : { background: 'var(--red)', animation: 'rise .8s var(--ease) .2s both, wiggle 3s ease-in-out 1.2s infinite' }),
                }}
              >
                {!open ? (
                  <>
                    <span aria-hidden="true" style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 44, marginLeft: -22, background: 'var(--green)' }} />
                    <span aria-hidden="true" style={{ position: 'absolute', top: '46%', left: 0, right: 0, height: 44, marginTop: -22, background: 'var(--green)' }} />
                    <svg width="200" height="110" viewBox="0 0 200 110" aria-hidden="true" style={{ position: 'absolute', top: -78, left: '50%', marginLeft: -100 }}>
                      <path d="M100 100 C 70 40, 10 30, 24 74 C 34 104, 80 104, 100 100 Z" fill="#2A8A5C" />
                      <path d="M100 100 C 130 40, 190 30, 176 74 C 166 104, 120 104, 100 100 Z" fill="#2A8A5C" />
                      <circle cx="100" cy="98" r="14" fill="#1E6B47" />
                    </svg>
                    <span style={{ position: 'relative', marginTop: 70, background: 'var(--paper)', color: 'var(--pine)', borderRadius: 16, padding: '12px 22px', fontFamily: 'var(--serif)', fontSize: 30, fontWeight: 700, boxShadow: '0 8px 20px rgba(0,0,0,0.2)', transform: 'rotate(3deg)' }}>
                      For: {cur.codename}
                    </span>
                    <span style={{ position: 'relative', background: '#fff', color: 'var(--ink)', borderRadius: 999, padding: '12px 24px', fontSize: 18, fontWeight: 700, boxShadow: '0 8px 20px rgba(0,0,0,0.2)' }}>Click to unwrap</span>
                  </>
                ) : (
                  <>
                    <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 110, background: 'var(--red-bright)', animation: 'lid .8s cubic-bezier(.3,.6,.4,1) both' }} />
                    {Array.from({ length: 36 }, (_, i) => {
                      const a = (i / 36) * Math.PI * 2;
                      const dist = 200 + ((i * 53) % 120);
                      const colors = ['#D7263D', '#F4B63F', '#1E6B47', '#8EC5FF', '#EF4A5C'];
                      return (
                        <span
                          key={i}
                          aria-hidden="true"
                          style={{
                            position: 'absolute', left: '50%', top: '50%', width: i % 3 === 0 ? 8 : 12, height: i % 2 ? 20 : 12, borderRadius: 3, background: colors[i % 5],
                            ['--dx' as string]: `${Math.round(Math.cos(a) * dist)}px`,
                            ['--dy' as string]: `${Math.round(Math.sin(a) * dist * 0.75 - 40)}px`,
                            animation: `burst 1.3s cubic-bezier(.2,.7,.3,1) ${((i % 5) * 0.03).toFixed(2)}s both`,
                          }}
                        />
                      );
                    })}
                    <span style={{ position: 'relative', fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 28, fontWeight: 600, color: 'var(--tan)', animation: 'rise .5s ease-out .25s both' }}>{cur.codename} is…</span>
                    <span style={{ position: 'relative', fontFamily: 'var(--serif)', fontSize: 72, fontWeight: 700, lineHeight: 1.05, textAlign: 'center', padding: '0 24px', color: 'var(--red)', animation: 'namein .8s var(--spring) .3s both' }}>{cur.receiver}</span>
                  </>
                )}
              </button>
            </div>

            <div className="between" style={{ gap: 24 }}>
              <div className="row" style={{ gap: 14, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 999, padding: '10px 24px 10px 12px' }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--gold)', color: 'var(--ink)', fontFamily: 'var(--serif)', fontWeight: 700, fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{nextStep ? nextStep.position : '–'}</span>
                <span style={{ fontSize: 18 }}>
                  <span style={{ color: 'var(--mint)' }}>Up next:</span> <b>{nextStep ? nextStep.santa : 'nobody, this is the last one'}</b> {nextStep && <span style={{ color: 'var(--mint)' }}>· get ready</span>}
                </span>
              </div>
              <button
                type="button"
                onClick={next}
                disabled={!open}
                className="btn white"
                style={{ minHeight: 60, padding: '0 30px', fontSize: 20, opacity: open ? 1 : 0.5 }}
              >
                {nextStep ? 'Next Santa' : 'Finish'} <Icon name="arrow" size={22} stroke={2.4} />
              </button>
            </div>
          </>
        )}
      </div>
    </Stage>
  );
}
