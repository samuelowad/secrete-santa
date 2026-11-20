'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui';

const W = 1080;
const H = 1920;

/**
 * Draws the 1080×1920 story image in the browser (no server fonts needed), then hands it to the
 * phone's share sheet. Codename only: no hints, no names, so the target can't spot themselves.
 */
export function StoryMaker({ codename, partyLabel, handle }: { codename: string; partyLabel: string; handle: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await Promise.all([
        document.fonts.load('700 120px Fraunces'),
        document.fonts.load('italic 600 120px Fraunces'),
        document.fonts.load('400 80px Pacifico'),
        document.fonts.load('600 40px Poppins'),
        document.fonts.load('800 40px Poppins'),
      ]).catch(() => {});
      const c = canvas.current;
      if (!c || cancelled) return;
      await draw(c, codename, partyLabel, handle);
      c.toBlob((b) => !cancelled && setBlob(b), 'image/png');
    })();
    return () => {
      cancelled = true;
    };
  }, [codename, partyLabel, handle]);

  const file = () => new File([blob!], 'secret-santa-story.png', { type: 'image/png' });

  async function share() {
    if (!blob) return;
    const f = file();
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f] });
        setStatus('');
      } catch {
        /* user closed the sheet */
      }
    } else {
      save();
      setStatus('Saved. Open Instagram, add a story, and pick this image.');
    }
  }

  function save() {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'secret-santa-story.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  return (
    <>
      <div className="float" style={{ alignSelf: 'center' }}>
        <canvas
          ref={canvas}
          width={W}
          height={H}
          role="img"
          aria-label={`Story image: I'm shopping for ${codename}. Revealed ${partyLabel}. Powered by Petezy.`}
          style={{ width: 280, height: 498, borderRadius: 26, boxShadow: '0 30px 60px rgba(0,0,0,0.45), 0 0 0 1px rgba(255,255,255,0.12)', background: '#123F2C' }}
        />
      </div>
      <p className="small center" style={{ margin: 0 }}>
        Codename only. No hints, no names, so your target can’t spot themselves.
      </p>
      <div className="stack grow">
        <button type="button" className="btn block" onClick={share} disabled={!blob}>
          <Icon name="instagram" />
          Share to Instagram story
        </button>
        <button type="button" className="btn ghost block" onClick={save} disabled={!blob}>
          Save image
        </button>
        <p className="small center" role="status" style={{ margin: 0 }}>
          {status || 'Opens your phone’s share sheet. Pick Instagram, then Story.'}
        </p>
      </div>
    </>
  );
}

async function draw(c: HTMLCanvasElement, codename: string, partyLabel: string, handle: string) {
  const g = c.getContext('2d')!;
  g.fillStyle = '#123F2C';
  g.fillRect(0, 0, W, H);

  // glow
  const grad = g.createRadialGradient(W / 2, 1150, 0, W / 2, 1150, 700);
  grad.addColorStop(0, 'rgba(244,182,63,0.32)');
  grad.addColorStop(1, 'rgba(244,182,63,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);

  // snow
  let seed = 1234567;
  const rand = () => {
    // mulberry32: tiny seeded PRNG so the snow looks the same every time
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 90; i++) {
    g.globalAlpha = 0.25 + rand() * 0.6;
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(rand() * W, rand() * H, 3 + rand() * 9, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // string lights
  g.strokeStyle = '#0A2A1C';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-20, 20);
  g.quadraticCurveTo(180, 120, 360, 40);
  g.quadraticCurveTo(540, -20, 720, 60);
  g.quadraticCurveTo(900, 130, 1100, 30);
  g.stroke();
  const bulbs = ['#F4B63F', '#EF4A5C', '#7BD3A8', '#8EC5FF'];
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 120;
    const y = 60 + Math.sin((x / W) * Math.PI * 3) * 30;
    g.fillStyle = bulbs[i % 4];
    g.beginPath();
    g.arc(x, y, 16, 0, Math.PI * 2);
    g.fill();
  }

  g.textAlign = 'center';
  g.fillStyle = '#fff';
  g.font = '400 84px Pacifico';
  g.fillText('Secret Santa', W / 2, 300);

  g.fillStyle = '#F4B63F';
  g.font = '600 40px Poppins';
  (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '8px';
  g.fillText('I’M SHOPPING FOR', W / 2, 420);
  (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px';

  // codename tag
  const [first, ...rest] = codename.split(' ');
  g.save();
  g.translate(W / 2, 620);
  g.rotate((-3 * Math.PI) / 180);
  roundRect(g, -400, -170, 800, 340, 60);
  g.fillStyle = '#FFFDF8';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = '#F4B63F';
  g.stroke();
  g.fillStyle = '#123F2C';
  g.font = '700 128px Fraunces';
  g.fillText(first, 0, -10);
  g.fillStyle = '#D7263D';
  g.font = 'italic 600 128px Fraunces';
  g.fillText(rest.join(' '), 0, 120);
  g.restore();

  // mascot
  const svg = document.getElementById('story-mascot');
  if (svg) {
    const data = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data);
    await img.decode().catch(() => {});
    g.drawImage(img, W / 2 - 230, 820, 460, 422);
  }

  g.fillStyle = '#CFE5D8';
  g.font = '500 44px Poppins';
  g.fillText('They have no idea. Revealed', W / 2, 1320);
  g.fillStyle = '#fff';
  g.font = '700 96px Fraunces';
  g.fillText(partyLabel, W / 2, 1420);

  if (handle) {
    g.font = '800 38px Poppins';
    const w = g.measureText(handle).width + 70;
    roundRect(g, W / 2 - w / 2, 1460, w, 72, 36);
    g.fillStyle = '#F4B63F';
    g.fill();
    g.fillStyle = '#1B2430';
    g.fillText(handle, W / 2, 1509);
  }

  // Powered by Petezy. Everything sits inside Instagram's safe area (clear of the top bar and reply box).
  const logo = new Image();
  logo.src = '/petezy-lockup.png';
  await logo.decode().catch(() => {});
  const lh = 64;
  const lw = logo.naturalWidth ? (logo.naturalWidth * lh) / logo.naturalHeight : 243;
  g.font = '500 30px Poppins';
  const label = 'Powered by';
  const tw = g.measureText(label).width;
  const bw = tw + 24 + lw + 72;
  const bx = W / 2 - bw / 2;
  roundRect(g, bx, 1572, bw, 104, 52);
  g.fillStyle = '#FFFFFF';
  g.fill();
  g.textAlign = 'left';
  g.fillStyle = '#4E5D6C';
  g.fillText(label, bx + 36, 1634);
  if (logo.naturalWidth) g.drawImage(logo, bx + 36 + tw + 24, 1592, lw, lh);
  g.textAlign = 'center';
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
