import nodemailer, { type Transporter } from 'nodemailer';
import { Resend } from 'resend';
import type { Event } from '@/db/schema';
import { env } from './env';
import { dateInTz, now, shortDay } from './time';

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

export type SendReport = { sent: number; failed: number; errors: string[] };

/** Sends to many people without one failure stopping the rest, and says what went wrong. */
export async function sendManyReport(items: { to: string; mail: Mail }[]): Promise<SendReport> {
  const report: SendReport = { sent: 0, failed: 0, errors: [] };
  for (const [i, { to, mail }] of items.entries()) {
    // Resend allows about 2 requests a second; sending 18 back to back gets most of them rejected.
    if (i && env.MAIL_DRIVER === 'resend') await new Promise((r) => setTimeout(r, 600));
    try {
      await sendMail(to, mail);
      report.sent++;
    } catch (e) {
      report.failed++;
      const msg = e instanceof Error ? e.message : String(e);
      if (!report.errors.includes(msg) && report.errors.length < 3) report.errors.push(msg);
      console.error(`[mail] failed for ${to}`, e);
    }
  }
  return report;
}

/** Same, returning just how many went out. */
export async function sendMany(items: { to: string; mail: Mail }[]) {
  return (await sendManyReport(items)).sent;
}

/** Why emails can't go out in production, before trying (shown in the host console). */
export function mailProblem(): string | null {
  if (env.MAIL_DRIVER === 'console') return 'MAIL_DRIVER is "console": emails are only printed in the server log, never sent.';
  if (process.env.NODE_ENV === 'production' && env.MAIL_DRIVER === 'smtp' && !env.SMTP_URL)
    return 'MAIL_DRIVER is "smtp" with no SMTP_URL, so nothing can be sent. Set MAIL_DRIVER=resend and RESEND_API_KEY in Vercel.';
  if (env.MAIL_DRIVER === 'resend' && !env.RESEND_API_KEY) return 'MAIL_DRIVER is "resend" but RESEND_API_KEY is missing.';
  if (/@example\.com/i.test(env.MAIL_FROM)) return 'MAIL_FROM is still the example address. Set it to your verified Resend sender, e.g. Secret Santa <santa@getpetezy.com>.';
  return null;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const PETEZY_URL = 'https://getpetezy.com/?utm_source=secret-santa&utm_medium=email';
const TEXT_FOOTER = '\n\n--\nPowered by Petezy · https://getpetezy.com';

// ---------- Sign-in email: an admission ticket ----------
// Images live in /public/email (rendered from the design canvas at 2x). Fonts fall back to Georgia/Helvetica
// where the inbox can't load web fonts.

export type SignInDetails = {
  /** First name, when we know it (people who already signed up). */
  name?: string;
  expiresAt: Date;
  tz: string;
  /** "iPhone · Budapest", or "The host" for a link the host resent. */
  requestedFrom?: string;
  /** "SAT 19 DEC" */
  partyLabel?: string;
};

const SERIF = "Fraunces,Georgia,'Times New Roman',serif";
const SANS = 'Poppins,Helvetica,Arial,sans-serif';
const asset = (f: string) => `${env.APP_URL}/email/${f}`;

function clock(d: Date, tz: string) {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(d);
}

function signInTicket(url: string, d: SignInDetails) {
  const stub: [string, string][] = [
    ['Works', 'Once'],
    ['Expires', clock(d.expiresAt, d.tz)],
    ...(d.requestedFrom ? ([['Asked from', d.requestedFrom]] as [string, string][]) : []),
  ];
  const stubCells = stub
    .map(
      ([k, v], i) => `<td valign="top" style="padding:0 12px;${i ? 'border-left:1px dashed #D9C9A8;' : ''}">
        <div style="font-family:${SANS};font-size:10px;font-weight:600;letter-spacing:2px;text-transform:uppercase;color:#8A6A3B">${esc(k)}</div>
        <div class="stub-v" style="font-family:${SERIF};font-size:17px;font-weight:700;line-height:1.2;color:#1B2430;padding-top:3px">${esc(v)}</div>
      </td>`,
    )
    .join('');
  const hello = d.name ? `Hey ${esc(d.name)}, tap` : 'Tap';

  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>Your key to the party</title>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;1,9..144,600&amp;family=Poppins:wght@400;600&amp;family=Pacifico&amp;display=swap" rel="stylesheet">
<style>
  @media (max-width:480px){
    .wrap{padding:0!important}
    .shell{border-radius:0!important}
    .pad{padding-left:18px!important;padding-right:18px!important}
    .tpad{padding-left:20px!important;padding-right:20px!important}
    .h1{font-size:28px!important}
    .stub-v{font-size:15px!important}
  }
</style>
<style>${MOTION}</style>
</head>
<body style="margin:0;padding:0;background:#E6EEF4">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Tap to sign in. Works once, until ${clock(d.expiresAt, d.tz)}.&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E6EEF4"><tr><td class="wrap" align="center" style="padding:24px 12px">

<table role="presentation" class="shell snowfall" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background-color:#123F2C;background-image:url('${asset('snow.png')}');background-size:600px auto;background-repeat:repeat;border-radius:28px;overflow:hidden">
  <tr><td style="line-height:0;font-size:0"><img src="${asset('lights.gif')}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
  <tr><td class="pad" style="padding:10px 32px 22px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td valign="middle"><img src="${asset('wordmark.png')}" width="156" height="32" alt="Secret Santa" style="display:block;border:0;color:#FFFFFF;font-family:${SERIF};font-size:24px"></td>
      <td valign="middle" align="right"><span style="display:inline-block;background:#1E4D38;border-radius:999px;padding:6px 12px;font-family:${SANS};font-size:12px;font-weight:600;color:#CFE5D8"><img src="${asset('icon-lock.png')}" width="14" height="14" alt="" style="display:inline-block;vertical-align:-2px;border:0;margin-right:6px">Sign-in</span></td>
    </tr></table>
  </td></tr>

  <tr><td class="pad" style="padding:0 32px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFDF8;border-radius:24px;box-shadow:0 20px 40px rgba(0,0,0,0.28)">
      <tr><td class="tpad" style="padding:26px 32px 0">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:2.2px;color:#D7263D">ADMIT ONE</td>
          ${d.partyLabel ? `<td align="right" style="font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:1.4px;color:#8A6A3B">${esc(d.partyLabel)}</td>` : ''}
        </tr></table>
      </td></tr>
      <tr><td align="center" style="padding:18px 0 10px"><img class="bob" src="${asset('mascot-key.png')}" width="150" height="126" alt="" style="display:block;border:0"></td></tr>
      <tr><td class="tpad h1" align="center" style="padding:8px 32px 0;font-family:${SERIF};font-size:34px;font-weight:700;line-height:1.1;color:#1B2430">Your key to <i style="font-weight:600;color:#D7263D">the party</i></td></tr>
      <tr><td class="tpad" align="center" style="padding:14px 32px 0;font-family:${SANS};font-size:15px;line-height:1.6;color:#4E5D6C">${hello} the button and you’re in. No password, no code.</td></tr>
      <tr><td class="tpad" style="padding:24px 32px 28px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td align="center" bgcolor="#D7263D" style="border-radius:18px;box-shadow:0 10px 22px rgba(215,38,61,0.28)">
            <a href="${url}" style="display:block;padding:18px 20px;font-family:${SANS};font-size:17px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:18px">Sign me in</a>
          </td>
        </tr></table>
      </td></tr>
      <tr><td style="line-height:0;font-size:0"><img src="${asset('perforation.png')}" width="536" alt="" style="display:block;width:100%;height:auto;border:0"></td></tr>
      <tr><td style="padding:10px 8px 22px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${stubCells}</tr></table>
      </td></tr>
    </table>
  </td></tr>

  <tr><td class="pad" align="center" style="padding:22px 32px 30px;font-family:${SANS}">
    <div style="font-size:13px;line-height:1.6;color:#CFE5D8">Didn’t ask for this? Ignore it. Nobody gets in without this exact link.</div>
    <div style="font-size:12px;line-height:1.6;color:#9FC2AF;padding-top:10px">Button not working? Paste this into your browser:</div>
    <div style="font-size:12px;line-height:1.5;padding-top:2px;word-break:break-all"><a href="${url}" style="color:#F4B63F;text-decoration:underline">${esc(url)}</a></div>
  </td></tr>
</table>

<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:18px auto 0">
  <tr>
    <td style="padding-right:10px;vertical-align:middle"><img src="${asset('paws.png')}" width="60" height="11" alt="" style="display:block;border:0"></td>
    <td style="font-family:${SANS};font-size:12px;color:#4E5D6C;padding-right:8px;vertical-align:middle">Brought to you by</td>
    <td style="vertical-align:middle"><a href="${PETEZY_URL}" style="text-decoration:none"><img src="${env.APP_URL}/petezy-lockup.png" width="76" height="20" alt="Petezy" style="display:block;border:0;width:76px;height:20px"></a></td>
  </tr>
</table>

</td></tr></table>
</body></html>`;
}


// ---------- Emails v2: shared pieces ----------
// Built to match the "Emails v2" page of the design canvas. Three looks: "moment" (dark, full-bleed, big mascot),
// "nudge" (pine header, mascot breaking into a cream card), "utility" (plain white, action first).
// Tables + inline styles so Gmail, Outlook and Apple Mail agree. What CSS can't do in an inbox (the mascot
// overlapping the header, the candy stripe, blinking lights) is baked into images in /public/email.

/**
 * Motion for inboxes that play CSS animation (Apple Mail on iPhone/Mac, Samsung Mail, Thunderbird).
 * Gmail and Outlook ignore it and show everything still. Kept in its own <style> block so a client
 * that throws this block away still keeps the layout one.
 */
const MOTION = `
  @keyframes ss-swing{0%,100%{transform:perspective(700px) rotateZ(-3deg) rotateY(-10deg)}50%{transform:perspective(700px) rotateZ(3deg) rotateY(10deg)}}
  @keyframes ss-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
  @keyframes ss-snow{from{background-position:0 0}to{background-position:40px 400px}}
  @keyframes ss-nudge{0%,86%,100%{transform:rotateY(0)}90%{transform:rotateY(-14deg)}95%{transform:rotateY(8deg)}}
  .swing{transform-origin:50% 0;animation:ss-swing 4.5s ease-in-out infinite}
  .bob{animation:ss-bob 4.2s ease-in-out infinite}
  .snowfall{animation:ss-snow 16s linear infinite}
  /* Tap to flip: a hidden checkbox + label. Every rule needs :checked, so a client that can't do it
     never sees the face-down side and just shows the codename. */
  .flipbox:not(:checked) + .flipwrap .flipcard,.flipbox:checked + .flipwrap .flipcard{position:relative;-webkit-perspective:900px;perspective:900px;cursor:pointer}
  .flipbox:not(:checked) + .flipwrap .front,.flipbox:checked + .flipwrap .front{display:block!important;max-height:none!important;overflow:visible!important;position:absolute;top:0;left:0;right:0;bottom:0;-webkit-backface-visibility:hidden;backface-visibility:hidden;transition:transform .9s cubic-bezier(.3,1.35,.5,1)}
  .flipbox:not(:checked) + .flipwrap .back,.flipbox:checked + .flipwrap .back{-webkit-backface-visibility:hidden;backface-visibility:hidden;transition:transform .9s cubic-bezier(.3,1.35,.5,1)}
  .flipbox:not(:checked) + .flipwrap .front{transform:rotateY(0);animation:ss-nudge 3.5s ease-in-out 1.5s infinite}
  .flipbox:not(:checked) + .flipwrap .back{transform:rotateY(180deg)}
  .flipbox:checked + .flipwrap .front{transform:rotateY(-180deg)}
  .flipbox:checked + .flipwrap .back{transform:rotateY(0)}
  @media (prefers-reduced-motion:reduce){.swing,.bob,.snowfall,.flipbox + .flipwrap .front{animation:none!important}}
`;

/**
 * Dark mode for the reminder ("nudge") emails, matching the dark clip reminder on the canvas.
 * Apple Mail and Outlook.com honour it; the Gmail app recolours on its own and ignores this.
 */
const DARK = `
  @media (prefers-color-scheme:dark){
    .bodybg{background:#11161A!important}
    .ncard{background:#0B1F16!important}
    .lt{display:none!important}
    .dk{display:block!important;max-height:none!important;overflow:visible!important}
    .c-ink{color:#F2F5F7!important}
    .c-ink2{color:#E8EEF2!important}
    .c-acc{color:#EF4A5C!important}
    .c-muted{color:#A9BCC9!important}
    .c-kick{color:#F4B63F!important}
    .c-foot{color:#9DB0BE!important}
    .c-week{background:#16231C!important;box-shadow:none!important}
    .c-dot-later{background:#1E2A24!important}
    .c-dot-missed{background:#1E2A24!important;border-color:#6E8291!important}
    .c-dot-today{background:#3A1218!important;border-color:#EF4A5C!important}
    .c-day{color:#9DB0BE!important}
    .c-day-today{color:#EF4A5C!important}
    .c-soft{background:#2B2616!important}
    .c-tile{background:#16231C!important}
    .c-tile-k{color:#9DB0BE!important}
    .c-tile-v{color:#FFFFFF!important}
    .c-line{border-color:#1E2A24!important}
    .c-ghost{background:#16231C!important;border-color:#2E3B35!important}
    .c-ghost a{color:#F2F5F7!important}
  }
`;

/** Dark-mode hook for a light-theme colour (empty for colours used on pine, which stay as they are). */
const cls = (color: string) => ({ '#1B2430': 'c-ink', '#4E5D6C': 'c-muted', '#8A6A3B': 'c-kick', '#D7263D': 'c-acc' })[color] ?? '';

/** What every email needs to know about the event. */
export type EmailEvent = Pick<Event, 'partyDate' | 'timezone' | 'budgetHuf' | 'giftDeadline'>;
export type Who = { name?: string | null; ev: EmailEvent };
type Pose = 'shh' | 'detective' | 'camera' | 'clipboard' | 'pin' | 'party';

const PINE = '#123F2C';
const PINE_D = '#0F3424';
const PINE_TILE = '#254E3C'; // white at 8% over pine
const RED = '#D7263D';
const GOLD = '#F4B63F';
const INK = '#1B2430';
const MUTED = '#4E5D6C';
const MINT = '#CFE5D8';
const PAPER = '#FFFDF8';
const ICE = '#F3F8FC';
const TAN = '#8A6A3B';

export const firstName = (name?: string | null) => name?.trim().split(/\s+/)[0] || undefined;
const huf = (n: number) => `${n.toLocaleString('en-US')} HUF`;

/** "DEC / 14 / 5 sleeps", tilted like a page torn off an advent calendar. */
function calendar(ev: EmailEvent) {
  const t = dateInTz(now(), ev.timezone);
  const sleeps = Math.round((Date.parse(ev.partyDate + 'T12:00:00Z') - Date.parse(t + 'T12:00:00Z')) / 86400000);
  const sub = sleeps > 1 ? `${sleeps} sleeps` : sleeps === 1 ? '1 sleep' : sleeps === 0 ? 'tonight!' : 'the day after';
  const month = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(new Date(t + 'T12:00:00Z')).toUpperCase();
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="76" style="width:76px;background:${PAPER};border-radius:14px;box-shadow:0 8px 18px rgba(0,0,0,0.25);transform:rotate(4deg)">
    <tr><td align="center" style="background:${RED};border-radius:14px 14px 0 0;padding:4px 0 3px;font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:2.2px;color:#FFFFFF">${month}</td></tr>
    <tr><td align="center" style="padding:6px 0 0;font-family:${SERIF};font-size:34px;font-weight:700;line-height:1;color:${PINE}">${Number(t.slice(8))}</td></tr>
    <tr><td align="center" style="padding:2px 4px 8px;font-family:${SANS};font-size:11px;font-weight:600;color:${TAN}">${sub}</td></tr>
  </table>`;
}

function head(title: string, preheader: string, dark = false) {
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="${dark ? 'light dark' : 'light only'}"><meta name="supported-color-schemes" content="${dark ? 'light dark' : 'light'}">
<title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;1,9..144,600&amp;family=Poppins:wght@400;600&amp;family=Pacifico&amp;display=swap" rel="stylesheet">
<style>
  .mob{display:none;max-height:0;overflow:hidden;mso-hide:all}
  @media (max-width:480px){
    .wrap{padding:0!important}
    .shell{border-radius:0!important}
    .pad{padding-left:20px!important;padding-right:20px!important}
    .h1{font-size:28px!important}
    .fact{font-size:15px!important}
    .stack{display:block!important;width:100%!important;text-align:center!important}
    .desk{display:none!important}
    .mob{display:block!important;max-height:none!important;overflow:visible!important}
    .dot{width:30px!important;height:30px!important;line-height:30px!important}
    .dot img{width:14px!important;height:14px!important}
  }
</style>
<style>${MOTION}${dark ? DARK : ''}</style>
</head>
<body class="bodybg" style="margin:0;padding:0;background:#E6EEF4">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" class="bodybg" width="100%" cellpadding="0" cellspacing="0" style="background:#E6EEF4"><tr><td class="wrap" align="center" style="padding:24px 12px">`;
}

const close = `</td></tr></table></body></html>`;

/** Guest emails: keep-it-secret line, paw trail, sponsor pill. */
function foot() {
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:22px auto 0">
  <tr><td align="center" class="c-foot" style="font-family:${SANS};font-size:12px;color:${MUTED};padding-bottom:10px">Keep it secret. Don’t forward this email.</td></tr>
  <tr><td align="center" style="padding-bottom:10px"><img src="${asset('paws.png')}" width="120" height="22" alt="" style="display:block;border:0"></td></tr>
  <tr><td align="center">
    <table role="presentation" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border:1px solid #D6E4EE;border-radius:999px"><tr>
      <td style="padding:8px 8px 8px 16px;font-family:${SANS};font-size:12px;color:${MUTED};vertical-align:middle">Secret Santa is brought to you by</td>
      <td style="padding:8px 16px 8px 0;vertical-align:middle"><a href="${PETEZY_URL}" style="text-decoration:none"><img src="${env.APP_URL}/petezy-lockup.png" width="83" height="22" alt="Petezy" style="display:block;border:0;width:83px;height:22px"></a></td>
    </tr></table>
  </td></tr>
</table>
${close}`;
}

/** Blinking lights + wordmark + calendar page: the top of moments and nudges. */
function header(ev: EmailEvent) {
  return `<tr><td style="line-height:0;font-size:0"><img src="${asset('lights.gif')}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0"></td></tr>
  <tr><td class="pad" style="padding:12px 32px 0">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td valign="top" style="padding-top:4px"><img src="${asset('wordmark.png')}" width="156" height="32" alt="Secret Santa" style="display:block;border:0;color:#FFFFFF;font-family:${SERIF};font-size:24px"></td>
      <td valign="top" align="right">${calendar(ev)}</td>
    </tr></table>
  </td></tr>`;
}

/** Snow over pine: a transparent tile behind the content (inboxes that drop it just show pine). */
const snowBg = () => `background-color:${PINE};background-image:url('${asset('snow.png')}');background-size:600px auto;background-repeat:repeat`;

/** Rows inside a content column. */
const row = (html: string, pad = '0 0 18px', align = 'center') => `<tr><td align="${align}" style="padding:${pad}">${html}</td></tr>`;
const kicker = (t: string, color = TAN) => `<span class="${cls(color)}" style="font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:2.2px;text-transform:uppercase;color:${color}">${esc(t)}</span>`;
const hello = (name: string | undefined, color: string) => (name ? `<span class="${cls(color)}" style="font-family:${SANS};font-size:15px;color:${color}">Hey ${esc(name)},</span>` : '');
/** `accent` is already-escaped HTML, shown in italics. */
const h1 = (lead: string, accent: string, color: string, accentColor: string, size = 34) =>
  `<div class="h1 ${cls(color)}" style="font-family:${SERIF};font-size:${size}px;font-weight:700;line-height:1.08;letter-spacing:-0.3px;color:${color}">${lead}${accent ? ` <i class="${cls(accentColor)}" style="font-weight:600;color:${accentColor}">${accent}</i>` : ''}</div>`;
const para = (t: string, color: string, size = 15) => `<div class="${color === INK ? 'c-ink2' : cls(color)}" style="font-family:${SANS};font-size:${size}px;line-height:1.6;color:${color}">${t}</div>`;
const signoff = (color: string) => `<div class="${cls(color)}" style="font-family:${SERIF};font-style:italic;font-weight:600;font-size:18px;color:${color}">— The Elves</div>`;

function button(label: string, url: string, bg = RED, fg = '#FFFFFF', shadow = 'rgba(215,38,61,0.28)') {
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr>
    <td align="center" bgcolor="${bg}" style="border-radius:999px;box-shadow:0 10px 22px ${shadow}">
      <a href="${url}" style="display:inline-block;padding:16px 34px;font-family:${SANS};font-size:16px;font-weight:600;color:${fg};text-decoration:none;border-radius:999px">${esc(label)}</a>
    </td></tr></table>`;
}

function facts(items: [string, string][], dark: boolean) {
  const cells = items
    .map(
      ([k, v], i) => `<td width="${Math.floor(100 / items.length)}%" align="center" style="padding:0 ${i < items.length - 1 ? 5 : 0}px 0 ${i ? 5 : 0}px">
        <table role="presentation" class="${dark ? '' : 'c-tile'}" width="100%" cellpadding="0" cellspacing="0" style="background:${dark ? PINE_TILE : ICE};border-radius:18px"><tr><td align="center" style="padding:14px 6px">
          <div class="${dark ? '' : 'c-tile-k'}" style="font-family:${SANS};font-size:11px;color:${dark ? MINT : MUTED}">${esc(k)}</div>
          <div class="fact ${dark ? '' : 'c-tile-v'}" style="font-family:${SERIF};font-size:18px;font-weight:700;color:${dark ? '#FFFFFF' : INK};padding-top:4px;white-space:nowrap">${esc(v)}</div>
        </td></tr></table>
      </td>`,
    )
    .join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table>`;
}

/** The gift tag card: candy-stripe top, punched hole. `struck` = the old one, crossed out. */
function tagCard(codename: string, size: number, struck = false) {
  const pad = size >= 34 ? '0 40px 22px' : '0 26px 16px';
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="background:${PAPER};border:1.5px solid ${GOLD};border-radius:24px;overflow:hidden;box-shadow:0 18px 36px rgba(18,63,44,0.16)">
        <tr><td height="10" bgcolor="${RED}" style="height:10px;line-height:10px;font-size:0;background-color:${RED};background-image:url('${asset('stripe.png')}');background-size:40px 10px;background-repeat:repeat-x">&nbsp;</td></tr>
        <tr><td align="center" style="padding:${pad}">
          <div style="width:12px;height:12px;border-radius:50%;background:${ICE};border:2px solid #E8D8B8;margin:6px auto 8px;font-size:0;line-height:0">&nbsp;</div>
          <div style="font-family:${SANS};font-size:10px;font-weight:600;letter-spacing:2.4px;color:${TAN}">CODENAME</div>
          <div style="font-family:${SERIF};font-size:${size}px;font-weight:700;line-height:1.1;color:${PINE};padding-top:8px;white-space:nowrap;${struck ? `text-decoration:line-through;text-decoration-color:${RED};` : ''}">${esc(codename)}</div>
        </td></tr>
      </table>`;
}

const tagString = `<tr><td align="center" style="line-height:0;font-size:0"><img src="${asset('tag-string.png')}" width="24" height="26" alt="" style="display:block;border:0;margin:0 auto"></td></tr>`;

/** The tag hanging from its string; swings in inboxes that play CSS animation. */
function tag(codename: string, size: number, struck = false) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" class="${struck ? '' : 'swing'}" style="${struck ? 'opacity:.55;' : ''}">
    ${tagString}
    <tr><td>${tagCard(codename, size, struck)}</td></tr>
  </table>`;
}

/**
 * The draw email's tag: arrives face down ("Tap to flip") and turns over in 3D when tapped, in Apple Mail.
 * Everywhere else the face-down side never appears and the codename is simply there.
 */
function flipTag(codename: string, size: number) {
  const front = `<div class="front" style="display:none;max-height:0;overflow:hidden;mso-hide:all">
    <table role="presentation" width="100%" height="100%" cellpadding="0" cellspacing="0" style="width:100%;height:100%;background:${RED};border:1.5px solid ${GOLD};border-radius:24px;overflow:hidden;box-shadow:0 18px 36px rgba(0,0,0,0.25)">
      <tr><td height="10" style="height:10px;line-height:10px;font-size:0;background-color:${GOLD}">&nbsp;</td></tr>
      <tr><td align="center" valign="middle" style="padding:0 20px 14px">
        <div style="width:12px;height:12px;border-radius:50%;background:${PINE};border:2px solid ${GOLD};margin:6px auto 8px;font-size:0;line-height:0">&nbsp;</div>
        <div style="font-family:${SANS};font-size:10px;font-weight:600;letter-spacing:2.4px;color:#FFD9DE">TOP SECRET</div>
        <div style="font-family:${SERIF};font-style:italic;font-size:30px;font-weight:600;line-height:1.1;color:#FFFFFF;padding-top:6px">Tap to flip</div>
      </td></tr>
    </table>
  </div>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center" class="swing">
    ${tagString}
    <tr><td>
      <!--[if !mso]><!--><input type="checkbox" id="ss-flip" class="flipbox" style="display:none!important;visibility:hidden;max-height:0;mso-hide:all"><!--<![endif]-->
      <div class="flipwrap"><label for="ss-flip" style="display:block">
        <div class="flipcard">${front}<div class="back">${tagCard(codename, size)}</div></div>
      </label></div>
    </td></tr>
  </table>`;
}

/** Old tag → new tag side by side; stacked with a down arrow on a phone. */
function swap(previous: string | undefined, next: string) {
  if (!previous) return tag(next, 34);
  return `<table role="presentation" cellpadding="0" cellspacing="0" align="center"><tr>
    <td class="stack" valign="top" align="center">${tag(previous, 26, true)}</td>
    <td class="stack" valign="middle" align="center" style="padding:26px 14px 0;font-family:${SANS};font-size:26px;line-height:1;color:${RED}"><span class="desk">→</span><div class="mob">↓</div></td>
    <td class="stack" valign="top" align="center">${tag(next, 26)}</td>
  </tr></table>`;
}

function moment(o: { title: string; pre: string; ev: EmailEvent; pose: Pose; rows: string }) {
  return `${head(o.title, o.pre)}
<table role="presentation" class="shell snowfall" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;${snowBg()};border-radius:28px;overflow:hidden;box-shadow:0 24px 48px rgba(18,63,44,0.22)">
  ${header(o.ev)}
  <tr><td style="padding:0 0 4px"><img class="bob" src="${asset(`mascot-${o.pose}.png`)}" width="230" height="219" alt="" style="display:block;border:0;margin:0 auto"></td></tr>
  <tr><td class="pad" style="padding:0 44px 44px;background-image:linear-gradient(180deg,rgba(18,63,44,0),${PINE_D})"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${o.rows}</table></td></tr>
</table>
${foot()}`;
}

function nudge(o: { title: string; pre: string; ev: EmailEvent; pose: Pose; rows: string }) {
  return `${head(o.title, o.pre, true)}
<table role="presentation" class="shell snowfall" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;${snowBg()};border-radius:28px;overflow:hidden;box-shadow:0 24px 48px rgba(18,63,44,0.12)">
  ${header(o.ev)}
  <tr><td style="line-height:0;font-size:0;padding-top:2px"><img class="lt" src="${asset(`seam-${o.pose}.png`)}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0"><!--[if !mso]><!--><div class="dk" style="display:none;max-height:0;overflow:hidden;mso-hide:all"><img src="${asset(`seam-dark-${o.pose}.png`)}" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0"></div><!--<![endif]--></td></tr>
  <tr><td class="pad ncard" bgcolor="${PAPER}" style="background:${PAPER};padding:12px 44px 40px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${o.rows}</table></td></tr>
</table>
${foot()}`;
}

function utility(o: { title: string; pre: string; rows: string }) {
  return `${head(o.title, o.pre)}
<table role="presentation" class="shell" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border-top:6px solid ${RED};border-radius:24px">
  <tr><td class="pad" style="padding:32px 40px 36px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr><td style="padding-bottom:18px;font-family:Pacifico,${SERIF};font-size:20px;color:#1E6B47">Secret Santa</td></tr>
    ${o.rows}
  </table></td></tr>
</table>
<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:18px auto 0"><tr>
  <td style="font-family:${SANS};font-size:12px;color:${MUTED};padding-right:8px;vertical-align:middle">Brought to you by</td>
  <td style="vertical-align:middle"><a href="${PETEZY_URL}" style="text-decoration:none"><img src="${env.APP_URL}/petezy-lockup.png" width="76" height="20" alt="Petezy" style="display:block;border:0;width:76px;height:20px"></a></td>
</tr></table>
${close}`;
}

/** The clip week as dots: done ✓, missed (dashed), today (+), later (empty). */
export type ClipDay = { day: string; state: 'done' | 'missed' | 'today' | 'later' };
function clipWeek(days: ClipDay[]) {
  const cells = days
    .map(({ day, state }) => {
      const wd = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));
      const look =
        state === 'done'
          ? `background:#1E6B47`
          : state === 'today'
            ? `background:#FDE7EA;border:3px solid ${RED};width:34px;height:34px;line-height:34px`
            : state === 'missed'
              ? `background:${ICE};border:2px dashed #B9CAD6;width:36px;height:36px;line-height:36px`
              : `background:${ICE}`;
      const icon =
        state === 'done'
          ? `<img src="${asset('icon-check.png')}" width="18" height="18" alt="sent" style="display:inline-block;vertical-align:middle;border:0">`
          : state === 'today'
            ? `<img src="${asset('icon-plus.png')}" width="16" height="16" alt="today" style="display:inline-block;vertical-align:middle;border:0">`
            : '&nbsp;';
      return `<td align="center" valign="top" style="padding:0 2px">
        <div class="dot ${state === 'done' ? '' : `c-dot-${state}`}" style="width:40px;height:40px;line-height:40px;border-radius:50%;margin:0 auto;text-align:center;font-size:0;${look}">${icon}</div>
        <div class="${state === 'today' ? 'c-day-today' : 'c-day'}" style="font-family:${SANS};font-size:11px;line-height:1.3;padding-top:6px;white-space:nowrap;color:${state === 'today' ? RED : MUTED};font-weight:${state === 'today' ? 700 : 500}">${wd}<span class="desk">&nbsp;</span><br class="mob">${Number(day.slice(8))}</div>
      </td>`;
    })
    .join('');
  return `<table role="presentation" class="c-week" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:22px;box-shadow:0 1px 0 rgba(27,36,48,0.04),0 12px 26px rgba(18,63,44,0.08)"><tr><td style="padding:16px 10px">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table>
  </td></tr></table>`;
}

/** One line that makes the week feel like a streak to keep alive. */
function streak(days: ClipDay[], today: string) {
  const past = days.filter((d) => d.day < today);
  const left = days.filter((d) => d.day >= today).length;
  let run = 0;
  for (let i = past.length - 1; i >= 0 && past[i].state === 'done'; i--) run++;
  const last = past[past.length - 1];
  const wd = (d: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
  if (run >= 2) return { bold: `${run} days in a row.`, rest: 'Don’t break it now.', subject: `🔥 ${run} in a row. Keep it going?` };
  if (run === 1) return { bold: 'One down.', rest: 'Film today and it’s a streak.', subject: '🎥 Make it two in a row?' };
  if (!past.length) return { bold: 'Day 1.', rest: 'Start your streak today.', subject: '🎥 Lights, camera… you?' };
  if (last?.state === 'missed' && past.some((d) => d.state === 'done'))
    return { bold: `You missed ${wd(last.day)}.`, rest: 'Get back on camera today.', subject: '🎥 We missed you yesterday' };
  return { bold: 'No clips yet.', rest: `${left} ${left === 1 ? 'day' : 'days'} left to get into the film.`, subject: '🎥 Lights, camera… you?' };
}

/** "STARTS  19:00 → 20:00", one line per change. */
export type EventChange = { label: string; from: string; to: string };
function changeList(changes: EventChange[]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${changes
    .map(
      (c) => `<tr>
        <td width="84" valign="middle" class="c-kick c-line" style="width:84px;padding:14px 10px 14px 0;border-bottom:1px solid #E6EEF4;font-family:${SANS};font-size:12px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;color:${TAN};text-align:left">${esc(c.label)}</td>
        <td valign="middle" class="c-ink2 c-line" style="padding:14px 0;border-bottom:1px solid #E6EEF4;font-family:${SANS};font-size:15px;color:${INK};text-align:left">${
          c.from ? `<span class="c-muted" style="color:${MUTED};text-decoration:line-through">${esc(c.from)}</span> <span style="color:${RED};font-weight:700">→</span> ` : ''
        }<b class="c-soft" style="background:#FDF1D8;padding:3px 10px;border-radius:8px;font-weight:600">${esc(c.to || '—')}</b></td>
      </tr>`,
    )
    .join('')}</table>`;
}

/** Small icon card, as under the codename in "the draw is done". */
function iconCard(icon: string, title: string, body: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1A4A35;border:1px solid #2E5D49;border-radius:20px"><tr>
    <td width="44" valign="middle" style="padding:14px 0 14px 16px"><img src="${asset(icon)}" width="44" height="44" alt="" style="display:block;border:0"></td>
    <td valign="middle" style="padding:14px 16px 14px 14px;text-align:left">
      <div style="font-family:${SANS};font-size:14px;font-weight:600;color:#FFFFFF">${title}</div>
      <div style="font-family:${SANS};font-size:13px;line-height:1.5;color:${MINT};padding-top:2px">${body}</div>
    </td>
  </tr></table>`;
}

export const templates = {
  magicLink: (url: string, d: SignInDetails): Mail => ({
    subject: '🔑 Your key to the party',
    html: signInTicket(url, d),
    text: [
      d.name ? `Hey ${d.name},` : null,
      `Tap to sign in to Secret Santa: ${url}`,
      `Works once. Expires at ${clock(d.expiresAt, d.tz)}.${d.requestedFrom ? ` Asked from: ${d.requestedFrom}.` : ''}`,
      'Didn’t ask for this? Ignore it. Nobody gets in without this exact link.',
    ]
      .filter(Boolean)
      .join('\n\n'),
  }),

  targetReady: (url: string, codename: string, who: Who): Mail => {
    const name = firstName(who.name);
    const ev = who.ev;
    return {
      subject: '🎁 The draw is done',
      html: moment({
        title: 'The draw is done',
        pre: 'Your codename is inside. Don’t open this on the bus.',
        ev,
        pose: 'shh',
        rows:
          row(kicker('The draw is done', GOLD)) +
          (name ? row(hello(name, MINT)) : '') +
          row(h1('You’re buying for…', '', '#FFFFFF', GOLD, 32)) +
          row(flipTag(codename, 40), '0 0 22px') +
          row(para('That’s all you get: a codename and a few hints on the site. Their real name stays secret until party night.', MINT)) +
          row(facts([['Budget', huf(ev.budgetHuf)], ['Gift by', shortDay(ev.giftDeadline)], ['Party', shortDay(ev.partyDate)]], true), '0 0 22px') +
          row(button('See their hints', url, GOLD, INK, 'rgba(0,0,0,0.25)'), '0 0 22px') +
          row(signoff('#FFFFFF'), '4px 0 0'),
      }),
      text: `${name ? `Hey ${name},\n\n` : ''}The draw is done. You're buying for ${codename}.\nBudget ${huf(ev.budgetHuf)}, gift by ${shortDay(ev.giftDeadline)}, party ${shortDay(ev.partyDate)}.\nSee their hints: ${url}\n\nFilm your first clip today.\n\n— The Elves`,
    };
  },

  newTarget: (url: string, codename: string, reason: 'dropout' | 'joined', who: Who & { previous?: string | null }): Mail => {
    const name = firstName(who.name);
    const why = reason === 'dropout' ? 'Someone had to drop out, so the draw was patched up.' : 'Someone joined late, so the draw was adjusted.';
    return {
      subject: '🔎 Plot twist: you have a new target',
      html: nudge({
        title: 'Plot twist',
        pre: `${why} Your gift goes to someone else now.`,
        ev: who.ev,
        pose: 'detective',
        rows:
          row(kicker('Plot twist')) +
          (name ? row(hello(name, MUTED)) : '') +
          row(h1('Your gift has a', 'new home', INK, RED)) +
          row(para(`${why} Nobody else knows who you had.`, MUTED)) +
          row(swap(who.previous ?? undefined, codename), '0 0 20px') +
          row(
            `<table role="presentation" class="c-soft" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF4DC;border:1.5px solid ${GOLD};border-radius:18px"><tr><td align="center" style="padding:14px 18px">${para(`<b>Already bought something?</b> Check ${esc(codename)}’s hints first. A good gift often still works.`, INK, 14)}</td></tr></table>`,
          ) +
          row(button('See their hints', url)) +
          row(signoff(INK), '0'),
      }),
      text: `${name ? `Hey ${name},\n\n` : ''}${why} Your new target is ${codename}${who.previous ? ` (was ${who.previous})` : ''}.\nAlready bought something? Check their hints first: ${url}\n\n— The Elves`,
    };
  },

  codenameChanged: (url: string, codename: string, who: Who & { previous?: string | null }): Mail => {
    const name = firstName(who.name);
    return {
      subject: 'Same person, new name tag',
      html: nudge({
        title: 'Same person, new name tag',
        pre: 'Your target has a new codename. Label the gift with it.',
        ev: who.ev,
        pose: 'shh',
        rows:
          row(kicker('Small update')) +
          (name ? row(hello(name, MUTED)) : '') +
          row(h1('Same person,', 'new name tag', INK, RED)) +
          row(para('The host renamed your target’s codename. Same person, so your gift plan doesn’t change.', MUTED)) +
          row(swap(who.previous ?? undefined, codename), '0 0 20px') +
          row(para('<b>Write the new name on the gift tag.</b> That’s how the host matches gifts on the night.', INK, 14)) +
          row(button('See my target', url)) +
          row(signoff(INK), '0'),
      }),
      text: `${name ? `Hey ${name},\n\n` : ''}Same person, new codename: your target is now ${codename}${who.previous ? ` (was ${who.previous})` : ''}. Write the new name on the gift tag.\n${url}\n\n— The Elves`,
    };
  },

  clipReminder: (url: string, who: Who & { day: string; days: ClipDay[] }): Mail => {
    const name = firstName(who.name);
    const idx = who.days.findIndex((d) => d.day === who.day) + 1;
    const label = idx > 0 ? `Day ${idx} of ${who.days.length}` : shortDay(who.day);
    const st = streak(who.days, who.day);
    return {
      subject: st.subject,
      html: nudge({
        title: 'Lights, camera… you?',
        pre: `${st.bold} ${st.rest}`,
        ev: who.ev,
        pose: 'camera',
        rows:
          row(kicker(label)) +
          (name ? row(hello(name, MUTED)) : '') +
          row(h1('Lights, camera…', 'you?', INK, RED)) +
          row(para('Today’s clip is still missing. Up to 20 seconds, face the camera, say anything. It ends up in the party film.', MUTED)) +
          (who.days.length ? row(clipWeek(who.days), '0 0 14px') : '') +
          row(
            `<table role="presentation" class="c-soft" cellpadding="0" cellspacing="0" align="center" style="background:#FDF1D8;border-radius:999px"><tr><td class="c-ink2" style="padding:9px 18px;font-family:${SANS};font-size:14px;color:${INK}"><b>${esc(st.bold)}</b> ${esc(st.rest)}</td></tr></table>`,
            '0 0 22px',
          ) +
          row(button('Film today’s clip', url), '0 0 12px') +
          row(para('Only the host sees your clips.', MUTED, 12)) +
          row(signoff(INK), '0'),
      }),
      text: `${name ? `Hey ${name},\n\n` : ''}${label}: ${st.bold} ${st.rest}\nWe don't have your clip for ${shortDay(who.day)} yet. Upload it at ${url}\n\n— The Elves`,
    };
  },

  rsvpCheck: (url: string, who: Who): Mail => {
    const name = firstName(who.name);
    const party = shortDay(who.ev.partyDate);
    const pick = (a: 'yes' | 'no') => `${url}${url.includes('?') ? '&' : '?'}pick=${a}`;
    return {
      subject: `Still coming on ${party}?`,
      html: nudge({
        title: 'Still coming?',
        pre: 'One tap. The host is counting chairs.',
        ev: who.ev,
        pose: 'clipboard',
        rows:
          row(kicker('Quick check')) +
          (name ? row(hello(name, MUTED)) : '') +
          row(h1('Still coming on', esc(party) + '?', INK, RED)) +
          row(para('The host is counting chairs (and gifts). One tap, done. You can change it later on the site.', MUTED), '0 0 22px') +
          row(
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
              <td width="50%" style="padding-right:6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#1E6B47" style="border-radius:18px"><a href="${pick('yes')}" style="display:block;padding:17px 8px;font-family:${SANS};font-size:16px;font-weight:600;color:#FFFFFF;text-decoration:none">Yes, I’m coming</a></td></tr></table></td>
              <td width="50%" style="padding-left:6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#FFFFFF" class="c-ghost" style="border-radius:18px;border:1.5px solid #D6E4EE"><a href="${pick('no')}" style="display:block;padding:16px 8px;font-family:${SANS};font-size:16px;font-weight:600;color:${INK};text-decoration:none">Can’t make it</a></td></tr></table></td>
            </tr></table>`,
            '0 0 22px',
          ) +
          row(signoff(INK), '0'),
      }),
      text: `${name ? `Hey ${name},\n\n` : ''}Still coming on ${party}? Answer at ${url}\n\n— The Elves`,
    };
  },

  eventChanged: (url: string, who: Who & { changes: EventChange[] }): Mail => {
    const name = firstName(who.name);
    const has = who.changes.length > 0;
    return {
      subject: '📍 The party plan moved a bit',
      html: nudge({
        title: 'Party details changed',
        pre: has ? `Changed: ${who.changes.map((c) => c.label.toLowerCase()).join(', ')}.` : 'Have a look so you don’t miss anything.',
        ev: who.ev,
        pose: 'pin',
        rows:
          row(kicker('Heads up')) +
          (name ? row(hello(name, MUTED)) : '') +
          row(h1('The plan', 'moved a bit', INK, RED)) +
          row(para(has ? 'The host updated the party. Here’s exactly what changed:' : 'The host updated the party details. Have a look so you don’t miss anything.', MUTED)) +
          (has ? row(changeList(who.changes), '0 0 22px') : '') +
          row(button('See party details', url)) +
          row(signoff(INK), '0'),
      }),
      text: `${name ? `Hey ${name},\n\n` : ''}The party details changed.${has ? '\n' + who.changes.map((c) => `- ${c.label}: ${c.from ? `${c.from} → ` : ''}${c.to || '—'}`).join('\n') : ''}\nSee ${url}\n\n— The Elves`,
    };
  },

  hostDropout: (url: string, name: string, rerouted: boolean, stats?: { inDraw: number; out: number; clipsToday: number }): Mail => ({
    subject: `${name} can’t make it`,
    html: utility({
      title: `${name} can’t make it`,
      pre: rerouted ? 'Gift rerouted automatically. Nothing for you to do.' : 'They weren’t in the draw, so nothing else changed.',
      rows:
        `<tr><td style="padding-bottom:8px">${kicker('Host only')}</td></tr>` +
        `<tr><td style="padding-bottom:18px;font-family:${SERIF};font-size:26px;font-weight:700;line-height:1.15;color:${INK}">${esc(name)} can’t make it</td></tr>` +
        `<tr><td style="padding-bottom:18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E2F2E8;border-radius:14px"><tr><td style="padding:12px 14px;font-family:${SANS};font-size:14px;color:#14532F">✓&nbsp; ${
          rerouted ? 'Gift rerouted and the affected Santa was emailed. Nothing to do.' : 'They weren’t in the draw, so nothing else changed.'
        }</td></tr></table></td></tr>` +
        (stats
          ? `<tr><td style="padding-bottom:22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${(
              [
                ['Still in the draw', String(stats.inDraw)],
                ['Can’t come', String(stats.out)],
                ['Clips in today', `${stats.clipsToday} of ${stats.inDraw}`],
              ] as const
            )
              .map(
                ([k, v]) =>
                  `<tr><td style="padding:10px 0;border-bottom:1px solid #E6EEF4;font-family:${SANS};font-size:14px;color:${MUTED}">${k}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #E6EEF4;font-family:${SANS};font-size:14px;font-weight:600;color:${INK}">${v}</td></tr>`,
              )
              .join('')}</table></td></tr>`
          : '') +
        `<tr><td><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="${PINE}" style="border-radius:999px"><a href="${url}" style="display:inline-block;padding:16px 34px;font-family:${SANS};font-size:16px;font-weight:600;color:#FFFFFF;text-decoration:none">Open the host console</a></td></tr></table></td></tr>`,
    }),
    text: `${name} can't make it. ${rerouted ? 'Their gift was rerouted automatically.' : 'They were not in the draw.'}${
      stats ? ` Still in the draw: ${stats.inDraw}. Can't come: ${stats.out}. Clips today: ${stats.clipsToday}.` : ''
    } ${url}`,
  }),
};
