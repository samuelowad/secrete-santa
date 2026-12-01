# Secret Santa

A phone-first website for a codename Secret Santa. People sign up with a few taps, get a codename to buy for, upload a short clip every day, and find out who's who on party night when the host shares their screen.

**Stack:** Next.js 15 (one app, no separate backend), Postgres + Drizzle, S3-compatible storage (Moto locally, Cloudflare R2 in production), email by SMTP locally (Mailpit) and Resend in production, ffmpeg for video compression.

Production only needs new values in `.env`. No code changes.

---

## Run it locally

Needs Node 20+ and Docker.

```bash
npm install
cp .env.example .env          # set ADMIN_EMAILS to your email
docker compose up -d          # Postgres, local S3 (+ bucket), Mailpit
npm run db:migrate
npm run db:seed               # creates the event (edit it later in the host console)
npm run dev
```

- App: http://localhost:3001
- Emails (sign-in links, reminders): http://localhost:8025
- Local S3 (Moto) dashboard: http://localhost:9000/moto-api/ (files live in memory: restarting the container wipes clips, and `docker compose up -d` recreates the bucket)

Sign in with the email you put in `ADMIN_EMAILS` and you land on the host console. Guests need the **invite link** shown in the console (`/?invite=…`).

### Try the whole timeline in one evening

`npm run db:seed -- --demo` adds 14 fake guests. Then use `DEV_NOW` in `.env` to pretend it's a different day, and restart `npm run dev`:

| `DEV_NOW` | What you see |
|---|---|
| `2026-11-20T12:00:00+01:00` | Signups open, waiting screen with the countdown |
| `2026-12-13T12:00:00+01:00` | After the draw: target, story share, clip uploads (press **Run draw now** in the console first, or call the draw cron) |
| `2026-12-19T18:00:00+01:00` | Party night: guests see "eyes on the big screen", host runs the reveal |

Remove `DEV_NOW` before going live.

### Tests

```bash
npm test          # the draw: one loop, nobody draws themselves, "up next" never gives the receiver away
npm run typecheck
```

---

## How it works

### Screens

| Guest (phone) | Host |
|---|---|
| `/` landing + magic-link sign-in | `/admin` console: guests (codenames hidden until you switch them on), draw, clips, reminders, RSVP alerts, event details |
| `/signup` name, taps, hard-no, Instagram (required) | `/admin/queue` running order to share on screen |
| `/rsvp` are you coming (first time) / still coming (`?check=1`, any time) | `/admin/unwrap` Santa's name → codename → click the gift → real name. **Space** unwraps, **→** next. Progress survives a refresh. |
| `/how-it-works` 4-card swipe-through | |
| `/waiting` countdown to the draw, add-to-home-screen | |
| `/target` codename + hints, decodes letter by letter | |
| `/share` 1080×1920 story image, codename only, via the phone's share sheet | |
| `/clips` upload / replace / catch up, streak | |
| `/party` details, RSVP change, add to calendar | |
| `/party-night`, `/rules` | |

`/home` sends everyone to the right screen for where they are in the timeline.

### Security

- **Invite-only.** New emails can only get a sign-in link through the invite link (`/?invite=<code>`). People who already signed up, and admins, just enter their email. **New link** in the console rotates the code and kills old links. Guests' "Invite" button shares the current link.
- **Rate limits.** 3 sign-in emails per address per 15 minutes, 10 per IP per hour.
- **Scanner-safe sign-in.** The email link opens a confirm page; the one-time token is only used when the person taps **Sign in** (a POST). Email security scanners that open links can't burn it. Cross-site posts to the sign-in endpoint are rejected, and pages with a token in the URL send no referrer.
- **Sessions.** Random 256-bit tokens, stored hashed, in an httpOnly, SameSite=Lax, Secure (on https) cookie, 60 days.
- **Headers** (`next.config.ts`): Content-Security-Policy (only your site, Google Fonts and your storage host), no framing, nosniff, strict referrer policy, camera/mic/location off, HSTS in production. If you serve storage from a different host than `S3_ENDPOINT`, add it to `connect-src`.
- **Known and accepted:** the host can see everything (don't open the unwrap screen early if you're playing). `npm audit` flags PostCSS inside Next 15; it only processes your own CSS at build time, so it isn't reachable by visitors.

### Keeping it anonymous

- Guests never read the `assignments` table. All data access is server-side; the only function that touches an assignment for a guest is `myTarget()` in `src/lib/participant.ts`, and it returns the target's codename and taps only, never a name or id.
- The draw is one loop (`A → B → C → … → A`), so nobody draws themselves and there are no little circles.
- The running order is a separate shuffle, re-shuffled until the person shown as "up next" is never the receiver of the gift being opened.
- The story image is codename only. No hints, so nobody can recognise themselves.
- Clips are private objects. Only the host gets short-lived download links.
- Codenames are hidden in the host console until switched on.

### Dropouts after the draw

If someone switches to "can't make it" after the draw, `rerouteDropout()` turns `A → X → B` into `A → B`. A gets an email with the new codename, X leaves the running order, and the host gets an alert and an email. Switching back to "yes" after the draw is blocked: message the host.

### Clips and compression

