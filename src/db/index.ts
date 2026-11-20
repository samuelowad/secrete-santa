import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { env } from '@/lib/env';

const globalForDb = globalThis as unknown as { sql?: ReturnType<typeof postgres> };

// One pool per process (survives Next.js hot reloads in dev).
// `prepare: false` keeps it compatible with Supabase's transaction pooler.
const client = globalForDb.sql ?? postgres(env.DATABASE_URL, { max: 5, prepare: false });
if (process.env.NODE_ENV !== 'production') globalForDb.sql = client;

export const db = drizzle(client, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export { schema };
