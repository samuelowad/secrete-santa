import type { Metadata } from 'next';
import { Snow } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { SubmitButton } from '@/components/SubmitButton';

// The token is in this page's URL: never leak it to other sites.
export const metadata: Metadata = { referrer: 'no-referrer' };

/** One tap to finish signing in. Keeps email link-scanners from using up the one-time link. */
export default async function Confirm({ searchParams }: { searchParams: Promise<{ token?: string; next?: string }> }) {
  const { token = '', next = '/home' } = await searchParams;
  return (
    <main className="screen dark">
      <Snow count={20} />
      <span className="logo">Secret Santa</span>
      <div className="stack center" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Mascot pose="shades" size={200} style={{ animation: 'bob 4s ease-in-out infinite' }} />
        <h1 className="h1">
          One tap and <i>you’re in.</i>
        </h1>
        <p className="lead">This link works once and expires 15 minutes after it was sent.</p>
      </div>
      <form method="post" action="/auth/verify" className="stack">
        <input type="hidden" name="token" value={token} />
        <input type="hidden" name="next" value={next} />
        <SubmitButton disabled={!token} pending="Signing you in…">
          Sign in
        </SubmitButton>
      </form>
    </main>
  );
}