1. The phone asks `/api/clips/upload-url` for a 15-minute presigned PUT URL (checks: signed in, in the draw, a valid clip day, a video, under `MAX_UPLOAD_MB`).
2. The phone uploads straight to storage. Video never goes through the app server.
3. `/api/clips/complete` checks the object really exists and its real size, saves the row (one per person per day; replacing overwrites it and deletes the old files), then compresses **after responding**.
4. Compression: ffmpeg → H.264/AAC MP4, longest side 1280 px, 30 fps, max 25 s, fast-start. A 20 s iPhone clip goes from roughly 40–60 MB to 5–8 MB and plays everywhere (HEVC included). The original is deleted unless `KEEP_ORIGINALS=true`.

> Note on **sharp**: sharp only processes still images. It can't read or write video, so compression uses ffmpeg (the `ffmpeg-static` package ships the binary, nothing to install). The story image is drawn in the browser on a canvas, so no server image work is needed at all.

If a compression run gets cut off, the clip stays `uploaded`/`failed`. Use **Retry processing** in the console, the `clips` cron, or `npm run clips:process`.

**For the edit:** `npm run clips:pull` downloads every clip to `./clips-export/<Name>/<day>.mp4`. Point `.env` at production first. The console's zip buttons work too, but the script is better for gigabytes.

### Scheduled jobs (`vercel.json`)

| Path | Schedule (UTC) | Does |
|---|---|---|
| `/api/cron/draw` | `5 23 * * *` (00:05 Budapest) | Runs the draw once signups have closed. Safe to run daily. |
| `/api/cron/reminders` | `0 18 * * *` (19:00 Budapest) | Emails anyone in the draw without today's clip, once per day. |
| `/api/cron/clips` | (optional) | Compresses anything left unprocessed. |

All need `Authorization: Bearer $CRON_SECRET`. Vercel Cron sends it automatically when `CRON_SECRET` is set in the project. Locally:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" localhost:3001/api/cron/draw
```

The schedules are in UTC; Budapest is UTC+1 in December.

---

## Going to production

### 1. Database: Supabase (or Neon, or any Postgres)

- Create a project and copy the **transaction pooler** connection string (port 6543) into `DATABASE_URL`. The app uses `prepare: false`, which the pooler needs.
- Run the migrations once from your laptop: `DATABASE_URL=… npm run db:migrate`, then `npm run db:seed`.

### 2. Storage: Cloudflare R2

- Create a bucket (e.g. `secret-santa-clips`). Keep it **private**: no public access, no custom domain.
- Create an R2 API token with **Object Read & Write** on that bucket only.
- Set:
  ```
  S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
  S3_REGION=auto
  S3_BUCKET=secret-santa-clips
  S3_ACCESS_KEY_ID=…
  S3_SECRET_ACCESS_KEY=…
  S3_FORCE_PATH_STYLE=false
  ```
- Bucket → Settings → **CORS policy** (phones upload directly, the console downloads directly):
  ```json
  [
    {
      "AllowedOrigins": ["https://your-domain.com"],
      "AllowedMethods": ["PUT", "GET", "HEAD"],
      "AllowedHeaders": ["content-type"],
      "MaxAgeSeconds": 3600
    }
  ]
  ```
- Recommended: add an object lifecycle rule to delete everything under `clips/` a month or two after the party.

### 3. Email: Resend

- Verify your sending domain in Resend.
- Set `MAIL_DRIVER=resend`, `RESEND_API_KEY=…`, `MAIL_FROM="Secret Santa <santa@your-domain.com>"`.

### 4. App: Vercel

- Import the repo. Framework is detected automatically.
- Add every variable from `.env.example`, with:
  - `APP_URL=https://your-domain.com` (used in email links and cookies)
  - `ADMIN_EMAILS=you@…`
  - `AUTH_SECRET` and `CRON_SECRET`: long random strings (`openssl rand -base64 32`)
  - no `DEV_NOW`
- Compression runs inside `/api/clips/complete` after the response (`maxDuration = 300`). Make sure your plan allows that duration. On a plan with shorter limits, compression of very long clips may time out: they stay retryable, or run `npm run clips:process` from your laptop.
- `vercel.json` registers the two daily crons.

### 5. Before you send the link

- In `/admin` → Event details: venue, address, map link, doors time, signup close, gift deadline, your Instagram handle, running order of the night.
- Sign up yourself as a guest with a second email to see what guests see.
- Upload a test clip from an iPhone and an Android phone and check it appears as ready in the console.

---

## Project layout

```
src/
  app/            pages (guest + /admin) and API routes
  components/     Mascot (4 poses), Snow, TabBar, Countdown, icons
  db/schema.ts    tables (all linked by foreign keys; assignments/reveal order use composite keys so they can't cross events)
  lib/
    auth.ts       magic links + sessions (hashed tokens, httpOnly cookie)
    draw.ts       the draw, dropout reroute, reveal script
    video.ts      ffmpeg compression
    storage.ts    S3/R2 presigning
    mail.ts       SMTP / Resend / console + email templates
    jobs.ts       draw-if-due, reminders, RSVP check
    time.ts       Budapest dates, DEV_NOW
drizzle/          SQL migrations
scripts/          migrate, seed, clips:process, clips:pull
```
