import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { SAMPLES } from '@/lib/email-samples';

export const dynamic = 'force-dynamic';

const LABELS: Record<keyof typeof SAMPLES, string> = {
  magicLink: 'Sign-in link',
  targetReady: 'Your target is ready',
  newTarget: 'You have a new target',
  codenameChanged: 'Your target’s codename changed',
  clipReminder: 'Clip reminder (19:00)',
  rsvpCheck: 'Still coming?',
  eventChanged: 'Party details updated',
  hostDropout: 'Someone can’t make it (to you)',
};

/** Every email with sample data, side by side with its subject. Nothing is sent. */
export default async function EmailPreviews({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  await requireAdmin();
  const { t } = await searchParams;
  const keys = Object.keys(SAMPLES) as (keyof typeof SAMPLES)[];
  const current = (keys.includes(t as keyof typeof SAMPLES) ? t : keys[0]) as keyof typeof SAMPLES;
  const subject = SAMPLES[current]().subject;

  return (
    <main style={{ minHeight: '100dvh', background: 'var(--ice)', padding: '20px 24px 40px' }}>
      <div style={{ maxWidth: 1240, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="between" style={{ flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 12 }}>
            <Link href="/admin" className="link-back">← Host console</Link>
            <span className="h2">Email previews</span>
          </div>
          <span className="small">Sample data. Nothing is sent.</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
          <nav className="card stack" style={{ flex: '1 1 240px', gap: 4, padding: 10 }} aria-label="Emails">
            {keys.map((k) => (
              <Link
                key={k}
                href={`/admin/emails?t=${k}`}
                aria-current={k === current ? 'page' : undefined}
                style={{ padding: '10px 12px', borderRadius: 14, textDecoration: 'none', fontSize: 14, fontWeight: 600, ...(k === current ? { background: 'var(--pine)', color: '#fff' } : { color: 'var(--ink)' }) }}
              >
                {LABELS[k]}
              </Link>
            ))}
          </nav>
          <div className="card stack" style={{ flex: '999 1 560px', minWidth: 0, gap: 10 }}>
            <div className="between" style={{ flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14 }}>
                <span className="small">Subject:</span> <b>{subject}</b>
              </span>
              <span className="row" style={{ gap: 12 }}>
                <a href={`/api/admin/email-preview?t=${current}`} target="_blank" rel="noreferrer" className="small">Open full page</a>
                <a href={`/api/admin/email-preview?t=${current}&format=text`} target="_blank" rel="noreferrer" className="small">Plain-text version</a>
              </span>
            </div>
            <iframe title={`Preview: ${LABELS[current]}`} src={`/api/admin/email-preview?t=${current}`} style={{ width: '100%', height: 640, border: '1px solid var(--line)', borderRadius: 16, background: '#fff' }} />
          </div>
        </div>
      </div>
    </main>
  );
}
