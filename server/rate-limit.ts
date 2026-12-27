import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Db } from './db';

/** Atomic fixed-window limiter shared by app instances using the same PostgreSQL database. */
export function rateLimit(db: Db, max: number, windowMs: number, bucket: string, message = 'Too many requests. Wait a minute and try again.'): RequestHandler {
  return (req, res, next) => {
    const identity = req.user?.id ? 'user:' + req.user.id : 'ip:' + (req.ip || req.socket.remoteAddress || 'unknown');
    const subjectHash = createHash('sha256').update(identity).digest('hex');
    void db.q<{ hits: number; retryAfter: number }>(
      `INSERT INTO api_rate_limits (bucket, subject_hash, hits, reset_at)
       VALUES ($1, $2, 1, now() + ($3::double precision * interval '1 millisecond'))
       ON CONFLICT (bucket, subject_hash) DO UPDATE SET
         hits = CASE WHEN api_rate_limits.reset_at <= now() THEN 1 ELSE api_rate_limits.hits + 1 END,
         reset_at = CASE WHEN api_rate_limits.reset_at <= now()
           THEN now() + ($3::double precision * interval '1 millisecond') ELSE api_rate_limits.reset_at END
       RETURNING hits, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - now()))))::int AS "retryAfter"`,
      [bucket, subjectHash, windowMs],
    ).then(([row]) => {
      if (!row || Number(row.hits) > max) {
        res.setHeader('Retry-After', String(row?.retryAfter ?? Math.ceil(windowMs / 1000)));
        res.status(429).json({ error: message });
        return;
      }
      next();
    }).catch(next);
  };
}
