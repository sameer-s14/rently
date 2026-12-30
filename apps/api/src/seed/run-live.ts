import mongoose from 'mongoose';
import { seedDatabase } from './seed';

/** Loads the sample data into an online database, with a private admin password. It never deletes anything. */
async function run() {
  const uri = process.env.LIVE_MONGODB_URI;
  const password = process.env.LIVE_ADMIN_PASSWORD ?? '';
  if (!uri) throw new Error('Set LIVE_MONGODB_URI to the connection string of the online database');
  if (password.length < 12 || password.length > 72 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) throw new Error('Set LIVE_ADMIN_PASSWORD to a private password of 12 to 72 characters, with a letter and a number');
  const conn = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 10_000 }).asPromise();
  try {
    console.log(`Database: ${conn.name}`);
    // Seeding leaves existing accounts alone, so an admin loaded earlier would keep the public password.
    if (await conn.db!.collection('users').countDocuments({ email: /@rentmarket\.test$/ })) throw new Error('This database already has sample accounts, so nothing was changed.');
    await seedDatabase(conn, (m) => console.log(`  ${m}`), password);
    console.log('Done. Sign in as admin.demo@rentmarket.test with your password. The renter and owner have guest buttons on the sign-in page.');
  } finally {
    await conn.close();
  }
}
run().catch((e) => {
  console.error(e.message ?? e);
  process.exitCode = 1;
});
