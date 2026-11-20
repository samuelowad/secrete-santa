'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui';

type InstallEvent = Event & { prompt: () => Promise<void> };

/** "Add to home screen": real prompt on Android/Chrome, instructions on iPhone, hidden once installed. */
export function InstallBanner() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone;
    setInstalled(!!standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (installed || (!evt && !ios)) return null;
  return (
    <div className="card row grow rise d4" style={{ color: 'var(--ink)', padding: '14px 14px 14px 16px', gap: 12, borderRadius: 24 }}>
      <span style={{ flex: 'none', width: 44, height: 44, borderRadius: 14, background: 'var(--pine)', color: 'var(--gold)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="phone" size={22} />
      </span>
      <span style={{ flex: 1, fontSize: 13, lineHeight: 1.4 }}>
        <b>Add to home screen</b>
        <br />
        <span style={{ color: 'var(--muted)' }}>{showHelp ? 'Tap Share, then “Add to Home Screen”.' : 'Opens like an app.'}</span>
      </span>
      <button
        type="button"
        className="btn green small"
        onClick={async () => {
          if (evt) {
            await evt.prompt();
            setEvt(null);
          } else setShowHelp(true);
        }}
      >
        Add
      </button>
    </div>
  );
}

export function InviteButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn ghost"
      style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }}
      onClick={async () => {
        if (navigator.share) {
          await navigator.share({ title: 'Secret Santa', text: 'Join our Secret Santa', url }).catch(() => {});
        } else {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      }}
    >
      <Icon name="link" />
      {copied ? 'Copied' : 'Invite'}
    </button>
  );
}
