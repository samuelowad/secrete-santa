'use client';

import { useEffect, useState } from 'react';

const RELOAD_KEY = 'ss-reloaded-for-update';

function isStaleActionError(e: unknown) {
  const err = e as { name?: string; message?: string } | null;
  return !!err && (err.name === 'UnrecognizedActionError' || /Server Action .* was not found on the server/i.test(err.message ?? ''));
}

/**
 * Keeps open tabs in step with new deployments, so guests never see a broken button:
 *  - when the tab comes back into view and a newer version is live, a small banner offers a refresh
 *    (it never reloads on its own while someone might be typing);
 *  - if a button press fails because the page is from an older version, it explains and reloads once.
 */
export function UpdateGuard({ version }: { version: string }) {
  const [state, setState] = useState<'ok' | 'available' | 'reloading'>('ok');

  useEffect(() => {
    const reloadOnce = () => {
      if (sessionStorage.getItem(RELOAD_KEY)) return; // never loop
      sessionStorage.setItem(RELOAD_KEY, '1');
      setState('reloading');
      setTimeout(() => window.location.reload(), 900);
    };
    const onError = (ev: ErrorEvent) => isStaleActionError(ev.error) && (ev.preventDefault(), reloadOnce());
    const onRejection = (ev: PromiseRejectionEvent) => isStaleActionError(ev.reason) && (ev.preventDefault(), reloadOnce());

    const check = async () => {
      if (document.visibilityState !== 'visible' || version === 'dev') return;
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        const { version: live } = await res.json();
        if (live && live !== version) setState((s) => (s === 'ok' ? 'available' : s));
      } catch {
        /* offline: try again next time */
      }
    };

    // A fresh page load means we're current: allow a future one-time reload again.
    const t = setTimeout(() => sessionStorage.removeItem(RELOAD_KEY), 10000);
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    const poll = setInterval(check, 5 * 60 * 1000);
    return () => {
      clearTimeout(t);
      clearInterval(poll);
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [version]);

  if (state === 'ok') return null;
  return (
    // Outer layer centres; the inner pill animates (an animated transform would undo translateX centring).
    <div style={{ position: 'fixed', left: 0, right: 0, bottom: 'max(16px, env(safe-area-inset-bottom))', zIndex: 50, display: 'flex', justifyContent: 'center', padding: '0 12px', pointerEvents: 'none' }}>
      <div
        role="status"
        style={{
          pointerEvents: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: '#123F2C',
          color: '#fff',
          borderRadius: 999,
          padding: '8px 8px 8px 18px',
          boxShadow: '0 14px 30px rgba(0,0,0,0.3)',
          fontSize: 14,
          whiteSpace: 'nowrap',
          animation: 'rise .4s cubic-bezier(.2,.8,.2,1) both',
        }}
      >
        {state === 'reloading' ? (
          <>
            <span className="spinner" aria-hidden="true" />
            <span style={{ paddingRight: 10 }}>Site updated. Refreshing…</span>
          </>
        ) : (
          <>
            <span>A new version is ready.</span>
            <button type="button" onClick={() => window.location.reload()} className="btn gold small" style={{ minHeight: 40 }}>
              Refresh
            </button>
          </>
        )}
      </div>
    </div>
  );
}
