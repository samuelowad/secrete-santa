'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Renders a fixed 1280×720 scene scaled to fill the window, for screen sharing or a TV.
 * "Present" (or the F key) goes fullscreen: no browser toolbar, no host-only links,
 * and the mouse cursor hides after 2 seconds of not moving. Esc or F exits.
 */
export function Stage({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState(1);
  const [presenting, setPresenting] = useState(false);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / 1280, window.innerHeight / 720));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    const onChange = () => {
      const on = !!document.fullscreenElement;
      setPresenting(on);
      document.documentElement.toggleAttribute('data-present', on);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggle();
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
      document.documentElement.removeAttribute('data-present');
    };
  }, []);

  useEffect(() => {
    if (!presenting) {
      setIdle(false);
      return;
    }
    const wake = () => {
      setIdle(false);
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => setIdle(true), 2000);
    };
    wake();
    window.addEventListener('mousemove', wake);
    return () => {
      window.removeEventListener('mousemove', wake);
      if (idleTimer.current) clearTimeout(idleTimer.current);
    };
  }, [presenting]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0A2A1C', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', cursor: idle ? 'none' : undefined }}>
      <div style={{ width: 1280, height: 720, flex: 'none', transform: `scale(${scale})`, transformOrigin: 'center', position: 'relative', overflow: 'hidden', background: 'var(--pine-deep)', color: '#fff' }}>{children}</div>
      {!presenting && (
        <button
          type="button"
          onClick={toggle}
          className="btn gold small"
          style={{ position: 'fixed', right: 16, top: 16, zIndex: 10, boxShadow: '0 8px 20px rgba(0,0,0,0.35)' }}
          title="Fullscreen with no browser toolbar (F). Esc to exit."
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
          Present
        </button>
      )}
    </div>
  );
}

function toggle() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
