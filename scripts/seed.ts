/**
 * Creates the event (if none exists). The app always uses the newest event.
 *
 *   npm run db:seed                # create the event if there isn't one
 *   npm run db:seed -- --new       # start a fresh event (old events, guests and clips stay in the database, untouched)
 *   npm run db:seed -- --demo      # LOCAL ONLY: also add 14 fake guests (demo01..14@example.com)
 *   npm run db:seed -- --remove-demo  # delete those fake guests (and anything they created)
 */
import 'dotenv/config';
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { desc, like } from 'drizzle-orm';
import * as schema from '../src/db/schema';

async function main() {
  const url = process.env.DATABASE_URL!;
  const isLocal = /@(localhost|127\.0\.0\.1|db)(:\d+)?\//.test(url);
  if (process.argv.includes('--demo') && !isLocal) {
    console.error('Refusing to add fake guests: DATABASE_URL is not a local database.');
    process.exit(1);
  }
  const sql = postgres(url, { max: 1, prepare: false });
  const db = drizzle(sql, { schema });

  let [ev] = await db.select().from(schema.events).orderBy(desc(schema.events.createdAt)).limit(1);
  if (!ev || process.argv.includes('--new')) {
    [ev] = await db
      .insert(schema.events)
      .values({
        name: 'Secret Santa 2026',
        partyDate: '2026-12-19',
        doorsTime: '19:00',
        venueName: '[Venue name]',
        address: '[Street, district], Budapest',
        addressVisibleFrom: '2026-12-11',
        dressCode: 'Ugly Christmas sweater',
        bring: 'Your gift, labelled with the codename. A charged phone.',
        budgetHuf: 10000,
        signupCloseAt: new Date('2026-12-10T23:59:00+01:00'),
        giftDeadline: '2026-12-18',
        hostInstagram: '@yourhandle',
      })
      .returning();
    await db.insert(schema.eventPlanItems).values([
      { eventId: ev.id, position: 1, time: '19:00', label: 'Doors, drinks, sweaters' },
      { eventId: ev.id, position: 2, time: '20:00', label: 'Gifts under the tree' },
      { eventId: ev.id, position: 3, time: '20:30', label: 'The film: a week of clips' },
      { eventId: ev.id, position: 4, time: '21:00', label: 'Reveals, one by one' },
    ]);
    console.log('Created event', ev.id);
  } else {
    console.log('Event already exists', ev.id);
  }

  if (process.argv.includes('--remove-demo')) {
    const gone = await db.delete(schema.users).where(like(schema.users.email, 'demo__@example.com')).returning();
    console.log(`Removed ${gone.length} demo guest(s).`);
  }

  if (process.argv.includes('--demo')) {
    const genders = ['male', 'female'] as const;
    const tastes = ['sweet', 'savoury', 'both'] as const;
    const vibes = ['cosy', 'practical', 'surprise'] as const;
    const drinks = ['coffee', 'tea', 'neither'] as const;
    for (let i = 1; i <= 14; i++) {
      const n = String(i).padStart(2, '0');
      const [u] = await db
        .insert(schema.users)
        .values({ email: `demo${n}@example.com` })
        .onConflictDoUpdate({ target: schema.users.email, set: { email: `demo${n}@example.com` } })
        .returning();
      await db
        .insert(schema.participants)
        .values({
          eventId: ev.id,
          userId: u.id,
          name: `Demo Guest ${n}`,
          instagram: `@demo${n}`,
          gender: genders[i % 2],
          taste: tastes[i % 3],
          vibe: vibes[i % 3],
          drink: drinks[i % 3],
          alcohol: i % 4 === 0 ? 'no' : 'yes',
          rsvp: i === 14 ? 'pending' : 'yes',
          rsvpAt: new Date(),
          onboardedAt: new Date(),
        })
        .onConflictDoNothing();
    }
    console.log('Added 14 demo guests (13 coming, 1 not answered).');
  }
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
