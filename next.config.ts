import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV !== 'production';

/** Where the browser talks to storage: phones PUT uploads, the host console GETs clips for zips. */
function storageOrigins() {
  try {
    const u = new URL(process.env.S3_ENDPOINT ?? '');
    // Virtual-hosted URLs put the bucket in a subdomain (R2: <bucket>.<account>.r2.cloudflarestorage.com).
    return `${u.origin} ${u.protocol}//*.${u.host}`;
  } catch {
    return '';
  }
}

const csp = [
  "default-src 'self'",
  // Next.js injects small inline scripts; dev mode also needs eval for fast refresh.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  `connect-src 'self' ${storageOrigins()}${isDev ? ' ws:' : ''}`,
  "media-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]),
];

const config: NextConfig = {
  poweredByHeader: false,
  // ffmpeg-static ships a native binary; keep it out of the bundle so the path stays valid.
  serverExternalPackages: ['ffmpeg-static'],
  outputFileTracingIncludes: {
    '/api/clips/complete': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/cron/[job]': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/admin': ['./node_modules/ffmpeg-static/ffmpeg'],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // The host's email previews are shown in an iframe on /admin/emails (same site only).
      {
        source: '/api/admin/email-preview',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'").replace("img-src 'self'", "img-src 'self' https:") },
        ],
      },
      // Sign-in tokens live in these URLs: never send them as a referrer.
      { source: '/auth/:path*', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
    ];
  },
};

export default config;
