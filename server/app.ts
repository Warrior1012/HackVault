import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import { z } from 'zod';
import { apiRouter } from './routes';
import { HttpError } from './errors';
import type { Db } from './db';
import { config } from './config';

export function createApp(db: Db) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'X-DNS-Prefetch-Control': 'off',
      'X-Download-Options': 'noopen',
      'X-Permitted-Cross-Domain-Policies': 'none',
    });
    if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    const origin = req.headers.origin;
    if (origin && config.corsOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.get('/healthz', async (_req, res) => {
    try { await db.q('SELECT 1 AS ok'); res.status(200).json({ ok: true, database: 'ready' }); }
    catch { res.status(503).json({ ok: false, database: 'unavailable' }); }
  });
  app.use('/api', apiRouter(db));
  const dist = path.resolve('dist');
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get('/{*any}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof z.ZodError) return void res.status(400).json({ error: err.issues[0].message, fields: Object.fromEntries(err.issues.map((i) => [i.path.join('.'), i.message])) });
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    if (err?.type === 'entity.too.large') return void res.status(413).json({ error: 'The file is larger than 5 MB' });
    if (err?.type === 'entity.parse.failed') return void res.status(400).json({ error: 'Invalid request body' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });
  return app;
}
