import { env } from './env';
import { templates } from './mail';

/** Sample data for every email, so each one can be previewed without sending anything. */
export const SAMPLES = {
  magicLink: () => templates.magicLink(`${env.APP_URL}/auth/confirm?token=preview`),
  targetReady: () => templates.targetReady(`${env.APP_URL}/target`, 'Plum Koala'),
  newTarget: () => templates.newTarget(`${env.APP_URL}/target`, 'Cocoa Yak'),
  codenameChanged: () => templates.codenameChanged(`${env.APP_URL}/target`, 'Velvet Moose'),
  clipReminder: () => templates.clipReminder(`${env.APP_URL}/clips`, 'Sun 13 Dec'),
  rsvpCheck: () => templates.rsvpCheck(`${env.APP_URL}/rsvp?check=1`, 'Sat 19 Dec'),
  eventChanged: () => templates.eventChanged(`${env.APP_URL}/party`),
  hostDropout: () => templates.hostDropout(`${env.APP_URL}/admin`, 'Anna K.', true),
} as const;
