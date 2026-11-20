'use client';

import { useState } from 'react';
import { SubmitButton } from '@/components/SubmitButton';

type Card = { glyph: string; ink: string; bg: string; kicker: string; title: string; body: string };

export function Carousel({ cards, done }: { cards: Card[]; done: () => Promise<void> }) {
  const [step, setStep] = useState(0);
  const last = step === cards.length - 1;
  return (
    <>
      <div className="between">
        <span className="logo">Secret Santa</span>
        <span className="small" aria-live="polite">
          {step + 1} of {cards.length}
        </span>
      </div>

      <div style={{ flex: 1, overflow: 'hidden', borderRadius: 32, minHeight: 460 }}>
        <div style={{ display: 'flex', height: '100%', transition: 'transform .55s cubic-bezier(.2,.8,.2,1)', transform: `translateX(${-step * 100}%)` }}>
          {cards.map((c, i) => (
            <section key={i} aria-hidden={i !== step} style={{ flex: '0 0 100%', padding: 4, display: 'flex' }}>
              <div className="on-paper" style={{ flex: 1, background: 'var(--paper)', color: 'var(--ink)', borderRadius: 30, padding: '28px 24px', display: 'flex', flexDirection: 'column', gap: 14, boxShadow: '0 24px 48px rgba(0,0,0,0.28)' }}>
                <div style={{ height: 200, borderRadius: 24, background: c.bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <span className="float" style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontWeight: 600, fontSize: 96, lineHeight: 1, color: c.ink }}>
                    {c.glyph}
                  </span>
                </div>
                <span className="kicker">{c.kicker}</span>
                <h1 className="h1" style={{ fontSize: 30 }}>{c.title}</h1>
                <p className="lead">{c.body}</p>
              </div>
            </section>
          ))}
        </div>
      </div>

      <div className="row" style={{ justifyContent: 'center', gap: 8 }} aria-hidden="true">
        {cards.map((_, i) => (
          <span key={i} style={{ height: 8, borderRadius: 999, transition: 'width .35s, background-color .35s', width: i === step ? 28 : 8, background: i === step ? 'var(--gold)' : 'rgba(255,255,255,0.35)' }} />
        ))}
      </div>

      <div className="row">
        <button type="button" className="btn ghost" style={{ flex: 'none', width: 96, opacity: step === 0 ? 0.35 : 1 }} disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
          Back
        </button>
        {last ? (
          <form action={done} style={{ flex: 1 }}>
            <SubmitButton className="btn block pop" pending="Locking it in…">I’m in. I’ll keep the secret.</SubmitButton>
          </form>
        ) : (
          <button type="button" className="btn gold" style={{ flex: 1 }} onClick={() => setStep((s) => s + 1)}>
            Next
          </button>
        )}
      </div>
    </>
  );
}
