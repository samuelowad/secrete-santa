'use client';

import { useEffect, useState } from 'react';

/** Live countdown. `serverNow` keeps it correct when DEV_NOW time travel is on. */
export function Countdown({ to, serverNow, glass = false }: { to: string; serverNow: string; glass?: boolean }) {
  const [offset] = useState(() => new Date(serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => new Date(serverNow).getTime());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset), 1000);
    return () => clearInterval(t);
  }, [offset]);

  let left = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const d = Math.floor(left / 86400);
  left -= d * 86400;
  const h = Math.floor(left / 3600);
  left -= h * 3600;
  const m = Math.floor(left / 60);
  const s = left - m * 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const units = [
    [String(d), 'days'],
    [pad(h), 'hours'],
    [pad(m), 'mins'],
    [pad(s), 'secs'],
  ];
  return (
    <div className={`count${glass ? ' glass' : ''}`} role="timer" aria-label={`${d} days ${h} hours ${m} minutes left`}>
      {units.map(([v, l], i) => (
        <div key={l}>
          <b className={i === 3 && !glass ? 'hot' : undefined} suppressHydrationWarning>
            {v}
          </b>
          <span>{l}</span>
        </div>
      ))}
    </div>
  );
}
