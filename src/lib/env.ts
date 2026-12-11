import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  APP_URL: z.string().url(),
  ADMIN_EMAILS: z.string().default(''),
  AUTH_SECRET: z.string().min(16, 'AUTH_SECRET must be at least 16 characters'),
  CRON_SECRET: z.string().min(8),
  DEV_NOW: z.string().optional(),

  DATABASE_URL: z.string().min(1),

  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().min(1),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: bool,
  MAX_UPLOAD_MB: z.coerce.number().default(300),
  KEEP_ORIGINALS: bool,

  MAIL_DRIVER: z.enum(['smtp', 'resend', 'console']).default('smtp'),
  SMTP_URL: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default('Secret Santa <santa@example.com>'),
});

/**
 * The site's public address, used in every email link and the invite link.
 * Order: APP_URL if set; on Vercel, the project's production domain; locally, localhost:3001.
 * On Vercel without APP_URL we never fall back to localhost (that sends guests to a dead link).
 */
function appUrl(): string | undefined {
  const raw = process.env.APP_URL?.trim().replace(/^["']|["']$/g, '');
  if (raw) {
    // Accept "santa.getpetezy.com" as well as "https://santa.getpetezy.com".
    const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    return withScheme.replace(/\/+$/, '');
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  if (process.env.VERCEL) return undefined; // fail loudly below
  return 'http://localhost:3001';
}

function load() {
  const parsed = schema.safeParse({ ...process.env, APP_URL: appUrl() });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    const hint = parsed.error.issues.some((i) => i.path[0] === 'APP_URL') ? `\n  (APP_URL is read as "${appUrl() ?? ''}". It should look like https://santa.example.com)` : '';
    throw new Error(`Invalid environment variables:\n${issues}${hint}`);
  }
  return parsed.data;
}

export const env = load();

export const adminEmails = new Set(
  env.ADMIN_EMAILS.split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);
