import Link from 'next/link';
import { addressVisible, getPlan } from '@/lib/event';
import { myTarget, requireParticipant } from '@/lib/participant';
import { now, shortDateTime, shortDay, startOfDayInTz } from '@/lib/time';
import { Header, Icon, RulesButton, Snow, TabBar } from '@/components/ui';
import { Mascot } from '@/components/Mascot';
import { Countdown } from '@/components/Countdown';
import { SubmitButton } from '@/components/SubmitButton';

export default async function Party() {
  const { event, me } = await requireParticipant();
  const plan = await getPlan(event.id);
  const inDraw = event.drawnAt ? !!(await myTarget(event.id, me.id)) : me.rsvp === 'yes';
  const doors = event.doorsTime ?? '00:00';
  const partyStart = new Date(startOfDayInTz(event.partyDate, event.timezone).getTime() + (Number(doors.slice(0, 2)) * 60 + Number(doors.slice(3, 5))) * 60000);
  const showAddress = addressVisible(event);
  const colors = ['#F4B63F', '#1E6B47', '#D7263D', '#8EC5FF'];

  return (
    <main className="screen">
      <Snow count={16} color="#C9DDED" seed={47.1} />
      <Header right={<RulesButton from="/party" />} />

      <div className="card-pine rise" style={{ position: 'relative' }}>
        <div aria-hidden="true" style={{ position: 'absolute', right: -30, top: -30, width: 220, height: 220, borderRadius: '50%', background: 'radial-gradient(circle, rgba(244,182,63,0.35), rgba(244,182,63,0) 70%)', animation: 'glow 5s ease-in-out infinite' }} />
        <Mascot pose="party" size={140} style={{ position: 'absolute', right: -4, top: 8, animation: 'bob 4s ease-in-out infinite' }} />
        <span className="kicker" style={{ position: 'relative' }}>The party</span>
        <h1 className="h1" style={{ fontSize: 40, lineHeight: 1, marginTop: 8, position: 'relative' }}>
          {shortDay(event.partyDate).split(' ')[0]}
          <br />
          <i>{shortDay(event.partyDate).split(' ').slice(1).join(' ')}</i>
        </h1>
        <p className="lead" style={{ marginTop: 10, position: 'relative' }}>
          {event.doorsTime ? `Doors open ${event.doorsTime}` : 'Time to be confirmed'}
        </p>
        <div style={{ marginTop: 16, position: 'relative' }}>
          <Countdown to={partyStart.toISOString()} serverNow={now().toISOString()} glass />
        </div>
      </div>

      <div className="row rise d1" style={{ background: me.rsvp === 'yes' ? 'var(--green-soft)' : 'var(--red-soft)', borderRadius: 22, padding: '10px 10px 10px 16px', gap: 12 }}>
        <span style={{ flex: 'none', width: 12, height: 12, borderRadius: '50%', background: me.rsvp === 'yes' ? 'var(--green)' : 'var(--red)', animation: 'blink 2s ease-in-out infinite' }} />
        <span style={{ flex: 1, fontSize: 14, lineHeight: 1.35 }}>
          <b>{me.rsvp === 'yes' ? 'You’re coming' : me.rsvp === 'no' ? 'You can’t make it' : 'No answer yet'}</b>
          <br />
          <span className="small" style={{ fontSize: 12 }}>
            {me.rsvpAt ? `Updated ${shortDateTime(me.rsvpAt, event.timezone)}` : 'Let the host know'}
            {me.rsvp === 'no' && event.drawnAt ? ' · not in the draw' : ''}
          </span>
        </span>
        {(!event.drawnAt || me.rsvp === 'yes') && (
          <Link href="/rsvp?check=1" className="btn small" style={{ background: '#fff', color: 'var(--green-ink)', animation: 'none', boxShadow: 'none' }}>
            Change
          </Link>
        )}
      </div>

      <div className="card rise d2" style={{ padding: '6px 18px' }}>
        <Detail icon="pin" tint={['#FDE7EA', '#D7263D']} title="Where" last={false}>
          {showAddress ? (
            <>
              {event.venueName && <>{event.venueName}<br /></>}
              {event.address ?? 'To be confirmed'}
            </>
          ) : (
            <>Address unlocks {event.addressVisibleFrom ? shortDay(event.addressVisibleFrom) : 'soon'}</>
          )}
        </Detail>
        {showAddress && event.mapUrl && (
          <a href={event.mapUrl} target="_blank" rel="noreferrer" className="link-back" style={{ marginTop: -8, paddingLeft: 56 }}>
            Open in Maps
          </a>
        )}
        {event.dressCode && (
          <Detail icon="shirt" tint={['#E2F2E8', '#1E6B47']} title="Dress code" last={false}>
            {event.dressCode}
          </Detail>
        )}
        {event.bring && (
          <Detail icon="gift" tint={['#FDF1D8', '#A86F00']} title="Bring" last>
            {event.bring}
          </Detail>
        )}
      </div>

      {plan.length > 0 && (
        <div className="stack rise d3">
          <span className="kicker">The night</span>
          {plan.map((p, i) => (
            <div key={p.position} className="row" style={{ gap: 14 }}>
              <span style={{ flex: 'none', width: 56, fontSize: 13, fontWeight: 600, color: 'var(--muted)' }}>{p.time ?? ''}</span>
              <span style={{ flex: 'none', width: 12, height: 12, borderRadius: '50%', background: colors[i % 4], boxShadow: '0 0 0 4px #fff' }} />
              <span style={{ fontSize: 15, fontWeight: 600 }}>{p.label}</span>
            </div>
          ))}
        </div>
      )}

      <a href="/api/calendar" className="btn outline block">
        <Icon name="calendar" size={18} />
        Add to calendar
      </a>
      <form action="/signout" method="post" className="center">
        <SubmitButton className="small" style={{ background: 'none', border: 'none', textDecoration: 'underline', cursor: 'pointer', minHeight: 44, display: 'inline-flex', alignItems: 'center', gap: 8 }} pending="Signing out…">
          Sign out
        </SubmitButton>
      </form>
      {inDraw && event.drawnAt ? <TabBar active="party" /> : <Link href="/home" className="small center">Back</Link>}
    </main>
  );
}

function Detail({ icon, tint, title, children, last }: { icon: string; tint: [string, string]; title: string; children: React.ReactNode; last: boolean }) {
  return (
    <div className="row" style={{ gap: 14, padding: '14px 0', borderBottom: last ? 'none' : '1px solid #EEF3F7' }}>
      <span style={{ flex: 'none', width: 42, height: 42, borderRadius: 14, background: tint[0], color: tint[1], display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} />
      </span>
      <span style={{ flex: 1, fontSize: 14, lineHeight: 1.4 }}>
        <b>{title}</b>
        <br />
        <span style={{ color: 'var(--muted)' }}>{children}</span>
      </span>
    </div>
  );
}
