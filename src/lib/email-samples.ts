import { env } from './env';
import { templates, type EmailEvent } from './mail';
import { addDays, dateInTz, now } from './time';

/** Sample data for every email, so each one can be previewed without sending anything. */
const t = dateInTz(now(), 'Europe/Budapest');
const ev: EmailEvent = { partyDate: addDays(t, 5), timezone: 'Europe/Budapest', budgetHuf: 10000, giftDeadline: addDays(t, 4) };
const week = [-3, -2, -1, 0, 1, 2, 3, 4].map((n) => addDays(t, n));

export const SAMPLES = {
  magicLink: () =>
    templates.magicLink(`${env.APP_URL}/auth/confirm?token=preview`, {
      name: 'Anna',
      expiresAt: new Date(Date.now() + 15 * 60000),
      tz: 'Europe/Budapest',
      requestedFrom: 'iPhone · Budapest',
      partyLabel: 'SAT 19 DEC',
    }),
  targetReady: () => templates.targetReady(`${env.APP_URL}/target`, 'Plum Koala', { name: 'Anna', ev }),
  newTarget: () => templates.newTarget(`${env.APP_URL}/target`, 'Cocoa Yak', 'dropout', { name: 'Anna', ev, previous: 'Plum Koala' }),
  codenameChanged: () => templates.codenameChanged(`${env.APP_URL}/target`, 'Velvet Moose', { name: 'Anna', ev, previous: 'Plum Koala' }),
  clipReminder: () =>
    templates.clipReminder(`${env.APP_URL}/clips`, {
      name: 'Anna',
      ev,
      day: t,
      days: week.map((day, i) => ({ day, state: i < 2 ? 'done' : i === 2 ? 'missed' : i === 3 ? 'today' : 'later' })),
    }),
  rsvpCheck: () => templates.rsvpCheck(`${env.APP_URL}/rsvp?check=1`, { name: 'Anna', ev }),
  eventChanged: () =>
    templates.eventChanged(`${env.APP_URL}/party`, {
      name: 'Anna',
      ev,
      changes: [
        { label: 'Starts', from: '19:00', to: '20:00' },
        { label: 'Address', from: '', to: 'Updated: see it on the site' },
      ],
    }),
  hostDropout: () => templates.hostDropout(`${env.APP_URL}/admin`, 'Anna K.', true, { inDraw: 14, out: 2, clipsToday: 9 }),
} as const;
