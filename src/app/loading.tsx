import { Mascot } from '@/components/Mascot';

/** Shown instantly while the next screen loads, so a tap never feels like nothing happened. */
export default function Loading() {
  return (
    <main className="screen dark" aria-busy="true" style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div className="stack center" style={{ alignItems: 'center', gap: 14, animation: 'fade .25s ease-out both' }}>
        <Mascot pose="shades" size={150} style={{ animation: 'bob 1.6s ease-in-out infinite' }} />
        <div className="row" style={{ gap: 6 }} aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--gold)', animation: `blink 1s ease-in-out ${i * 0.18}s infinite` }} />
          ))}
        </div>
        <span className="sr-only" role="status">Loading</span>
      </div>
    </main>
  );
}
