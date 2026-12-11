export const dynamic = 'force-dynamic';

/** Which deployment is live. Open tabs compare this with the version they were loaded with. */
export function GET() {
  return Response.json(
    { version: process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? 'dev' },
    { headers: { 'cache-control': 'no-store' } },
  );
}
