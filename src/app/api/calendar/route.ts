export const dynamic = 'force-dynamic';

import { addressVisible, getEvent } from '@/lib/event';
import { startOfDayInTz } from '@/lib/time';

const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

/** .ics file for "Add to calendar". */
export async function GET() {
  const ev = await getEvent();
  const doors = ev.doorsTime ?? '19:00';
  const start = new Date(startOfDayInTz(ev.partyDate, ev.timezone).getTime() + (Number(doors.slice(0, 2)) * 60 + Number(doors.slice(3, 5))) * 60000);
  const end = new Date(start.getTime() + 5 * 3600000);
  const location = addressVisible(ev) ? [ev.venueName, ev.address].filter(Boolean).join(', ') : '';
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//secret-santa//EN',
    'BEGIN:VEVENT',
    `UID:${ev.id}@secret-santa`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${ev.name}`,
    location ? `LOCATION:${location.replace(/[,;]/g, (c) => '\\' + c)}` : '',
    'DESCRIPTION:Bring your gift labelled with the codename.',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');
  return new Response(body, {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="secret-santa.ics"' },
  });
}
