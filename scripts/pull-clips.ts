/**
 * Downloads every clip for the edit into ./clips-export/<Name (@handle)>/<day>.mp4
 *   npm run clips:pull
 * Point .env at production (DATABASE_URL + S3_*) to pull from R2.
 */
import 'dotenv/config';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

async function main() {
  const { db, schema } = await import('../src/db');
  const { downloadToFile } = await import('../src/lib/storage');
  const { eq } = await import('drizzle-orm');
  const rows = await db
    .select({ name: schema.participants.name, handle: schema.participants.instagram, day: schema.clips.day, key: schema.clips.objectKey, status: schema.clips.status })
    .from(schema.clips)
    .innerJoin(schema.participants, eq(schema.participants.id, schema.clips.participantId))
    .orderBy(schema.participants.name, schema.clips.day);
  const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'guest';
  for (const r of rows) {
    const dir = join('clips-export', `${safe(r.name)} (${safe(r.handle)})`); // handle keeps same-name guests apart
    await mkdir(dir, { recursive: true });
    const ext = r.key.split('.').pop() ?? 'mp4';
    const file = join(dir, `${r.day}.${ext}`);
    process.stdout.write(`${file}${r.status !== 'ready' ? ` (${r.status}, original)` : ''}… `);
    await downloadToFile(r.key, file);
    console.log('ok');
  }
  console.log(`\nDone: ${rows.length} clip(s) in ./clips-export`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
