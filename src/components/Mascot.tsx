import type { CSSProperties } from 'react';

export type Pose = 'shades' | 'sleep' | 'magnify' | 'party';

const LABELS: Record<Pose, string> = {
  shades: 'A wrapped gift wearing sunglasses, keeping a secret',
  sleep: 'The gift mascot asleep, waiting for the draw',
  magnify: 'The gift mascot holding a magnifying glass',
  party: 'The gift mascot in a party hat, celebrating',
};

const fillBox: CSSProperties = { transformBox: 'fill-box', transformOrigin: 'center' };

function Shades() {
  return (
    <>
      <rect x="62" y="112" width="48" height="26" rx="9" fill="#141414" />
      <rect x="130" y="112" width="48" height="26" rx="9" fill="#141414" />
      <rect x="106" y="118" width="28" height="6" rx="3" fill="#141414" />
      <path d="M70 120 L 84 120" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" style={{ animation: 'blink 2.4s ease-in-out infinite' }} />
      <path d="M138 120 L 152 120" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" style={{ animation: 'blink 2.4s ease-in-out .3s infinite' }} />
    </>
  );
}

export function Mascot({ pose = 'shades', size = 220, style, id }: { pose?: Pose; size?: number; style?: CSSProperties; id?: string }) {
  return (
    <svg id={id} width={size} height={(size * 220) / 240} viewBox="0 0 240 220" role="img" aria-label={LABELS[pose]} style={style} xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="120" cy="210" rx="78" ry="7" fill="#000000" opacity="0.2" />
      <rect x="54" y="96" width="132" height="108" rx="12" fill="#D7263D" />
      <circle cx="74" cy="182" r="7" fill="#FFFFFF" opacity="0.9" />
      <circle cx="166" cy="186" r="6" fill="#FFFFFF" opacity="0.9" />
      <circle cx="82" cy="150" r="4" fill="#FFFFFF" opacity="0.9" />
      <rect x="110" y="96" width="20" height="108" fill="#1E6B47" />
      <g style={{ transformBox: 'fill-box', transformOrigin: '50% 100%', animation: 'hop 3.6s ease-in-out infinite' }}>
        <path d="M120 62 C 98 28, 62 32, 70 56 C 76 72, 104 70, 120 62 Z" fill="#2A8A5C" />
        <path d="M120 62 C 142 28, 178 32, 170 56 C 164 72, 136 70, 120 62 Z" fill="#2A8A5C" />
        <rect x="42" y="66" width="156" height="36" rx="10" fill="#EF4A5C" />
        <rect x="110" y="66" width="20" height="36" fill="#1E6B47" />
        <circle cx="120" cy="62" r="10" fill="#1E6B47" />
        {pose === 'party' && (
          <g transform="rotate(-20 84 40)">
            <path d="M66 70 L 86 8 L 106 70 Z" fill="#F4B63F" />
            <path d="M72 52 L 100 52 M78 34 L 94 34" stroke="#D7263D" strokeWidth="5" />
            <circle cx="86" cy="8" r="7" fill="#FFFFFF" />
          </g>
        )}
      </g>

      {pose === 'shades' && (
        <>
          <Shades />
          <path d="M100 162 Q 124 176 146 156" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <g transform="rotate(14 210 118)">
            <rect x="184" y="102" width="54" height="30" rx="6" fill="#FFF6E5" />
            <circle cx="193" cy="117" r="3" fill="#E8D8B8" />
            <text x="203" y="122" fontFamily="Poppins, sans-serif" fontSize="13" fontWeight="800" fill="#1B2430">
              SHH
            </text>
          </g>
        </>
      )}
      {pose === 'party' && (
        <>
          <Shades />
          <path d="M98 156 Q 122 184 146 156 Z" fill="#8E1426" />
        </>
      )}
      {pose === 'sleep' && (
        <>
          <path d="M68 124 Q 86 138 104 124" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <path d="M136 124 Q 154 138 172 124" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <ellipse cx="120" cy="164" rx="7" ry="5" fill="#8E1426" />
          <text x="186" y="74" fontFamily="Fraunces, serif" fontSize="26" fontWeight="700" fill="#F4B63F" style={{ animation: 'zz 2.6s ease-in-out infinite' }}>
            z
          </text>
          <text x="200" y="52" fontFamily="Fraunces, serif" fontSize="18" fontWeight="700" fill="#F4B63F" style={{ animation: 'zz 2.6s ease-in-out .9s infinite' }}>
            z
          </text>
        </>
      )}
      {pose === 'magnify' && (
        <>
          <circle cx="86" cy="124" r="13" fill="#FFFFFF" />
          <circle cx="154" cy="124" r="13" fill="#FFFFFF" />
          <g style={{ animation: 'look 2.4s ease-in-out infinite' }}>
            <circle cx="88" cy="126" r="6" fill="#141414" />
            <circle cx="156" cy="126" r="6" fill="#141414" />
          </g>
          <path d="M108 160 Q 122 168 136 160" fill="none" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
          <g style={{ transformBox: 'fill-box', transformOrigin: '100% 100%', animation: 'scan 3s ease-in-out infinite' }}>
            <path d="M176 150 L 152 180" stroke="#8A6A3B" strokeWidth="9" strokeLinecap="round" />
            <circle cx="194" cy="128" r="26" fill="rgba(142,197,255,0.35)" stroke="#8A6A3B" strokeWidth="7" />
          </g>
        </>
      )}
      <path d="M30 40 L33 49 L42 52 L33 55 L30 64 L27 55 L18 52 L27 49 Z" fill="#F4B63F" style={{ ...fillBox, animation: 'twinkle 2.2s ease-in-out infinite' }} />
      <path d="M212 30 L214 36 L220 38 L214 40 L212 46 L210 40 L204 38 L210 36 Z" fill="#FFFFFF" style={{ ...fillBox, animation: 'twinkle 2.8s ease-in-out .6s infinite' }} />
    </svg>
  );
}
