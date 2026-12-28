import { readFileSync, mkdirSync } from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import path from 'node:path';
import pg from 'pg';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';
import { config } from './config';
import { SEED, slugify } from '../shared/seed';
import { parseWinnerCsv } from '../shared/csv-import';
import type { Project } from '../shared/types';

export type Q = <T = any>(sql: string, params?: unknown[]) => Promise<T[]>;
export interface Db { kind: 'postgres' | 'pglite'; q: Q; tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; asUser<T>(userId: string, fn: (q: Q) => Promise<T>): Promise<T>; close(): Promise<void> }

const REAL_DATA_FILE = '../hackvault_india_statewise_2024_2026_india_winners.csv';

async function syncProductionArchive(q: Q) {
  const csv = readFileSync(new URL(REAL_DATA_FILE, import.meta.url), 'utf8');
  const parsed = parseWinnerCsv(csv);
  if (parsed.projects.length !== 63) {
    throw new Error(`Expected 63 eligible source records, received ${parsed.projects.length}; refusing archive sync.`);
  }

  const insertSql =
    "INSERT INTO projects (id, slug, title, description, problem, audience, features, tech, domain, event_id, year, " +
    "achievement, team_name, github_url, source_url, college, city, state, source_type, is_demo, published_by, search) " +
    "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,false,NULL,to_tsvector('english',$20)) " +
    "ON CONFLICT (slug) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description, problem=EXCLUDED.problem, " +
    "audience=EXCLUDED.audience, features=EXCLUDED.features, tech=EXCLUDED.tech, domain=EXCLUDED.domain, event_id=EXCLUDED.event_id, " +
    "year=EXCLUDED.year, achievement=EXCLUDED.achievement, team_name=EXCLUDED.team_name, github_url=EXCLUDED.github_url, " +
    "source_url=EXCLUDED.source_url, college=EXCLUDED.college, city=EXCLUDED.city, state=EXCLUDED.state, " +
    "source_type=EXCLUDED.source_type, is_demo=false, published_by=NULL, search=EXCLUDED.search";

  await q('UPDATE hackathon_events SET is_demo=true WHERE name LIKE \'DEMO %\'');
  await q('DELETE FROM project_embeddings WHERE project_id IN (SELECT id FROM projects WHERE is_demo=true)');
  await q('DELETE FROM projects WHERE is_demo=true');
  await q("DELETE FROM hackathon_events e WHERE e.is_demo=true AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.event_id=e.id)");

  for (const p of parsed.projects) {
    const identity = [p.event, p.year, p.college, p.team, p.title, p.sourceUrl].join('|');
    const hash = createHash('sha256').update(identity.toLowerCase()).digest('hex');
    const slug = slugify(p.title).slice(0, 72) + '-' + hash.slice(0, 12);
    const id = 'real-' + hash.slice(0, 24);
    const [event] = await q<{ id: number }>(
      'INSERT INTO hackathon_events (name, is_demo) VALUES ($1,false) ON CONFLICT (name) DO UPDATE SET is_demo=false RETURNING id',
      [p.event],
    );
    const search = [p.title, p.problem, p.description, p.college, p.city, p.state, p.event, p.tech.join(' '), p.domain]
      .filter(Boolean).join(' ');
    await q(insertSql, [
      id, slug, p.title, p.description, p.problem, p.audience, p.features, p.tech, p.domain, event.id, p.year,
      p.achievement, p.team, p.githubUrl, p.sourceUrl, p.college ?? null, p.city ?? null, p.state ?? null,
      p.sourceType ?? 'other', search,
    ]);
  }
  console.log(`Production archive synced: ${parsed.projects.length} source records; ${parsed.rejected.length} incomplete rows excluded.`);
}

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
  if (full.kind === 'postgres') {
    await full.tx(syncProductionArchive);
  } else {
    await full.tx(async (q) => { for (const p of SEED) await insertProject(q, p); });
  }
  return full;
}

/** Adds a project to the public index. Existing slugs are left unchanged. */
export async function insertProject(q: Q, p: Project, publishedBy: string | null = null) {
  await q('INSERT INTO hackathon_events (name, is_demo) VALUES ($1,$2) ON CONFLICT (name) DO NOTHING', [p.event, p.isDemo]);
  const [ev] = await q<{ id: number }>('SELECT id FROM hackathon_events WHERE name=$1', [p.event]);
  const slug = p.slug || `${slugify(p.title)}-${randomUUID().slice(0, 6)}`;
  await q(`INSERT INTO projects (id, slug, title, description, problem, audience, features, tech, domain, event_id, year,
      achievement, team_name, github_url, source_url, college, city, state, source_type, is_demo, published_by, search)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21, to_tsvector('english', $22))
    ON CONFLICT (slug) DO NOTHING`,
    [p.id || slug, slug, p.title, p.description, p.problem, p.audience, p.features, p.tech, p.domain, ev.id, p.year,
      p.achievement, p.team, p.githubUrl, p.sourceUrl, p.college ?? null, p.city ?? null, p.state ?? null,
      p.sourceType ?? null, p.isDemo, publishedBy,
      [p.title, p.problem, p.description, p.audience, p.features.join(' '), p.tech.join(' '), p.domain].join(' ')]);
}

export const PROJECT_COLUMNS = `p.id, p.slug, p.title, p.description, p.problem, p.audience, p.features, p.tech, p.domain,
  e.name AS event, p.year, p.achievement, p.team_name AS team, p.github_url AS "githubUrl", p.source_url AS "sourceUrl", p.is_demo AS "isDemo",
  p.college AS college, p.city AS city, p.state AS state, p.source_type AS "sourceType"`;
export const PROJECT_FROM = 'projects p JOIN hackathon_events e ON e.id = p.event_id';
