import Link from 'next/link';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db, schema } from '@/db';
import { requireAdmin } from '@/lib/auth';
import { clipDays, getEvent, getPlan, redrawLockAt, today } from '@/lib/event';
import { now, shortDateTime, shortDay } from '@/lib/time';
import { askStillComing, drawNow, markAlertsSeen, redraw, remindNow, resendDrawEmails, reshuffleAction, resetDrawAction, retryClips, rotateInvite, saveEvent, sendTestEmail } from './actions';
import { mailProblem } from '@/lib/mail';
import { ConfirmSubmit } from '@/components/ConfirmSubmit';
import { activity } from '@/lib/admin-ops';
import { env } from '@/lib/env';
import { GuestsTable, DownloadAll, CopyButton, DayDownload, AdminTabs } from './client';
import { Icon } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';

export const dynamic = 'force-dynamic';

export default async function Admin({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  await requireAdmin();
  const { msg } = await searchParams;
  const ev = await getEvent();
  const plan = await getPlan(ev.id);
  const days = clipDays(ev);
  const t = today(ev);

  const people = await db
    .select({
      id: schema.participants.id,
      name: schema.participants.name,
      email: schema.users.email,
      instagram: schema.participants.instagram,
      codename: schema.participants.codename,
      rsvp: schema.participants.rsvp,
    })
    .from(schema.participants)
    .innerJoin(schema.users, eq(schema.users.id, schema.participants.userId))
    .where(eq(schema.participants.eventId, ev.id))
    .orderBy(schema.participants.name);

  const clipRows = await db
    .select({ participantId: schema.clips.participantId, day: schema.clips.day, status: schema.clips.status })
    .from(schema.clips)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.clips.participantId))
    .where(eq(schema.participants.eventId, ev.id));
  const byPerson = new Map<string, Map<string, string>>();
  for (const c of clipRows) {
    if (!byPerson.has(c.participantId)) byPerson.set(c.participantId, new Map());
    byPerson.get(c.participantId)!.set(c.day, c.status);
  }
  const inDraw = new Set(
    (await db.select({ id: schema.assignments.giverId }).from(schema.assignments).where(eq(schema.assignments.eventId, ev.id))).map((r) => r.id),
  );

  const alerts = await db
    .select({ name: schema.participants.name, status: schema.rsvpChanges.status, at: schema.rsvpChanges.createdAt, afterDraw: schema.rsvpChanges.afterDraw })
    .from(schema.rsvpChanges)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.rsvpChanges.participantId))
    .where(and(eq(schema.participants.eventId, ev.id), isNull(schema.rsvpChanges.seenByHostAt)))
    .orderBy(desc(schema.rsvpChanges.createdAt))
    .limit(20);

  const coming = people.filter((p) => p.rsvp === 'yes').length;
  const clipsToday = clipRows.filter((c) => c.day === t).length;
  const failed = clipRows.filter((c) => c.status === 'failed' || c.status === 'uploaded').length;
  const log = await activity(ev);
  const inviteUrl = `${env.APP_URL}/?invite=${ev.inviteCode}`;
  const mailIssue = mailProblem();
  const canRedraw = !!ev.drawnAt && ev.redrawCount < 1 && now() < redrawLockAt(ev);

  const guests = people.map((p) => ({
    ...p,
    inDraw: inDraw.has(p.id),
    clips: days.map((d) => byPerson.get(p.id)?.get(d) ?? (d <= t ? 'missing' : 'future')),
  }));

  const stats = [
    ['Signed up', String(people.length), 100, '#1E6B47'],
    ['Coming', `${coming} / ${people.length}`, people.length ? (coming / people.length) * 100 : 0, '#1E6B47'],
    ['Clips in today', `${clipsToday} / ${inDraw.size || coming}`, (inDraw.size || coming) ? (clipsToday / (inDraw.size || coming)) * 100 : 0, '#D7263D'],
  ] as const;

  const localClose = new Intl.DateTimeFormat('sv-SE', { timeZone: ev.timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .format(ev.signupCloseAt)
    .replace(' ', 'T');

  const status = ev.drawnAt
    ? `Drawn ${shortDateTime(ev.drawnAt, ev.timezone)} · ${inDraw.size} in the draw`
    : `Signups open · close ${shortDateTime(ev.signupCloseAt, ev.timezone)}`;

  const guestsPanel = (
    <div className="card" style={{ padding: '14px 16px' }}>
      <GuestsTable guests={guests} days={days} />
    </div>
  );

  const clipsPanel = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14, alignItems: 'start' }}>
      <div className="card stack" style={{ gap: 12 }}>
        <span className="kicker">Download</span>
        <DayDownload days={days.map((d) => ({ value: d, label: shortDay(d), count: clipRows.filter((c) => c.day === d).length }))} today={t} />
        <DownloadAll className="btn outline small block" />
        <span className="small">Single clips: click a coloured square in the Guests tab. One person’s clips: the ↓ on their row.</span>
      </div>
      <div className="card stack" style={{ gap: 12 }}>
        <span className="kicker">Processing</span>
        <span style={{ fontSize: 14, lineHeight: 1.5 }}>
          Compressed to 720p-ish MP4 after upload. {failed ? <b>{failed} waiting or failed.</b> : 'All processed.'}
        </span>
        <form action={retryClips}>
          <SubmitButton className="btn outline small block" disabled={!failed} pending="Starting…">
            Retry processing
          </SubmitButton>
        </form>
        <span className="small">
          For the edit, <code>npm run clips:pull</code> downloads everything into folders by person.
        </span>
      </div>
    </div>
  );

  const drawPanel = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, alignItems: 'start' }}>
      <div className="card stack" style={{ gap: 12 }}>
        <span className="kicker">Invite link</span>
        <span className="small">Only people with this link can sign up. People already signed up just use their email.</span>
        <code style={{ fontSize: 13, background: 'var(--field)', border: '1.5px solid var(--line)', borderRadius: 12, padding: '10px 12px', wordBreak: 'break-all' }}>{inviteUrl}</code>
        <div className="grid2">
          <CopyButton text={inviteUrl} />
          <form action={rotateInvite}>
            <SubmitButton className="btn outline small block" pending="Creating…">New link</SubmitButton>
          </form>
        </div>
      </div>
      <div className="card stack" style={{ gap: 12 }}>
        <span className="kicker">The draw</span>
        {ev.drawnAt ? (
          <span style={{ fontSize: 14, lineHeight: 1.5 }}>
            Drawn {shortDateTime(ev.drawnAt, ev.timezone)} · {inDraw.size} people. {canRedraw ? `One re-draw allowed until ${shortDateTime(redrawLockAt(ev), ev.timezone)}.` : 'Locked.'}
          </span>
        ) : (
          <span style={{ fontSize: 14, lineHeight: 1.5 }}>
            Signups close <b>{shortDateTime(ev.signupCloseAt, ev.timezone)}</b>, then the draw runs automatically. Only people who said yes are included ({coming}).
          </span>
        )}
        <div className="grid2">
          <form action={drawNow}>
            <SubmitButton className="btn green small block" disabled={!!ev.drawnAt} pending="Drawing…">
              Run draw now
            </SubmitButton>
          </form>
          <form action={redraw}>
            <SubmitButton className="btn outline small block" disabled={!canRedraw} pending="Re-drawing…">
              Re-draw once
            </SubmitButton>
          </form>
        </div>
        {mailIssue && (
          <span role="alert" style={{ fontSize: 13, lineHeight: 1.5, background: 'var(--red-soft)', color: 'var(--red-ink)', borderRadius: 14, padding: '10px 12px' }}>
            <b>Emails can’t go out:</b> {mailIssue}
          </span>
        )}
        <form action={sendTestEmail}>
          <SubmitButton className="btn outline small block" pending="Sending…">Send me a test email</SubmitButton>
        </form>
        <form action={resendDrawEmails}>
          <ConfirmSubmit
            disabled={!ev.drawnAt}
            className="btn gold small block"
            confirm={<>Emails all {inDraw.size} Santas their target’s codename again. Same targets and codenames: nothing in the draw changes.</>}
            pending="Sending…"
          >
            Email everyone their target
          </ConfirmSubmit>
        </form>
      </div>
      <div className="card stack" style={{ gap: 12 }}>
        <span className="kicker">Messages</span>
        <span className="small">Clip reminders go out automatically at 19:00.</span>
        <form action={remindNow}>
          <SubmitButton className="btn gold small block" pending="Sending reminders…">Nudge everyone missing today’s clip</SubmitButton>
        </form>
        <form action={askStillComing}>
          <SubmitButton className="btn outline small block" pending="Sending…">Ask everyone: still coming?</SubmitButton>
        </form>
      </div>
      <div className="card stack" style={{ gap: 12, border: '1.5px solid #F7C9CF' }}>
        <span className="kicker" style={{ color: 'var(--red-ink)' }}>Fix the draw</span>
        <span className="small">To fix one person (add a late joiner, someone dropping out, a leaked codename), open them from the Guests tab.</span>
        <form action={reshuffleAction}>
          <ConfirmSubmit disabled={!ev.drawnAt} confirm={<>New running order for the party. Nobody’s target changes and nobody is emailed.</>} pending="Reshuffling…">
            Reshuffle the running order
          </ConfirmSubmit>
        </form>
        <form action={resetDrawAction} className="stack" style={{ gap: 8, borderTop: '1px solid #EEF3F7', paddingTop: 10 }}>
          <span style={{ fontSize: 13, lineHeight: 1.5 }}>
            <b>Reset the draw</b> clears who-buys-for-whom, every codename and the running order. Nobody is emailed. If people have already seen their targets, the secret is spoiled for them.
          </span>
          <div className="row" style={{ gap: 8 }}>
            <label className="sr-only" htmlFor="confirm-reset">Type RESET to confirm</label>
            <input id="confirm-reset" name="confirm" placeholder="Type RESET" required pattern="[Rr][Ee][Ss][Ee][Tt]" autoComplete="off" disabled={!ev.drawnAt} className="input" style={{ height: 44, fontSize: 14, borderRadius: 14, flex: 1, minWidth: 0 }} />
            <SubmitButton className="btn small" disabled={!ev.drawnAt} pending="Resetting…">Reset</SubmitButton>
          </div>
        </form>
      </div>
    </div>
  );

  const activityPanel = (
    <div className="card" style={{ padding: '6px 18px' }}>
      {log.length === 0 ? (
        <p className="small" style={{ padding: '12px 0' }}>Nothing yet. Every change you make in the console shows up here.</p>
      ) : (
        log.map((a) => (
          <div key={a.id} className="row" style={{ gap: 14, padding: '10px 0', borderBottom: '1px solid #EEF3F7', alignItems: 'baseline' }}>
            <span className="small" style={{ flex: 'none', width: 140 }}>{shortDateTime(a.createdAt, ev.timezone)}</span>
            <span style={{ fontSize: 14 }}>{a.details}</span>
          </div>
        ))
      )}
    </div>
  );

  const eventPanel = (
    <form action={saveEvent} className="card stack" style={{ gap: 18 }}>
      <div className="between" style={{ flexWrap: 'wrap' }}>
        <div className="stack" style={{ gap: 2 }}>
          <h2 className="h2">Event details</h2>
          <span className="small">Everything guests see on the Party tab, the rules and the landing page.</span>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <label className="check" style={{ alignItems: 'center', fontSize: 13 }}>
            <input type="checkbox" name="notify" />
            Email guests about changes
          </label>
          <SubmitButton className="btn green small" pending="Saving…">Save changes</SubmitButton>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px 16px' }}>
        {(
          [
            ['name', 'Event name', 'text', ev.name, true],
            ['partyDate', 'Party date', 'date', ev.partyDate, true],
            ['doorsTime', 'Doors open', 'time', ev.doorsTime ?? '', false],
            ['venueName', 'Venue name', 'text', ev.venueName ?? '', false],
            ['address', 'Address', 'text', ev.address ?? '', false],
            ['mapUrl', 'Map link', 'url', ev.mapUrl ?? '', false],
            ['addressVisibleFrom', 'Show address from', 'date', ev.addressVisibleFrom ?? '', false],
            ['dressCode', 'Dress code', 'text', ev.dressCode ?? '', false],
            ['bring', 'Bring', 'text', ev.bring ?? '', false],
            ['budgetHuf', 'Budget (Ft)', 'number', String(ev.budgetHuf), true],
            ['signupCloseAt', `Signups close (${ev.timezone})`, 'datetime-local', localClose, true],
            ['giftDeadline', 'Gift deadline / last clip day', 'date', ev.giftDeadline, true],
            ['hostInstagram', 'Host Instagram', 'text', ev.hostInstagram ?? '', false],
          ] as const
        ).map(([name, label, type, value, required]) => (
          <div key={name} className="field">
            <label htmlFor={`ev-${name}`} style={{ fontSize: 13 }}>
              {label}
            </label>
            <input id={`ev-${name}`} name={name} type={type} defaultValue={value} required={required} className="input" style={{ height: 46, fontSize: 15, borderRadius: 14 }} />
          </div>
        ))}
      </div>
      <div className="stack">
        <span style={{ fontSize: 13, fontWeight: 600 }}>Running order of the night</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 8 }}>
          {Array.from({ length: Math.max(4, plan.length + 1) }, (_, i) => (
            <div key={i} className="row" style={{ gap: 8 }}>
              <label className="sr-only" htmlFor={`pt-${i}`}>
                Time for item {i + 1}
              </label>
              <input id={`pt-${i}`} name="planTime" type="time" defaultValue={plan[i]?.time ?? ''} className="input" style={{ width: 120, height: 46, fontSize: 15, borderRadius: 14, flex: 'none' }} />
              <label className="sr-only" htmlFor={`pl-${i}`}>
                Item {i + 1}
              </label>
              <input id={`pl-${i}`} name="planLabel" type="text" defaultValue={plan[i]?.label ?? ''} placeholder="Add an item…" className="input" style={{ height: 46, fontSize: 15, borderRadius: 14 }} />
            </div>
          ))}
        </div>
      </div>
    </form>
  );

  return (
    <main style={{ minHeight: '100dvh', background: 'var(--ice)', paddingBottom: 40 }}>
      <header style={{ position: 'sticky', top: 0, zIndex: 5, background: 'rgba(243,248,252,0.92)', backdropFilter: 'blur(10px)', borderBottom: '1px solid var(--line)' }}>
        <div className="between" style={{ maxWidth: 1240, margin: '0 auto', padding: '12px 24px', flexWrap: 'wrap', gap: 12 }}>
          <div className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
            <span className="logo" style={{ fontSize: 24 }}>Secret Santa</span>
            <span style={{ fontFamily: 'var(--serif)', fontWeight: 700, fontSize: 18 }}>Host console</span>
            <span className="pill" style={{ background: ev.drawnAt ? 'var(--green-soft)' : 'var(--gold-soft)', color: ev.drawnAt ? 'var(--green-ink)' : 'var(--gold-ink)' }}>{status}</span>
          </div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            <Link href="/admin/emails" className="btn small outline">
              Email previews
            </Link>
            <Link href="/admin/queue" className="btn small" style={{ background: 'var(--pine)', animation: 'none', boxShadow: 'none' }}>
              Running order
            </Link>
            <Link href="/admin/unwrap" className="btn small">
              Unwrap screen
            </Link>
          </div>
        </div>
      </header>

      <div style={{ maxWidth: 1240, margin: '0 auto', padding: '16px 24px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {msg && (
          <p className="alert green" role="status" style={{ margin: 0 }}>
            {msg}
          </p>
        )}
        {alerts.length > 0 && (
          <div className="alert red between" role="alert" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div className="stack" style={{ gap: 2 }}>
              <b>RSVP changes</b>
              {alerts.map((a, i) => (
                <span key={i}>
                  {a.name} switched to <b>{a.status === 'yes' ? 'coming' : 'can’t make it'}</b> · {shortDateTime(a.at, ev.timezone)}
                  {a.afterDraw && a.status === 'no' ? ' · gift rerouted automatically' : ''}
                </span>
              ))}
            </div>
            <form action={markAlertsSeen}>
              <SubmitButton className="btn small outline" pending="Clearing…">Mark as seen</SubmitButton>
            </form>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
          {stats.map(([label, value, pct, c]) => (
            <div key={label} style={{ background: '#fff', borderRadius: 18, padding: '10px 14px', boxShadow: 'var(--shadow)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="between" style={{ alignItems: 'baseline' }}>
                <span className="small">{label}</span>
                <span style={{ fontFamily: 'var(--serif)', fontSize: 22, fontWeight: 700 }}>{value}</span>
              </div>
              <div style={{ height: 4, borderRadius: 999, background: '#E1EBF2', overflow: 'hidden' }}>
                <div style={{ height: '100%', borderRadius: 999, background: c, width: `${Math.min(100, pct)}%` }} />
              </div>
            </div>
          ))}
        </div>

        <AdminTabs
          tabs={[
            { id: 'guests', label: `Guests · ${people.length}`, content: guestsPanel },
            { id: 'clips', label: failed ? `Clips · ${failed} pending` : 'Clips', content: clipsPanel },
            { id: 'draw', label: 'Draw & invites', content: drawPanel },
            { id: 'event', label: 'Event details', content: eventPanel },
            { id: 'activity', label: 'Activity', content: activityPanel },
          ]}
        />

        <p className="small center">
          <Icon name="eye" size={14} /> Real names and codenames are only ever shown to you, and codenames stay hidden until you switch them on.
        </p>
      </div>
    </main>
  );
}
