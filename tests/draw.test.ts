import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickCodenames } from '../src/lib/codenames';

// planDraw lives in a module that imports the DB, so we load it with a dummy env.
process.env.AUTH_SECRET ??= 'test-secret-test-secret';
process.env.CRON_SECRET ??= 'test-cron';
process.env.DATABASE_URL ??= 'postgres://x@localhost/x';
process.env.S3_ENDPOINT ??= 'http://localhost:9000';
process.env.S3_BUCKET ??= 'b';
process.env.S3_ACCESS_KEY_ID ??= 'k';
process.env.S3_SECRET_ACCESS_KEY ??= 's';

test('draw makes one loop through everyone, nobody draws themselves', async () => {
  const { planDraw } = await import('../src/lib/draw');
  for (let n = 3; n <= 30; n++) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    for (let run = 0; run < 50; run++) {
      const { pairs, order } = planDraw(ids);
      const gives = new Map(pairs);
      assert.equal(gives.size, n);
      assert.equal(new Set(gives.values()).size, n, 'everyone receives exactly once');
      for (const [g, r] of gives) assert.notEqual(g, r);
      // walk the loop: must visit everyone before coming back
      let cur = ids[0];
      const seen = new Set<string>();
      do {
        seen.add(cur);
        cur = gives.get(cur)!;
      } while (cur !== ids[0]);
      assert.equal(seen.size, n, 'single loop');
      assert.deepEqual([...order].sort(), [...ids].sort());
      if (n >= 4) {
        for (let i = 0; i < order.length - 1; i++) {
          assert.notEqual(gives.get(order[i]), order[i + 1], '"up next" must not be the current receiver');
        }
      }
    }
  }
});

test('draw refuses fewer than 3 people', async () => {
  const { planDraw } = await import('../src/lib/draw');
  assert.throws(() => planDraw(['a', 'b']));
});

test('codenames are unique and share no words', () => {
  const names = pickCodenames(30);
  assert.equal(new Set(names).size, 30);
  const words = names.flatMap((n) => n.split(' '));
  assert.equal(new Set(words).size, 60);
});
