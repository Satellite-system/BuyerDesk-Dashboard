import 'dotenv/config';
import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { seedIfEmpty } from './services/seed.js';

const PORT = Number(process.env.PORT) || 5000;

async function main() {
  await connectDB();
  await seedIfEmpty();
  const server = createApp().listen(PORT, () => console.log(`[api] BuyerDesk API on http://localhost:${PORT}`));
  const shutdown = async () => {
    server.close();
    await disconnectDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[api] failed to start:', err.message);
  process.exit(1);
});
