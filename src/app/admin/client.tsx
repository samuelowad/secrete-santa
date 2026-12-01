'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { downloadZip } from 'client-zip';
import { Icon } from '@/components/ui';

type Guest = {
  id: string;
  name: string;
  email: string;
  instagram: string;
  codename: string | null;
  rsvp: 'pending' | 'yes' | 'no';
  inDraw: boolean;
  clips: string[];
};

const DOT: Record<string, string> = { ready: '#1E6B47', uploaded: '#F4B63F', processing: '#F4B63F', failed: '#D7263D', missing: '#F7C9CF', future: '#EEF3F7' };

export function GuestsTable({ guests, days }: { guests: Guest[]; days: string[] }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <div className="between" style={{ flexWrap: 'wrap', marginBottom: 14 }}>
        <div className="row" style={{ flexWrap: 'wrap', gap: 12 }}>
          <h2 className="h2">Guests</h2>
          <button
            type="button"
            className="btn small"
            aria-pressed={show}
            onClick={() => setShow((s) => !s)}
            style={{ animation: 'none', boxShadow: 'none', minHeight: 40, fontSize: 13, ...(show ? { background: 'var(--red-soft)', color: 'var(--red-ink)', border: '1.5px solid #F7C9CF' } : { background: '#fff', color: 'var(--ink)', border: '1.5px solid var(--line)' }) }}
          >
            <Icon name="eye" size={16} />
            {show ? 'Hide codenames' : 'Show codenames'}
          </button>
        </div>
        <span className="small">Codenames stay hidden until you switch them on.</span>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: 700, borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--muted)', fontSize: 12, letterSpacing: '0.06em' }}>
              {['GUEST', 'CODENAME', 'CLIPS', 'IG', 'PARTY'].map((h) => (
                <th key={h} style={{ padding: '10px 8px', fontWeight: 600 }}>
                  {h}
                </th>
              ))}
              <th style={{ padding: '10px 8px' }}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {guests.map((g) => (
              <tr key={g.id} style={{ borderTop: '1px solid #EEF3F7' }}>
                <td style={{ padding: '8px 8px' }}>
                  <Link href={`/admin/guest/${g.id}`} style={{ fontWeight: 700, color: 'var(--ink)' }} title={`Edit ${g.name}`}>
                    {g.name}
                  </Link>
                  <br />
                  <span className="small" style={{ fontSize: 12 }}>
                    {g.email}
                  </span>
                </td>
                <td style={{ padding: '8px 8px' }}>
                  {g.codename ? (
                    show ? (
                      <span style={{ fontFamily: 'var(--serif)', fontWeight: 700 }}>{g.codename}</span>
                    ) : (
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', background: '#EEF3F7', padding: '4px 10px', borderRadius: 999 }}>Hidden</span>
                    )
                  ) : (
                    <span className="small">—</span>
                  )}
                </td>
                <td style={{ padding: '8px 8px' }}>
                  <span style={{ display: 'flex', gap: 4 }} aria-label={`${g.clips.filter((c) => c === 'ready').length} of ${days.length} clips ready`}>
                    {g.clips.map((c, i) => (
                      c === 'missing' || c === 'future' ? (
                        <span key={i} title={`${days[i]}: ${c === 'missing' ? 'no clip' : 'not yet'}`} style={{ width: 18, height: 18, borderRadius: 5, background: DOT[c] }} />
                      ) : (
                        <a
                          key={i}
                          href={`/api/admin/clips/file?participant=${g.id}&day=${days[i]}`}
                          className="clip-dot"
                          title={`Download ${g.name} · ${days[i]}${c === 'ready' ? '' : ` (${c})`}`}
                          aria-label={`Download ${g.name}'s clip for ${days[i]}`}
                          style={{ width: 18, height: 18, borderRadius: 5, background: DOT[c] }}
                        />
                      )
                    ))}
                  </span>
                </td>
                <td style={{ padding: '8px 8px' }}>{g.instagram}</td>
                <td style={{ padding: '8px 8px' }}>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      padding: '4px 10px',
                      borderRadius: 999,
                      ...(g.rsvp === 'yes' ? { background: '#E2F2E8', color: '#14532F' } : g.rsvp === 'no' ? { background: '#FDE7EA', color: '#9E1B2C' } : { background: '#FDF1D8', color: '#7A5200' }),
                    }}
                  >
                    {g.rsvp === 'yes' ? (g.inDraw || !g.codename ? 'Coming' : 'Coming · not in draw') : g.rsvp === 'no' ? 'Can’t come' : 'No answer'}
                  </span>
                </td>
                <td style={{ padding: '6px 8px' }}>
                  <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    <Link href={`/admin/guest/${g.id}`} className="btn outline small" style={{ minHeight: 40 }}>
                      Edit
                    </Link>
                    <DownloadAll participantId={g.id} label={`Download clips from ${g.name}`} compact />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Builds a zip in the browser from short-lived download links (no server-side zipping). */
export function DownloadAll({ participantId, day, label = 'Download all clips (.zip)', compact = false, className }: { participantId?: string; day?: string; label?: string; compact?: boolean; className?: string }) {
  const [state, setState] = useState('');
  async function go() {
    setState('Preparing…');
    try {
      const q = new URLSearchParams();
      if (participantId) q.set('participant', participantId);
      if (day) q.set('day', day);
      const res = await fetch('/api/admin/clips' + (q.size ? `?${q}` : ''));
      const files: { url: string; name: string }[] = await res.json();
      if (!files.length) {
        setState('No clips yet');
        setTimeout(() => setState(''), 2000);
        return;
      }
      let done = 0;
      const inputs = (async function* () {
        for (const f of files) {
          const r = await fetch(f.url);
          done++;
          setState(`${done}/${files.length}`);
          yield { name: f.name, input: r };
        }
      })();
      const blob = await downloadZip(inputs).blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = participantId || day ? `${files[0].name.split('/')[0]}.zip` : 'secret-santa-clips.zip';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setState('');
    } catch {
      setState('Failed');
    }
  }
  if (compact) {
    return (
      <button type="button" onClick={go} aria-label={label} title={state || label} className="icon-btn" style={{ borderRadius: 14, border: '1.5px solid var(--line)', boxShadow: 'none', color: 'var(--green)', width: state ? 'auto' : 44, padding: state ? '0 10px' : 0, fontSize: 12 }}>
        {state || <Icon name="download" size={18} />}
      </button>
    );
  }
  return (
    <button type="button" onClick={go} className={className ?? 'btn gold small'} aria-busy={!!state && state !== 'No clips yet' && state !== 'Failed'}>
      {!!state && state !== 'No clips yet' && state !== 'Failed' && <span className="spinner" aria-hidden="true" />}
      <Icon name="download" size={16} />
      {state || label}
    </button>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn green small block"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}

/** Pick a clip day, download everyone's clip for it as one zip. */
export function DayDownload({ days, today }: { days: { value: string; label: string; count: number }[]; today: string }) {
  const initial = days.find((d) => d.value === today && d.count) ?? [...days].reverse().find((d) => d.count) ?? days[0];
  const [day, setDay] = useState(initial?.value ?? '');
  const sel = days.find((d) => d.value === day);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <label htmlFor="dl-day" style={{ fontSize: 13, fontWeight: 600 }}>
        Everyone’s clips for one day
      </label>
      <div className="stack" style={{ gap: 8 }}>
        <select id="dl-day" value={day} onChange={(e) => setDay(e.target.value)} className="input" style={{ height: 44, fontSize: 14, borderRadius: 14 }}>
          {days.map((d) => (
            <option key={d.value} value={d.value}>
              {d.label} · {d.count} clip{d.count === 1 ? '' : 's'}
            </option>
          ))}
        </select>
        <DownloadAll key={day} day={day} label="Download that day (.zip)" className="btn green small block" />
      </div>
      {sel && sel.count === 0 && <span className="small">No clips for that day yet.</span>}
    </div>
  );
}

/** Tabs for the host console. Remembers the last tab (so saving a form brings you back to it). */
export function AdminTabs({ tabs }: { tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0].id);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('admin-tab');
      if (saved && tabs.some((t) => t.id === saved)) setActive(saved);
    } catch {}
  }, [tabs]);
  const pick = (id: string) => {
    setActive(id);
    try {
      localStorage.setItem('admin-tab', id);
    } catch {}
  };
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div role="tablist" aria-label="Host console sections" className="row" style={{ gap: 6, background: '#fff', borderRadius: 999, padding: 5, boxShadow: 'var(--shadow)', alignSelf: 'flex-start', flexWrap: 'wrap' }}>
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => pick(t.id)}
            type="button"
            style={{
              minHeight: 40,
              padding: '0 16px',
              border: 'none',
              borderRadius: 999,
              cursor: 'pointer',
              fontFamily: 'inherit',
              fontSize: 14,
              fontWeight: 600,
              transition: 'background-color .2s, color .2s',
              ...(active === t.id ? { background: 'var(--pine)', color: '#fff' } : { background: 'transparent', color: 'var(--muted)' }),
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={active !== t.id} style={{ animation: 'fade .2s ease-out both' }}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
