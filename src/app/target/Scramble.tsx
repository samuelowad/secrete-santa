'use client';

import { useEffect, useState } from 'react';

const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZ#*?';

/** Decodes the codename letter by letter on first view. Screen readers get the real text via aria-label on the heading. */
export function Scramble({ text, delay = 0 }: { text: string; delay?: number }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start = Date.now() + 700 + delay;
    const tick = setInterval(() => {
      const t = Math.min(1, Math.max(0, (Date.now() - start) / 1300));
      const done = Math.floor(t * text.length);
      setShown(
        text
          .split('')
          .map((c, i) => (i < done || c === ' ' ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join(''),
      );
      if (t >= 1) clearInterval(tick);
    }, 45);
    return () => clearInterval(tick);
  }, [text, delay]);
  return <span aria-hidden="true">{shown}</span>;
}
