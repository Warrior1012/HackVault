import { readFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { config } from './config';
import { SEED, slugify } from '../shared/seed';
import type { Project } from '../shared/types';

export type Q = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>;
export interface Db { kind: 'postgres' | 'pglite'; q: Q; tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; asUser<T>(userId: string, fn: (q: Q) => Promise<T>): Promise<T>; close(): Promise<void> }

export async function openDb(dir?: string): Promise<Db> {
  const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  let base: Omit<Db, 'asUser'>;
  if (config.databaseUrl) {
    const pool = new pg.Pool({ connectionString: config.databaseUrl });
    await pool.query(schema);
    const wrap = (c: pg.Pool | pg.PoolClient): Q => async (sql, p) => (await c.query(sql, p as any[])).rows;
    base = {
      kind: 'postgres', q: wrap(pool), close: () => pool.end(),
      async tx(fn) {
        const c = await pool.connect();
        try { await c.query('BEGIN'); const r = await fn(wrap(c)); await c.query('COMMIT'); return r; }
        catch (e) { await c.query('ROLLBACK'); throw e; }
        finally { c.release(); }
      },
    };
  } else {
    const target = dir ?? path.join(config.dataDir, 'pglite');
    if (!target.startsWith('memory:')) mkdirSync(target, { recursive: true });
    const db = await PGlite.create(target, { extensions: { vector } });
    await db.exec(schema);
    base = {
      kind: 'pglite', close: () => db.close(),
      q: async (sql, p) => (await db.query(sql, p as any[])).rows as any[],
      tx: (fn) => db.transaction((t) => fn(async (sql, p) => (await t.query(sql, p as any[])).rows as any[])) as any,
    };
  }
  const full: Db = {
    ...base,
    asUser: (userId, fn) => base.tx(async (q) => {
      await q('SET LOCAL ROLE hackvault_app');
      await q("SELECT set_config('app.user_id', $1, true)", [userId]);
      return fn(q);
    }),
  };
  await full.tx(async (q) => { for (const p of SEED) await insertProject(q, p); });
  return full;
}

/** Adds a project to the public index. Existing slugs are left unchanged. */
export async function insertProject(q: Q, p: Project, publishedBy: string | null = null) {
  await q('INSERT INTO hackathon_events (name, is_demo) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING', [p.event, p.isDemo]);
  const [ev] = await q<{ id: number }>('SELECT id FROM hackathon_events WHERE name=$1', [p.event]);
  const slug = p.slug || `${slugify(p.title)}-${randomUUID().slice(0, 6)}`;
  await q(`INSERT INTO projects (id, slug, title, description, problem, audience, features, tech, domain, event_id, year,
      achievement, team_name, github_url, source_url, is_demo, published_by, search)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17, to_tsvector('english', $18))
    ON CONFLICT (slug) DO NOTHING`,
    [p.id || slug, slug, p.title, p.description, p.problem, p.audience, p.features, p.tech, p.domain, ev.id, p.year,
      p.achievement, p.team, p.githubUrl, p.sourceUrl, p.isDemo, publishedBy,
      [p.title, p.problem, p.description, p.audience, p.features.join(' '), p.tech.join(' '), p.domain].join(' ')]);
}

export const PROJECT_COLUMNS = `p.id, p.slug, p.title, p.description, p.problem, p.audience, p.features, p.tech, p.domain,
  e.name AS event, p.year, p.achievement, p.team_name AS team, p.github_url AS "githubUrl", p.source_url AS "sourceUrl", p.is_demo AS "isDemo",
  p.college AS college, p.city AS city, p.state AS state, p.source_type AS "sourceType"`;
export const PROJECT_FROM = 'projects p JOIN hackathon_events e ON e.id = p.event_id';
