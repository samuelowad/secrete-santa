import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { and, eq, inArray } from 'drizzle-orm';
import ffmpegStatic from 'ffmpeg-static';
import { db, schema } from '@/db';
import { env } from './env';
import { deleteObject, downloadToFile, uploadFile } from './storage';

/**
 * Video compression uses ffmpeg (sharp only handles still images).
 * Output: H.264 + AAC MP4, longest side at most 1280px, 30 fps, capped at 25 s, fast-start for streaming.
 * A typical 20 s iPhone clip goes from ~40-60 MB to ~5-8 MB and plays everywhere, HEVC included.
 */
export const FFMPEG_ARGS = (input: string, output: string) => [
  '-y',
  '-i', input,
  '-t', '25',
  '-vf', "scale='if(gt(iw,ih),min(1280,iw),-2)':'if(gt(iw,ih),-2,min(1280,ih))',fps=30",
  '-c:v', 'libx264',
  '-preset', 'veryfast',
  '-crf', '26',
  '-pix_fmt', 'yuv420p',
  '-c:a', 'aac',
  '-b:a', '128k',
  '-movflags', '+faststart',
  output,
];

function ffmpegPath() {
  return process.env.FFMPEG_PATH || (ffmpegStatic as unknown as string) || 'ffmpeg';
}

export function compressVideo(input: string, output: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath(), FFMPEG_ARGS(input, output), { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr = (stderr + d.toString()).slice(-4000);
    });
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-800)}`))));
  });
}

/**
 * Compresses one clip: download original -> ffmpeg -> upload .mp4 -> point the row at it -> delete original.
 * Safe to call twice: it claims the row first, and bails out if the person replaced the clip meanwhile.
 */
export async function processClip(clipId: string) {
  const [claimed] = await db
    .update(schema.clips)
    .set({ status: 'processing', error: null })
    .where(and(eq(schema.clips.id, clipId), inArray(schema.clips.status, ['uploaded', 'failed'])))
    .returning();
  if (!claimed) return;

  const dir = await mkdtemp(join(tmpdir(), 'clip-'));
  const input = join(dir, 'in');
  const output = join(dir, 'out.mp4');
  const outKey = claimed.originalKey.replace(/\/[^/]+$/, `/${claimed.day}-${randomUUID().slice(0, 8)}.mp4`);
  try {
    await downloadToFile(claimed.originalKey, input);
    await compressVideo(input, output);
    const size = await uploadFile(outKey, output, 'video/mp4');

    const [updated] = await db
      .update(schema.clips)
      .set({ objectKey: outKey, sizeBytes: size, contentType: 'video/mp4', status: 'ready', processedAt: new Date() })
      .where(and(eq(schema.clips.id, clipId), eq(schema.clips.originalKey, claimed.originalKey)))
      .returning();

    if (!updated) {
      await deleteObject(outKey); // replaced while we worked; the new upload gets its own run
    } else if (!env.KEEP_ORIGINALS) {
      await deleteObject(claimed.originalKey);
    }
  } catch (e) {
    console.error(`[video] clip ${clipId} failed`, e);
    await db
      .update(schema.clips)
      .set({ status: 'failed', error: String(e instanceof Error ? e.message : e).slice(0, 500) })
      .where(and(eq(schema.clips.id, clipId), eq(schema.clips.originalKey, claimed.originalKey)));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Processes everything still waiting (used by the script and the retry button). */
export async function processPending(limit = 20) {
  const rows = await db
    .select({ id: schema.clips.id })
    .from(schema.clips)
    .where(inArray(schema.clips.status, ['uploaded', 'failed']))
    .limit(limit);
  for (const r of rows) await processClip(r.id);
  return rows.length;
}
