/**
 * Compresses any clips still waiting (e.g. if a serverless run timed out).
 *   npm run clips:process
 */
import 'dotenv/config';

async function main() {
  const { processPending } = await import('../src/lib/video');
  let total = 0;
  for (;;) {
    const n = await processPending(20);
    total += n;
    if (n === 0) break;
  }
  console.log(`Processed ${total} clip(s).`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
