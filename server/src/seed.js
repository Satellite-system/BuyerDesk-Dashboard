// npm run seed            -> reload sample data
// npm run seed -- --empty -> wipe everything
// Stop the dev server first when using the embedded database (it locks the data folder).
import 'dotenv/config';
import { connectDB, disconnectDB } from './config/db.js';
import { resetDatabase } from './services/seed.js';

const empty = process.argv.includes('--empty');
try {
  await connectDB();
  const r = await resetDatabase({ sample: !empty });
  console.log(empty ? '[seed] database cleared' : `[seed] loaded ${r.buyers} sample buyers`);
} catch (err) {
  console.error('[seed] failed:', err.message);
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
