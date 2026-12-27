import { createApp } from './app';
import { config } from './config';
import { openDb } from './db';

const db = await openDb();

// Bixu conversation content has a hard 24-hour retention window.
const purgeBixu = async () => {
  await db.q("DELETE FROM bixu_threads WHERE updated_at < now() - interval '24 hours'");
  await db.q("DELETE FROM bixu_messages WHERE created_at < now() - interval '24 hours'");
};
await purgeBixu();
const bixuTtl = setInterval(() => { void purgeBixu().catch((e) => console.error('Bixu retention cleanup failed:', e)); }, 60 * 60 * 1000);
bixuTtl.unref();
const purgeRateLimits = async () => { await db.q("DELETE FROM api_rate_limits WHERE reset_at < now() - interval '1 day'"); };
await purgeRateLimits();
const rateLimitTtl = setInterval(() => { void purgeRateLimits().catch((e) => console.error('Rate-limit cleanup failed:', e)); }, 60 * 60 * 1000);
rateLimitTtl.unref();

const server = createApp(db).listen(config.port, () => {
  console.log(`HackVault on http://localhost:${config.port}`);
  console.log(`database: ${db.kind} · auth: ${config.firebase ? 'firebase' : 'demo'} · AI: ${config.geminiKey ? 'gemini' : 'local fallback'}`);
});
let shuttingDown = false;
const shutdown = () => {
  if (shuttingDown) return;
  shuttingDown = true;
  clearInterval(bixuTtl);
  clearInterval(rateLimitTtl);
  server.close(() => {
    void db.close().then(() => process.exit(0)).catch((e) => {
      console.error('Database shutdown failed:', e);
      process.exit(1);
    });
  });
  const forceExit = setTimeout(() => process.exit(1), 10_000);
  forceExit.unref();
};
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
