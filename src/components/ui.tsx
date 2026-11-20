import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

/** Deterministic falling snow (same on server and client, so no hydration mismatch). */
export function Snow({ count = 20, color = '#FFFFFF', seed = 57.3 }: { count?: number; color?: string; seed?: number }) {
  const flakes = Array.from({ length: count }, (_, i) => {
    const r = (k: number) => (Math.sin(i * seed + k * 17.1) + 1) / 2;
    const size = 2 + r(1) * 5;
    const dur = 10 + r(2) * 10;
    return {
      left: `${(r(3) * 100).toFixed(1)}%`,
      width: size,
      height: size,
      background: color,
      opacity: 0.3 + r(4) * 0.6,
      animationDuration: `${dur.toFixed(1)}s`,
      animationDelay: `-${(r(5) * dur).toFixed(1)}s`,
    } satisfies CSSProperties;
  });
  return (
    <div className="snow" aria-hidden="true">
      {flakes.map((s, i) => (
        <span key={i} style={s} />
      ))}
    </div>
  );
}

export function Header({ right, href = '/home' }: { right?: ReactNode; href?: string }) {
  return (
    <div className="between">
      <Link href={href} className="logo">
        Secret Santa
      </Link>
      <div className="row">{right}</div>
    </div>
  );
}

export function RulesButton({ from }: { from: string }) {
  return (
    <Link href={`/rules?from=${encodeURIComponent(from)}`} className="icon-btn" aria-label="Rules">
      ?
    </Link>
  );
}

export function BackLink({ href, label = 'Back' }: { href: string; label?: string }) {
  return (
    <Link href={href} className="link-back">
      <Icon name="back" size={18} />
      {label}
    </Link>
  );
}

const ICONS: Record<string, ReactNode> = {
  back: <path d="M15 18l-6-6 6-6" />,
  gift: (
    <>
      <rect x="3" y="8" width="18" height="13" rx="2" />
      <path d="M12 8v13M3 12h18" />
      <path d="M12 8c-2-4-6-4-6-1s6 1 6 1Zm0 0c2-4 6-4 6-1s-6 1-6 1Z" />
    </>
  ),
  video: (
    <>
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="M16 10l6-3v10l-6-3z" />
    </>
  ),
  star: <path d="M12 2l2.9 6.3 6.9.7-5.2 4.6 1.5 6.8L12 17l-6.1 3.4 1.5-6.8L2.2 9l6.9-.7z" />,
  upload: (
    <>
      <path d="M12 15V3" />
      <path d="M7 8l5-5 5 5" />
      <rect x="3" y="15" width="18" height="6" rx="2" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12M7 10l5 5 5-5" />
      <path d="M4 19h16" />
    </>
  ),
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </>
  ),
  replace: (
    <>
      <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
      <path d="M3 21v-5h5" />
    </>
  ),
  pin: (
    <>
      <path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  shirt: <path d="M8 3l4 3 4-3 5 4-3 4v10H6V11L3 7z" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  link: (
    <>
      <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
    </>
  ),
  phone: (
    <>
      <rect x="6" y="2" width="12" height="20" rx="3" />
      <path d="M12 7v7M9 11l3 3 3-3" />
    </>
  ),
  no: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M5.6 5.6l12.8 12.8" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12l5 5 9-10" />,
};

export function Icon({ name, size = 20, stroke = 2.2 }: { name: keyof typeof ICONS | string; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

export function TabBar({ active }: { active: 'target' | 'clips' | 'party' }) {
  const tabs = [
    { key: 'target', href: '/target', label: 'Target', icon: 'gift' },
    { key: 'clips', href: '/clips', label: 'Clips', icon: 'video' },
    { key: 'party', href: '/party', label: 'Party', icon: 'star' },
  ] as const;
  return (
    <nav className="tabbar" aria-label="Main">
      {tabs.map((t) => (
        <Link key={t.key} href={t.href} className="tab" aria-current={t.key === active ? 'page' : undefined}>
          <Icon name={t.icon} size={22} stroke={2} />
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Lights({ width = 390, count = 10 }: { width?: number; count?: number }) {
  const colors = ['#F4B63F', '#EF4A5C', '#7BD3A8', '#8EC5FF'];
  const bulbs = Array.from({ length: count }, (_, i) => {
    const x = Math.round(18 + (i * (width - 36)) / (count - 1));
    const y = Math.round(22 + Math.sin((x / width) * Math.PI * 3) * 12);
    return { x, y, c: colors[i % 4], d: `${1.2 + (i % 3) * 0.4}s`, delay: `${(i * 0.17).toFixed(2)}s` };
  });
  return (
    <svg width="100%" height="50" viewBox={`0 0 ${width} 50`} preserveAspectRatio="none" aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0 }}>
      <path d={`M-10 10 Q ${width / 6} 44 ${width / 3} 16 Q ${width / 2} -6 ${(2 * width) / 3} 26 Q ${(5 * width) / 6} 44 ${width + 10} 14`} fill="none" stroke="#0A2A1C" strokeWidth="2" />
      {bulbs.map((b, i) => (
        <circle key={i} cx={b.x} cy={b.y} r="5.5" fill={b.c} style={{ animation: `blink ${b.d} ease-in-out ${b.delay} infinite` }} />
      ))}
    </svg>
  );
}

export const GENDER_LABEL = { male: 'Male', female: 'Female', unspecified: 'Rather not say' } as const;
export const TASTE_LABEL = { sweet: 'Sweet tooth', savoury: 'Savoury', both: 'Sweet & savoury' } as const;
export const VIBE_LABEL = { cosy: 'Cosy', practical: 'Practical', surprise: 'Surprise me' } as const;
export const DRINK_LABEL = { coffee: 'Coffee', tea: 'Tea', neither: 'No coffee or tea' } as const;
export const ALCOHOL_LABEL = { yes: 'Alcohol OK', no: 'No alcohol' } as const;

export function huf(n: number) {
  return new Intl.NumberFormat('en-GB').format(n) + ' Ft';
}
