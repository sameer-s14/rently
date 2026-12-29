import 'dotenv/config';
import mongoose from 'mongoose';
import { validateEnv } from '../common/env';
import { resetDatabase, seedDatabase } from './seed';

async function run() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo data uses public passwords and cannot be loaded in production');
  const { MONGODB_URI } = validateEnv(process.env as any);
  const reset = process.argv.includes('--reset');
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
