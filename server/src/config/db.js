import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let embedded = null;

/**
 * Connect to MongoDB. Uses MONGO_URI when set (local, Docker or Atlas).
 * Without it, starts an embedded MongoDB that persists to server/.mongo-data,
 * so the project runs with no database install.
 */
export async function connectDB() {
  let uri = process.env.MONGO_URI;
  if (!uri) {
    // keep the MongoDB binary in server/node_modules/.cache wherever the command is run from
    process.env.MONGOMS_DOWNLOAD_DIR ||= path.resolve(__dirname, '../../node_modules/.cache/mongodb-memory-server');
    let MongoMemoryServer;
    try {
      ({ MongoMemoryServer } = await import('mongodb-memory-server'));
    } catch {
      throw new Error('MONGO_URI is not set and mongodb-memory-server is not installed. Set MONGO_URI in server/.env.');
    }
    const dbPath = path.resolve(__dirname, '../../.mongo-data');
    fs.mkdirSync(dbPath, { recursive: true });
    // --syncdelay 5: checkpoint to disk every 5 s, so a hard stop (dev-server restart on Windows) loses nothing
    embedded = await MongoMemoryServer.create({ instance: { dbPath, storageEngine: 'wiredTiger', dbName: 'buyerdesk', args: ['--syncdelay', '5'] } });
    uri = embedded.getUri();
    console.log(`[db] MONGO_URI not set: using embedded MongoDB (data in ${dbPath})`);
  }
  mongoose.set('strictQuery', true);
  // j: true -> a write is acknowledged only after it is in the journal (durable across crashes)
  await mongoose.connect(uri, { dbName: process.env.MONGO_DB || 'buyerdesk', writeConcern: { w: 1, j: true } });
  console.log(`[db] connected to ${mongoose.connection.host}/${mongoose.connection.name}`);
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (embedded) await embedded.stop({ doCleanup: false, force: false });
}
