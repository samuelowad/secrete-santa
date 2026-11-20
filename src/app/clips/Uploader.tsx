'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { Icon } from '@/components/ui';

/** Picks a video, uploads it straight to storage with a progress bar, then confirms with the server. */
export function Uploader({ day, label, compact = false, pulse = false }: { day: string; label: string; compact?: boolean; pulse?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');

  async function upload(file: File) {
    setError('');
    setProgress(0);
    try {
      const contentType = file.type || 'video/mp4';
      const res = await fetch('/api/clips/upload-url', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ day, size: file.size, contentType, filename: file.name }),
      });
      const presign = await res.json();
      if (!res.ok) throw new Error(presign.error ?? 'Could not start the upload.');

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', presign.url);
        xhr.setRequestHeader('Content-Type', contentType);
        xhr.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
        xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status}).`)));
        xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
        xhr.send(file);
      });

      const done = await fetch('/api/clips/complete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: presign.key, day: presign.day }),
      });
      const result = await done.json();
      if (!done.ok) throw new Error(result.error ?? 'Could not save the upload.');
      setProgress(null);
      router.refresh();
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error ? e.message : 'Upload failed.');
    } finally {
      if (input.current) input.current.value = '';
    }
  }

  const busy = progress !== null;
  return (
    <div className="stack" style={{ gap: 6, alignItems: compact ? 'flex-end' : 'stretch' }}>
      <label
        className={compact ? 'upload-btn' : 'btn upload-btn'}
        style={
          compact
            ? { minHeight: 44, padding: '0 12px', borderRadius: 999, border: '1.5px solid var(--line)', background: '#fff', color: 'var(--green)', fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }
            : { background: 'var(--red-bright)', animation: pulse && !busy ? 'pulse 1.8s ease-out infinite' : 'none', width: '100%' }
        }
        aria-busy={busy}
      >
        <Icon name={compact ? 'replace' : 'upload'} size={compact ? 14 : 22} />
        {busy ? `Uploading ${progress}%` : label}
        <input
          ref={input}
          type="file"
          accept="video/*"
          disabled={busy}
          aria-label={`${label} for ${day}`}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) upload(f);
          }}
        />
      </label>
      {busy && !compact && (
        <div className="progress" aria-hidden="true">
          <div style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && (
        <p role="alert" style={{ margin: 0, fontSize: 12, color: compact ? 'var(--red-ink)' : '#FFB3BD' }}>
          {error}
        </p>
      )}
    </div>
  );
}
