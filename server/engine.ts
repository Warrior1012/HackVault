import { config } from './config';
import { geminiEmbed } from './ai';
import { PROJECT_COLUMNS, PROJECT_FROM, type Db } from './db';
import { DIMS, localEmbed, words } from '../shared/text';
import { corpusIdf, ideaText, projectText, rankMatches } from '../shared/match';
import type { EngineMode, Idea, Match, Project } from '../shared/types';

export const LOCAL_MODEL = 'local-hash-v1';
const toSql = (v: number[]) => `[${v.join(',')}]`;
const archiveFilter = (db: Db) => db.kind === 'postgres' ? 'p.is_demo=false' : 'TRUE';

/** Embed every public project that has no vector for this model yet. */
export async function ensureEmbeddings(db: Db, mode: EngineMode) {
  const model = mode === 'gemini' ? config.embedModel : LOCAL_MODEL;
  const missing = await db.q<Project>(`SELECT ${PROJECT_COLUMNS} FROM ${PROJECT_FROM}
    WHERE ${archiveFilter(db)} AND NOT EXISTS (SELECT 1 FROM project_embeddings pe WHERE pe.project_id=p.id AND pe.model=$1)`, [model]);
  for (let i = 0; i < missing.length; i += 4) {
    await Promise.all(missing.slice(i, i + 4).map(async (p) => {
      const v = mode === 'gemini' ? await geminiEmbed(projectText(p), 'document', p.title) : localEmbed(projectText(p));
      await db.q('INSERT INTO project_embeddings (project_id, model, embedding) VALUES ($1,$2,$3::vector) ON CONFLICT DO NOTHING', [p.id, model, toSql(v)]);
    }));
  }
  return model;
}

export async function findMatches(db: Db, idea: Idea, excludeId = ''): Promise<{ matches: Match[]; mode: EngineMode; model: string; notice?: string }> {
  let mode: EngineMode = config.geminiKey ? 'gemini' : 'local';
  let notice: string | undefined;
  let model: string, ideaVec: number[];
  try {
    model = await ensureEmbeddings(db, mode);
    ideaVec = mode === 'gemini' ? await geminiEmbed(ideaText(idea), 'query') : localEmbed(ideaText(idea));
  } catch (e) {
    if (mode !== 'gemini') throw e;
    console.error('Gemini embedding failed:', (e as Error).message);
    mode = 'local';
    notice = 'Gemini was unavailable, so this check compared vocabulary only. Run it again later for semantic matching.';
    model = await ensureEmbeddings(db, mode);
    ideaVec = localEmbed(ideaText(idea));
  }
  if (ideaVec.length !== DIMS) throw new Error('Bad vector');

  const terms = [...new Set(words(ideaText(idea)).flatMap((w) => w.replace(/[^a-z0-9]/g, '') || []))].slice(0, 60).join(' | ');
  const ids = await db.q<{ id: string }>(`
    (SELECT pe.project_id AS id FROM project_embeddings pe JOIN projects p ON p.id=pe.project_id
      WHERE pe.model=$1 AND pe.project_id<>$4 AND ${archiveFilter(db)} ORDER BY pe.embedding <=> $2::vector LIMIT 30)
    UNION
    (SELECT id FROM projects WHERE ${db.kind === 'postgres' ? 'is_demo=false' : 'TRUE'} AND search @@ to_tsquery('english',$3) AND id<>$4
      ORDER BY ts_rank(search, to_tsquery('english',$3)) DESC LIMIT 30)`,
    [model, toSql(ideaVec), terms || 'none', excludeId]);
  const rows = await db.q<Project & { vec: string }>(`SELECT ${PROJECT_COLUMNS}, pe.embedding::text AS vec FROM ${PROJECT_FROM}
    JOIN project_embeddings pe ON pe.project_id=p.id AND pe.model=$1 WHERE ${archiveFilter(db)} AND p.id = ANY($2)`, [model, ids.map((r) => r.id)]);
  const all = await db.q<Project>(`SELECT ${PROJECT_COLUMNS} FROM ${PROJECT_FROM} WHERE ${archiveFilter(db)}`);
  const idf = corpusIdf(all);
  const matches = rankMatches(idea, ideaVec, rows.map(({ vec, ...project }) => ({ project, vec: JSON.parse(vec) })), mode, idf);
  return { matches, mode, model, notice };
}
