import Link from 'next/link';
import { notFound } from 'next/navigation';
import { and, eq } from 'drizzle-orm';
import { db, schema } from '@/db';
import { requireAdmin } from '@/lib/auth';
import { clipDays, getEvent } from '@/lib/event';
import { OpError, getGuest } from '@/lib/admin-ops';
import { shortDateTime, shortDay } from '@/lib/time';
import { SubmitButton } from '@/components/SubmitButton';
import { ConfirmSubmit } from '@/components/ConfirmSubmit';
import {
  addToDrawAction,
  changeEmailAction,
  deleteClipAction,
  markComingAction,
  markNotComingAction,
  newCodenameAction,
  removeGuestAction,
  resendLinkAction,
  saveDetailsAction,
} from './actions';

export const dynamic = 'force-dynamic';

function Notify({ label = 'Email the affected guest' }: { label?: string }) {
  return (
    <label className="check" style={{ alignItems: 'center', fontSize: 13 }}>
      <input type="checkbox" name="notify" defaultChecked />
      {label}
    </label>
  );
}

const input = { height: 44, fontSize: 15, borderRadius: 14 } as const;

/** Everything the host can fix about one guest, each with a clear consequence before it happens. */
export default async function GuestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; error?: string }> }) {
  await requireAdmin();
  const ev = await getEvent();
  const { id } = await params;
  const { msg, error } = await searchParams;
  let g;
  try {
    g = await getGuest(ev, id);
  } catch (e) {
    if (e instanceof OpError) notFound();
    throw e;
  }

  const [inDraw] = await db
    .select({ id: schema.assignments.giverId })
    .from(schema.assignments)
    .where(and(eq(schema.assignments.eventId, ev.id), eq(schema.assignments.giverId, id)));
  const clips = await db.select().from(schema.clips).where(eq(schema.clips.participantId, id));
  const byDay = new Map(clips.map((c) => [c.day, c]));
  const drawn = !!ev.drawnAt;
  const rsvpLabel = g.rsvp === 'yes' ? 'Coming' : g.rsvp === 'no' ? 'Not coming' : 'No answer';

  return (
    <main style={{ minHeight: '100dvh', background: 'var(--ice)', padding: '16px 24px 48px' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="between" style={{ flexWrap: 'wrap' }}>
          <Link href="/admin" className="link-back">
            ← Host console
          </Link>
          <span className="small">Every change here is recorded in the Activity tab.</span>
        </div>

        <div className="card between" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div className="stack" style={{ gap: 4 }}>
            <h1 className="h1" style={{ fontSize: 30 }}>{g.name}</h1>
            <span className="small">
              {g.email} · {g.instagram} · signed up {shortDateTime(g.createdAt, ev.timezone)}
            </span>
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="pill" style={g.rsvp === 'yes' ? { background: 'var(--green-soft)', color: 'var(--green-ink)' } : g.rsvp === 'no' ? { background: 'var(--red-soft)', color: 'var(--red-ink)' } : { background: 'var(--gold-soft)', color: 'var(--gold-ink)' }}>
              {rsvpLabel}
            </span>
            {drawn && (
              <span className="pill" style={inDraw ? { background: 'var(--green-soft)', color: 'var(--green-ink)' } : { background: '#EEF3F7', color: 'var(--muted)' }}>
                {inDraw ? 'In the draw' : 'Not in the draw'}
              </span>
            )}
            {g.codename && (
              <details style={{ fontSize: 13 }}>
                <summary style={{ cursor: 'pointer', color: 'var(--muted)' }}>Show their codename</summary>
                <b style={{ fontFamily: 'var(--serif)' }}>{g.codename}</b>
              </details>
            )}
          </div>
        </div>

        {msg && (
          <p className="alert green" role="status" style={{ margin: 0 }}>
            {msg}
          </p>
        )}
        {error && (
          <p className="alert red" role="alert" style={{ margin: 0 }}>
            {error}
          </p>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, alignItems: 'start' }}>
          {/* Details */}
          <form action={saveDetailsAction} className="card stack" style={{ gap: 10 }}>
            <input type="hidden" name="id" value={g.id} />
            <span className="kicker">Name & Instagram</span>
            <label className="small" htmlFor="name">
              Name (shown on the running order and the unwrap screen)
            </label>
            <input id="name" name="name" defaultValue={g.name} required maxLength={60} className="input" style={input} />
            <label className="small" htmlFor="instagram">
              Instagram
            </label>
            <input id="instagram" name="instagram" defaultValue={g.instagram} required className="input" style={input} />
            <SubmitButton className="btn green small block" pending="Saving…">
              Save
            </SubmitButton>
          </form>

          {/* Sign-in */}
          <div className="card stack" style={{ gap: 10 }}>
            <span className="kicker">Sign-in</span>
            <form action={changeEmailAction} className="stack" style={{ gap: 10 }}>
              <input type="hidden" name="id" value={g.id} />
              <label className="small" htmlFor="email">
                Email
              </label>
              <input id="email" name="email" type="email" defaultValue={g.email} required className="input" style={input} />
              <ConfirmSubmit confirm={<>They’ll be signed out everywhere and will sign in with the new address from now on.</>} pending="Changing…">
                Change email
              </ConfirmSubmit>
            </form>
            <form action={resendLinkAction}>
              <input type="hidden" name="id" value={g.id} />
              <SubmitButton className="btn outline small block" pending="Sending…">
                Send them a new sign-in link
              </SubmitButton>
            </form>
          </div>

          {/* RSVP / draw */}
          <div className="card stack" style={{ gap: 10 }}>
            <span className="kicker">Coming & the draw</span>
            {g.rsvp !== 'yes' && !(drawn && !inDraw) && (
              <form action={markComingAction} className="stack" style={{ gap: 8 }}>
                <input type="hidden" name="id" value={g.id} />
                <SubmitButton className="btn green small block" pending="Saving…">
                  Mark as coming
                </SubmitButton>
                <span className="small">They’ll be included when the draw runs.</span>
              </form>
            )}
            {drawn && !inDraw && (
              <form action={addToDrawAction} className="stack" style={{ gap: 8 }}>
                <input type="hidden" name="id" value={g.id} />
                <Notify label="Email both affected guests" />
                <ConfirmSubmit
                  className="btn green small block"
                  confirm={<>One Santa’s target changes to {g.name}, and {g.name} takes over that Santa’s old target. Nobody else is affected. {g.name} gets a codename and a place in the running order.</>}
                  pending="Adding…"
                >
                  Add to the draw
                </ConfirmSubmit>
              </form>
            )}
            {g.rsvp !== 'no' && (
              <form action={markNotComingAction} className="stack" style={{ gap: 8 }}>
                <input type="hidden" name="id" value={g.id} />
                {drawn && inDraw && <Notify label="Email their Santa the new target" />}
                <ConfirmSubmit
                  confirm={
                    drawn && inDraw ? (
                      <>{g.name} leaves the draw. Their Santa takes over {g.name}’s target, and {g.name} is removed from the running order.</>
                    ) : (
                      <>{g.name} won’t be included in the draw.</>
                    )
                  }
                  pending="Saving…"
                >
                  Mark as not coming
                </ConfirmSubmit>
              </form>
            )}
            {g.codename && (
              <form action={newCodenameAction} className="stack" style={{ gap: 8, borderTop: '1px solid #EEF3F7', paddingTop: 10 }}>
                <input type="hidden" name="id" value={g.id} />
                <span className="small">Codename leaked? Give them a new one. Same Santa, same gift.</span>
                <Notify label="Email their Santa the new codename" />
                <ConfirmSubmit confirm={<>{g.name} gets a new codename. Their Santa must label the gift with the new one.</>} pending="Changing…">
                  New codename
                </ConfirmSubmit>
              </form>
            )}
          </div>

          {/* Clips */}
          <div className="card stack" style={{ gap: 6 }}>
            <span className="kicker">Clips</span>
            {clipDays(ev).map((d) => {
              const c = byDay.get(d);
              return (
                <div key={d} className="between" style={{ minHeight: 44, borderBottom: '1px solid #EEF3F7' }}>
                  <span style={{ fontSize: 14 }}>
                    {shortDay(d)} <span className="small">{c ? `· ${c.status}` : '· none'}</span>
                  </span>
                  {c && (
                    <div className="row" style={{ gap: 8 }}>
                      <a href={`/api/admin/clips/file?participant=${g.id}&day=${d}`} className="small">
                        Download
                      </a>
                      <form action={deleteClipAction}>
                        <input type="hidden" name="id" value={g.id} />
                        <input type="hidden" name="day" value={d} />
                        <ConfirmSubmit className="btn outline small" confirm={<>Delete this clip for good? They can upload {shortDay(d)} again.</>} pending="Deleting…">
                          Delete
                        </ConfirmSubmit>
                      </form>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Danger zone */}
        <form action={removeGuestAction} className="card stack" style={{ gap: 10, border: '1.5px solid #F7C9CF' }}>
          <input type="hidden" name="id" value={g.id} />
          <span className="kicker" style={{ color: 'var(--red-ink)' }}>
            Remove guest
          </span>
          <span style={{ fontSize: 14, lineHeight: 1.5 }}>
            Deletes {g.name}’s sign-up and all their clips. {drawn && inDraw ? 'Their gift is rerouted the same way as a dropout: their Santa takes over their target.' : ''} They can sign up again with the invite link while signups are open.
          </span>
          {drawn && inDraw && <Notify label="Email their Santa the new target" />}
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <label className="sr-only" htmlFor="confirm-remove">
              Type REMOVE to confirm
            </label>
            <input id="confirm-remove" name="confirm" placeholder="Type REMOVE" required pattern="[Rr][Ee][Mm][Oo][Vv][Ee]" autoComplete="off" className="input" style={{ ...input, maxWidth: 220 }} />
            <SubmitButton className="btn small" pending="Removing…">
              Remove {g.name}
            </SubmitButton>
          </div>
        </form>
      </div>
    </main>
  );
}
