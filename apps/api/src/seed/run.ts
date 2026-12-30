import 'dotenv/config';
import mongoose from 'mongoose';
import { validateEnv } from '../common/env';
import { resetDatabase, seedDatabase } from './seed';

/** True only when every server in the address is this computer. */
const isLocal = (uri: string) => {
  const hosts = /^mongodb:\/\/(?:[^@/]*@)?([^/?]+)/.exec(uri)?.[1].split(',') ?? [];
  return hosts.length > 0 && hosts.every((h) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(h));
};

async function run() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo data uses public passwords and cannot be loaded in production');
  const { MONGODB_URI } = validateEnv(process.env as any);
  const reset = process.argv.includes('--reset');
  // apps/api/.env may point at an online database, and a reset there would delete real people's data.
  if (reset && !isLocal(MONGODB_URI)) throw new Error('Nothing was changed. seed:reset deletes data, so it only runs on a database on this computer, and MONGODB_URI points somewhere else.');
  const conn = await mongoose.createConnection(MONGODB_URI, { serverSelectionTimeoutMS: 5000 }).asPromise();
  try {
    console.log(`Database: ${conn.name}`);
    if (reset) {
      await resetDatabase(conn);
      console.log('Cleared existing Rently collections');
    }
    await seedDatabase(conn, (m) => console.log(`  ${m}`));
    console.log('Seed finished');
  } finally {
    await conn.close();
  }
}
run().catch((e) => {
  console.error(e.message ?? e);
  process.exitCode = 1;
});
