'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

/**
 * A submit button that reacts the instant it's pressed: spinner, "busy" label, disabled so it can't be
 * double-submitted. Works for server-action forms (useFormStatus) and plain POST forms (listens for submit).
 */
export function SubmitButton({
  children,
  pending: pendingLabel,
  className = 'btn block',
  style,
  disabled,
}: {
  children: ReactNode;
  pending?: ReactNode;
  className?: string;
  style?: CSSProperties;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  const [submitted, setSubmitted] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onSubmit = () => setSubmitted(true);
    // Coming back with the browser's back button restores the page from cache: un-stick the button.
    const onShow = (e: PageTransitionEvent) => e.persisted && setSubmitted(false);
    form.addEventListener('submit', onSubmit);
    window.addEventListener('pageshow', onShow);
    return () => {
      form.removeEventListener('submit', onSubmit);
      window.removeEventListener('pageshow', onShow);
    };
  }, []);

  const busy = pending || submitted;
  return (
    <button ref={ref} type="submit" className={className} style={style} disabled={disabled || busy} aria-busy={busy}>
      {busy && <span className="spinner" aria-hidden="true" />}
      {busy ? (pendingLabel ?? children) : children}
    </button>
  );
}
