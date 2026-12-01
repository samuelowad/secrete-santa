import nodemailer, { type Transporter } from 'nodemailer';
import { Resend } from 'resend';
import { env } from './env';

export type Mail = { subject: string; html: string; text: string };

let smtp: Transporter | null = null;
let resend: Resend | null = null;

export async function sendMail(to: string, original: Mail) {
  const mail = { ...original, text: original.text + TEXT_FOOTER };
  if (env.MAIL_DRIVER === 'console') {
    console.log(`\n[mail] to=${to}\nsubject: ${mail.subject}\n${mail.text}\n`);
    return;
  }
  if (env.MAIL_DRIVER === 'resend') {
    if (!env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set');
    resend ??= new Resend(env.RESEND_API_KEY);
    const { error } = await resend.emails.send({ from: env.MAIL_FROM, to, subject: mail.subject, html: mail.html, text: mail.text });
    if (error) throw new Error(`Resend: ${error.message}`);
    return;
  }
  smtp ??= nodemailer.createTransport(env.SMTP_URL ?? 'smtp://localhost:1025');
  await smtp.sendMail({ from: env.MAIL_FROM, to, subject: mail.subject, html: mail.html, text: mail.text });
}

/** Sends to many people without one failure stopping the rest. Returns how many went out. */
export async function sendMany(items: { to: string; mail: Mail }[]) {
  let ok = 0;
  for (const { to, mail } of items) {
    try {
      await sendMail(to, mail);
      ok++;
    } catch (e) {
      console.error(`[mail] failed for ${to}`, e);
    }
  }
  return ok;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const PETEZY_URL = 'https://getpetezy.com/?utm_source=secret-santa&utm_medium=email';
const TEXT_FOOTER = '\n\n--\nPowered by Petezy · https://getpetezy.com';

function layout(title: string, body: string, cta?: { label: string; url: string }) {
  const button = cta
    ? `<p style="margin:28px 0"><a href="${cta.url}" style="background:#D7263D;color:#fff;text-decoration:none;font-weight:600;padding:14px 26px;border-radius:999px;display:inline-block">${esc(cta.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#F3F8FC;font-family:Poppins,Helvetica,Arial,sans-serif;color:#1B2430">
  <div style="max-width:520px;margin:0 auto;padding:32px 20px">
    <div style="background:#123F2C;border-radius:24px 24px 0 0;padding:22px 24px;color:#fff;font-size:22px;font-family:Georgia,serif">Secret Santa</div>
    <div style="background:#fff;border-radius:0 0 24px 24px;padding:24px">
      <h1 style="font-family:Georgia,serif;font-size:26px;margin:0 0 12px">${esc(title)}</h1>
      ${body}
      ${button}
      <p style="font-size:12px;color:#4E5D6C;margin-top:24px">Keep it secret. Don’t forward this email.</p>
    </div>
    <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:22px auto 0">
      <tr>
        <td style="font-size:12px;color:#4E5D6C;padding-right:10px;vertical-align:middle">Powered by</td>
        <td style="vertical-align:middle">
          <a href="${PETEZY_URL}" style="text-decoration:none">
            <img src="${env.APP_URL}/petezy-lockup.png" width="106" height="28" alt="Petezy" style="display:block;border:0;height:28px;width:106px">
          </a>
        </td>
      </tr>
    </table>
    <p style="text-align:center;font-size:12px;margin:8px 0 0"><a href="${PETEZY_URL}" style="color:#4E5D6C;text-decoration:underline">getpetezy.com</a></p>
  </div></body></html>`;
}

const p = (s: string) => `<p style="font-size:15px;line-height:1.55;margin:0 0 10px">${s}</p>`;

export const templates = {
  magicLink: (url: string): Mail => ({
    subject: 'Your Secret Santa sign-in link',
    html: layout('Here’s your link', p('Tap the button to sign in. It works once and expires in 15 minutes.'), { label: 'Sign in', url }),
    text: `Sign in to Secret Santa: ${url}\nThe link works once and expires in 15 minutes.`,
  }),
  targetReady: (url: string, codename: string): Mail => ({
    subject: 'Your Secret Santa target is ready',
    html: layout('The draw is done', p(`You’re buying for <b>${esc(codename)}</b>. Open the site for their hints.`) + p('Film your first clip today.'), { label: 'See my target', url }),
    text: `The draw is done. You're buying for ${codename}. Open ${url} for their hints and film your first clip today.`,
  }),
  newTarget: (url: string, codename: string, reason: 'dropout' | 'joined' = 'dropout'): Mail => ({
    subject: 'Change of plan: you have a new target',
    html: layout(
      'You have a new target',
      p(reason === 'dropout' ? 'Someone had to drop out, so your gift goes to someone else now.' : 'Someone joined late, so the draw was adjusted and your gift goes to someone else now.') +
        p(`Your new target is <b>${esc(codename)}</b>. Sorry for the switch. If you already bought something, it can still work: check their hints.`),
      { label: 'See their hints', url },
    ),
    text: `${reason === 'dropout' ? 'Someone dropped out' : 'Someone joined late'}, so you have a new target: ${codename}. See their hints at ${url}`,
  }),
  codenameChanged: (url: string, codename: string): Mail => ({
    subject: 'Your target has a new codename',
    html: layout('Same person, new codename', p(`The host changed your target’s codename. They’re now <b>${esc(codename)}</b>.`) + p('Label the gift with the new name. Nothing else changes.'), { label: 'See my target', url }),
    text: `Same person, new codename: your target is now ${codename}. Label the gift with the new name. ${url}`,
  }),
  clipReminder: (url: string, dayLabel: string): Mail => ({
    subject: 'Your clip for today is missing',
    html: layout('Quick, film today’s clip', p(`We don’t have your clip for ${esc(dayLabel)} yet. Up to 20 seconds, face the camera.`), { label: 'Upload it', url }),
    text: `We don't have your clip for ${dayLabel} yet. Upload it at ${url}`,
  }),
  rsvpCheck: (url: string, partyLabel: string): Mail => ({
    subject: 'Still coming on ' + partyLabel + '?',
    html: layout('Still coming?', p(`The host is checking numbers for ${esc(partyLabel)}. One tap, done.`), { label: 'Answer', url }),
    text: `Still coming on ${partyLabel}? Answer at ${url}`,
  }),
  eventChanged: (url: string): Mail => ({
    subject: 'Party details updated',
    html: layout('Party details changed', p('The host updated the party details. Have a look so you don’t miss anything.'), { label: 'See details', url }),
    text: `The party details changed. See ${url}`,
  }),
  hostDropout: (url: string, name: string, rerouted: boolean): Mail => ({
    subject: `${name} can’t make it`,
    html: layout(`${name} switched to “can’t make it”`, p(rerouted ? 'Their gift has been rerouted automatically and the affected Santa has been emailed.' : 'They were not in the draw, so nothing else changed.'), { label: 'Open the console', url }),
    text: `${name} can't make it. ${rerouted ? 'Their gift was rerouted automatically.' : ''} ${url}`,
  }),
};
