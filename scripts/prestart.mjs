import { spawnSync } from 'node:child_process';

// Render already builds the frontend during its deploy phase. Skip a second
// memory-heavy build on its 512 MB free runtime; local npm start still rebuilds.
if (process.env.SKIP_PRESTART_BUILD !== 'true') {
  const result = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build'], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}
