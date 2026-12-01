'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { SubmitButton } from './SubmitButton';

/**
 * Two-step submit for actions with consequences: the first tap shows exactly what will happen,
 * the second does it. Un-arms itself after 8 seconds so a stray tap can't fire it later.
 */
export function ConfirmSubmit({
  children,
  confirm,
  pending,
  className = 'btn outline small block',
  disabled,
}: {
  children: ReactNode;
  confirm: ReactNode;
  pending?: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 8000);
    return () => clearTimeout(t);
  }, [armed]);

  if (!armed) {
    return (
      <button type="button" className={className} disabled={disabled} onClick={() => setArmed(true)}>
        {children}
      </button>
    );
  }
  return (
    <div className="stack" style={{ gap: 8, background: 'var(--gold-soft)', borderRadius: 16, padding: 12, animation: 'pop .3s var(--spring) both' }}>
      <span role="alert" style={{ fontSize: 13, lineHeight: 1.45, color: 'var(--gold-ink)' }}>
        {confirm}
      </span>
      <div className="grid2">
        <SubmitButton className="btn small block" pending={pending}>
          Yes, do it
        </SubmitButton>
        <button type="button" className="btn outline small block" onClick={() => setArmed(false)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
