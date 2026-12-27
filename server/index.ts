import { createApp } from './app';
import { config } from './config';
import { openDb } from './db';

const db = await openDb();
createApp(db).listen(config.port, () => {
  console.log(`HackVault on http://localhost:${config.port}`);
  console.log(`database: ${db.kind} · auth: ${config.firebase ? 'firebase' : 'demo'} · AI: ${config.geminiKey ? 'gemini' : 'local fallback'}`);
});
process.on('SIGINT', async () => { await db.close(); process.exit(0); });
