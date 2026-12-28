import { createHash, randomUUID } from 'node:crypto';
import express, { Router } from 'express';
import { z } from 'zod';
import type { Db, Q } from './db';
import { insertProject, PROJECT_COLUMNS, PROJECT_FROM } from './db';
import { authModule } from './auth';
import { config } from './config';
import { findMatches } from './engine';
import { geminiCoach } from './ai';
import { bixuRouter } from './bixu';
import { communityRouter } from './community';
import { HttpError } from './errors';
import { rateLimit } from './rate-limit';
import { ideaSchema, memberSchema } from '../shared/schemas';
import { ruleCoach } from '../shared/coach';
import { asIdea } from '../shared/match';
import { slugify } from '../shared/seed';
import type { AppConfig, Idea, Project } from '../shared/types';

const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const MAX_FILE = 5 * 1024 * 1024;
const rawFile = express.raw({ type: () => true, limit: MAX_FILE });
const iso = (d: unknown) => new Date(d as string).toISOString();

export function apiRouter(db: Db) {
  const r = Router();
  const { router: authRouter, requireUser: auth } = authModule(db);
  const archiveFilter = db.kind === 'postgres' ? 'is_demo=false' : 'TRUE';
  const archiveProjectFilter = db.kind === 'postgres' ? 'p.is_demo=false' : 'TRUE';
  r.use(express.json({ limit: '200kb', type: 'application/json' }) as express.RequestHandler);
  r.use('/auth', rateLimit(db, 30, 60_000, 'auth', 'Too many sign-in attempts. Wait a minute and try again.'), authRouter);

  r.get('/config', (_req, res) => {
    res.json({ auth: config.firebase ? 'firebase' : 'demo', ai: config.geminiKey ? 'gemini' : 'local',
      model: config.geminiKey ? config.embedModel : 'vocabulary matching', database: db.kind, firebase: config.firebase } satisfies AppConfig);
  });
  r.get('/me', auth, (req, res) => { res.json(req.user); });
  r.use('/bixu', bixuRouter(db, auth));
  r.use('/community', communityRouter(db, auth));

  // ---------- public archive ----------
  r.get('/facets', rateLimit(db, 120, 60_000, 'public-facets'), async (_req, res) => {
    const col = async (sql: string) => (await db.q(sql)).map((x) => x.v);
    res.json({
      domains: await col(`SELECT DISTINCT domain v FROM projects WHERE ${archiveFilter} ORDER BY 1`),
      events: await col(`SELECT DISTINCT e.name v FROM projects p JOIN hackathon_events e ON e.id=p.event_id WHERE ${archiveProjectFilter} ORDER BY 1`),
      years: await col(`SELECT DISTINCT year v FROM projects WHERE ${archiveFilter} ORDER BY 1 DESC`),
      achievements: await col(`SELECT DISTINCT achievement v FROM projects WHERE ${archiveFilter} ORDER BY 1`),
      states: await col(`SELECT DISTINCT state v FROM projects WHERE ${archiveFilter} AND state IS NOT NULL AND state <> '' ORDER BY 1`),
    });
  });
  r.get('/projects', rateLimit(db, 120, 60_000, 'public-projects'), async (req, res) => {
    const f = z.object({ q: z.string().max(200).default(''), domain: z.string().default(''), event: z.string().default(''),
      year: z.string().regex(/^\d{0,4}$/).default(''), achievement: z.string().default(''), state: z.string().max(100).default('') }).parse(req.query);
    const where: string[] = [], params: unknown[] = [];
    const add = (sql: (n: string) => string, v: unknown) => { params.push(v); where.push(sql(`$${params.length}`)); };
    if (f.q.trim()) add((n) => `(p.search @@ websearch_to_tsquery('english',${n}) OR p.title ILIKE '%'||${n}||'%' OR p.team_name ILIKE '%'||${n}||'%' OR p.college ILIKE '%'||${n}||'%' OR p.city ILIKE '%'||${n}||'%' OR p.state ILIKE '%'||${n}||'%')`, f.q.trim());
    if (f.domain) add((n) => `p.domain=${n}`, f.domain);
    if (f.event) add((n) => `e.name=${n}`, f.event);
    if (f.year) add((n) => `p.year=${n}`, Number(f.year));
    if (f.achievement) add((n) => `p.achievement=${n}`, f.achievement);
    if (f.state) add((n) => `p.state=${n}`, f.state);
    res.json(await db.q(`SELECT ${PROJECT_COLUMNS} FROM ${PROJECT_FROM} WHERE ${archiveProjectFilter} ${where.length ? `AND ${where.join(' AND ')}` : ''} ORDER BY p.year DESC, p.title`, params));
  });
  const project = async (slug: unknown) => {
    const [p] = await db.q<Project>(`SELECT ${PROJECT_COLUMNS} FROM ${PROJECT_FROM} WHERE p.slug=$1 AND ${archiveProjectFilter}`, [slug]);
    if (!p) throw new HttpError(404, 'Project not found');
    return p;
  };
  r.get('/projects/:slug', rateLimit(db, 120, 60_000, 'public-project-detail'), async (req, res) => { res.json(await project(req.params.slug)); });
  r.get('/projects/:slug/related', auth, rateLimit(db, 30, 60_000, 'related-projects'), async (req, res) => {
    const p = await project(req.params.slug);
    res.json(await findMatches(db, asIdea(p), p.id));
  });

  // ---------- idea checks ----------
  const loadCheck = async (q: Q, id: unknown) => {
    const [c] = await q('SELECT * FROM idea_checks WHERE id=$1', [id]);
    if (!c) throw new HttpError(404, 'Report not found');
    const rows = await q('SELECT detail FROM similarity_results WHERE check_id=$1 ORDER BY rank', [id]);
    return { id: c.id, idea: c.idea as Idea, mode: c.mode, model: c.model, notice: c.notice ?? undefined, coach: c.coach,
      createdAt: iso(c.created_at), matches: rows.map((x) => x.detail) };
  };
  r.post('/checks', auth, rateLimit(db, 12, 60_000, 'idea-checks', 'Too many idea checks. Wait a minute and try again.'), async (req, res) => {
    const idea = ideaSchema.parse(req.body);
    const { matches, mode, model, notice } = await findMatches(db, idea);
    const id = randomUUID(), uid = req.user!.id;
    res.status(201).json(await db.asUser(uid, async (q) => {
      await q('INSERT INTO idea_checks (id, user_id, idea, mode, model, notice) VALUES ($1,$2,$3,$4,$5,$6)', [id, uid, JSON.stringify(idea), mode, model, notice ?? null]);
      for (const [i, m] of matches.entries()) {
        await q('INSERT INTO similarity_results (check_id, user_id, project_id, rank, overall, category, detail) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [id, uid, m.project.id, i + 1, m.overall, m.category, JSON.stringify(m)]);
      }
      return loadCheck(q, id);
    }));
  });
  r.get('/checks/:id', auth, async (req, res) => { res.json(await db.asUser(req.user!.id, (q) => loadCheck(q, req.params.id))); });
  r.post('/checks/:id/coach', auth, rateLimit(db, 8, 60_000, 'idea-coach', 'Too many coach requests. Wait a minute and try again.'), async (req, res) => {
    const uid = req.user!.id;
    const report = await db.asUser(uid, (q) => loadCheck(q, req.params.id));
    let coach;
    if (config.geminiKey) {
      try { coach = await geminiCoach(report.idea, report.matches); }
      catch (e) {
        console.error('Gemini coach failed:', (e as Error).message);
        coach = { ...ruleCoach(report.idea, report.matches), notice: 'Gemini was unavailable, so these come from fixed rules. Try again later.' };
      }
    } else coach = ruleCoach(report.idea, report.matches);
    await db.asUser(uid, (q) => q('UPDATE idea_checks SET coach=$2 WHERE id=$1', [report.id, JSON.stringify(coach)]));
    res.json(coach);
  });

  r.get('/stats', auth, async (req, res) => {
    const [pub] = await db.q(`SELECT count(*)::int projects, count(DISTINCT event_id)::int events FROM projects WHERE ${archiveFilter}`);
    const byDomain = await db.q(`SELECT domain, count(*)::int count FROM projects WHERE ${archiveFilter} GROUP BY domain ORDER BY 2 DESC, 1`);
    const recentProjects = await db.q(`SELECT ${PROJECT_COLUMNS} FROM ${PROJECT_FROM} WHERE ${archiveProjectFilter} ORDER BY p.created_at DESC, p.year DESC, p.title LIMIT 5`);
    const own = await db.asUser(req.user!.id, async (q) => {
      const [c] = await q(`SELECT (SELECT count(*)::int FROM idea_checks) checks, (SELECT count(*)::int FROM saved_ideas) "savedIdeas"`);
      const recent = await q(`SELECT c.id, c.idea->>'title' title, s.overall top, s.category, c.created_at FROM idea_checks c
        JOIN similarity_results s ON s.check_id=c.id AND s.rank=1 ORDER BY c.created_at DESC LIMIT 5`);
      return { ...c, recentChecks: recent.map(({ created_at, ...x }) => ({ ...x, createdAt: iso(created_at) })) };
    });
    res.json({ ...pub, byDomain, recentProjects, ...own });
  });

  // ---------- private vault ----------
  const ownIdea = async (q: Q, id: unknown) => {
    const [i] = await q('SELECT * FROM saved_ideas WHERE id=$1', [id]);
    if (!i) throw new HttpError(404, 'Idea not found');
    return i;
  };
  const addVersion = async (q: Q, ideaId: string, uid: string, content: Idea, note: string) => {
    const [{ n }] = await q('SELECT coalesce(max(version),0)::int + 1 n FROM idea_versions WHERE idea_id=$1', [ideaId]);
    await q('INSERT INTO idea_versions (id, idea_id, user_id, version, content, note, content_hash) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [randomUUID(), ideaId, uid, n, JSON.stringify(content), note, sha256(JSON.stringify(content))]);
    await q('UPDATE saved_ideas SET title=$2, updated_at=now() WHERE id=$1', [ideaId, content.title]);
  };
  const detail = async (q: Q, id: unknown) => {
    const i = await ownIdea(q, id);
    const versions = await q('SELECT id, version, content, note, content_hash "contentHash", created_at FROM idea_versions WHERE idea_id=$1 ORDER BY version DESC', [id]);
    const members = await q('SELECT id, name, email, role FROM team_members WHERE team_id=$1 ORDER BY name', [i.team_id]);
    const documents = await q('SELECT id, filename, mime, size, sha256, created_at FROM uploaded_documents WHERE idea_id=$1 ORDER BY created_at DESC', [id]);
    const [pubRow] = i.published_project_id ? await q('SELECT slug FROM projects WHERE id=$1', [i.published_project_id]) : [];
    const dated = ({ created_at, ...x }: any) => ({ ...x, createdAt: iso(created_at) });
    return { id: i.id, title: i.title, createdAt: iso(i.created_at), updatedAt: iso(i.updated_at), publishedSlug: pubRow?.slug ?? null,
      consentAt: i.consent_at ? iso(i.consent_at) : null, versions: versions.map(dated), members, documents: documents.map(dated) };
  };
  const vault = <T>(req: express.Request, fn: (q: Q, uid: string) => Promise<T>) => db.asUser(req.user!.id, (q) => fn(q, req.user!.id));
  const note = z.string().trim().max(200).default('');

  r.get('/ideas', auth, async (req, res) => {
    res.json(await vault(req, async (q) => (await q(`SELECT i.id, i.title, i.updated_at, i.published_project_id IS NOT NULL published,
      (SELECT content->>'domain' FROM idea_versions v WHERE v.idea_id=i.id ORDER BY version DESC LIMIT 1) domain,
      (SELECT count(*)::int FROM idea_versions v WHERE v.idea_id=i.id) versions,
      (SELECT count(*)::int FROM uploaded_documents d WHERE d.idea_id=i.id) documents
      FROM saved_ideas i ORDER BY i.updated_at DESC`)).map(({ updated_at, ...x }) => ({ ...x, updatedAt: iso(updated_at) }))));
  });
  r.post('/ideas', auth, async (req, res) => {
    const idea = ideaSchema.parse(req.body.idea);
    res.status(201).json(await vault(req, async (q, uid) => {
      const id = randomUUID(), team = randomUUID();
      await q('INSERT INTO teams (id, user_id, name) VALUES ($1,$2,$3)', [team, uid, `${idea.title} team`]);
      await q('INSERT INTO saved_ideas (id, user_id, title, team_id) VALUES ($1,$2,$3,$4)', [id, uid, idea.title, team]);
      await addVersion(q, id, uid, idea, note.parse(req.body.note) || 'First saved version');
      return detail(q, id);
    }));
  });
  r.get('/ideas/:id', auth, async (req, res) => { res.json(await vault(req, (q) => detail(q, req.params.id))); });
  r.post('/ideas/:id/versions', auth, async (req, res) => {
    const idea = ideaSchema.parse(req.body.idea), id = req.params.id as string;
    res.status(201).json(await vault(req, async (q, uid) => {
      await ownIdea(q, id);
      await addVersion(q, id, uid, idea, note.parse(req.body.note) || 'Updated');
      return detail(q, id);
    }));
  });
  r.delete('/ideas/:id', auth, async (req, res) => {
    const i = await vault(req, async (q) => { const i = await ownIdea(q, req.params.id); await q('DELETE FROM saved_ideas WHERE id=$1', [i.id]); await q('DELETE FROM teams WHERE id=$1', [i.team_id]); return i; });
    if (i.published_project_id) await db.q('DELETE FROM projects WHERE id=$1 AND published_by=$2', [i.published_project_id, req.user!.id]);
    res.json({ ok: true });
  });

  r.post('/ideas/:id/members', auth, async (req, res) => {
    const m = memberSchema.parse(req.body);
    res.status(201).json(await vault(req, async (q, uid) => {
      const i = await ownIdea(q, req.params.id);
      await q('INSERT INTO team_members (id, team_id, user_id, name, email, role) VALUES ($1,$2,$3,$4,$5,$6)', [randomUUID(), i.team_id, uid, m.name, m.email, m.role]);
      return detail(q, i.id);
    }));
  });
  r.delete('/ideas/:id/members/:member', auth, async (req, res) => {
    res.json(await vault(req, async (q) => {
      const i = await ownIdea(q, req.params.id);
      await q('DELETE FROM team_members WHERE id=$1 AND team_id=$2', [req.params.member, i.team_id]);
      return detail(q, i.id);
    }));
  });

  r.post('/ideas/:id/documents', auth, rawFile, async (req, res) => {
    const filename = z.string().trim().min(1).max(200).parse(req.query.filename).replace(/[^\p{L}\p{N} ._()-]/gu, '_');
    const bytes = req.body as Buffer;
    if (!Buffer.isBuffer(bytes) || !bytes.length) throw new HttpError(400, 'The file is empty');
    res.status(201).json(await vault(req, async (q, uid) => {
      const i = await ownIdea(q, req.params.id);
      const [usage] = await q<{ fileCount: number; totalBytes: number }>(
        'SELECT count(*)::int AS "fileCount", coalesce(sum(size),0)::bigint AS "totalBytes" FROM uploaded_documents WHERE user_id=$1', [uid]);
      if (Number(usage.fileCount) >= 20) throw new HttpError(413, 'Your account can store up to 20 project files. Delete a file before uploading another.');
      if (Number(usage.totalBytes) + bytes.length > 25 * 1024 * 1024) throw new HttpError(413, 'Your account has reached its 25 MB project-file storage limit. Delete files before uploading more.');
      await q('INSERT INTO uploaded_documents (id, idea_id, user_id, filename, mime, size, sha256, bytes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [randomUUID(), i.id, uid, filename, 'application/octet-stream', bytes.length, sha256(bytes), bytes]);
      return detail(q, i.id);
    }));
  });
  const ownDoc = (req: express.Request) => vault(req, async (q) => {
    const [d] = await q('SELECT * FROM uploaded_documents WHERE id=$1', [req.params.id]);
    if (!d) throw new HttpError(404, 'Document not found');
    return d;
  });
  r.get('/documents/:id/download', auth, async (req, res) => {
    const d = await ownDoc(req);
    res.attachment(d.filename).type('application/octet-stream').send(Buffer.from(d.bytes));
  });
  // Without a file: re-hash the stored bytes. With a file: check that it is identical to the upload.
  r.post('/documents/:id/verify', auth, rawFile, async (req, res) => {
    const d = await ownDoc(req);
    const candidate = Buffer.isBuffer(req.body) && req.body.length ? (req.body as Buffer) : Buffer.from(d.bytes);
    const actual = sha256(candidate);
    res.json({ match: actual === d.sha256, expected: d.sha256, actual });
  });
  r.delete('/documents/:id', auth, async (req, res) => {
    const d = await ownDoc(req);
    res.json(await vault(req, async (q) => { await q('DELETE FROM uploaded_documents WHERE id=$1', [d.id]); return detail(q, d.idea_id); }));
  });

  // Publishing is the only path from the vault to the public index, and needs explicit consent.
  r.post('/ideas/:id/publish', auth, async (req, res) => {
    if (req.body?.consent !== true) throw new HttpError(400, 'Consent is required to publish');
    const uid = req.user!.id;
    const d = await vault(req, (q) => detail(q, req.params.id));
    if (d.publishedSlug) throw new HttpError(409, 'This idea is already published');
    const c = d.versions[0].content as Idea;
    const slug = `${slugify(c.title)}-${randomUUID().slice(0, 6)}`;
    await db.tx(async (q) => insertProject(q, {
      id: slug, slug, title: c.title, description: c.solution, problem: c.problem, audience: c.audience, features: c.features, tech: c.tech,
      domain: c.domain, event: 'Community submissions', year: new Date().getFullYear(), achievement: 'Unverified submission',
      team: req.user!.name, githubUrl: null, sourceUrl: null, isDemo: false,
    }, uid));
    res.json(await vault(req, async (q) => {
      await q('UPDATE saved_ideas SET consent_at=now(), published_project_id=$2 WHERE id=$1', [d.id, slug]);
      return detail(q, d.id);
    }));
  });
  r.delete('/ideas/:id/publish', auth, async (req, res) => {
    const i = await vault(req, (q) => ownIdea(q, req.params.id));
    if (i.published_project_id) await db.q('DELETE FROM projects WHERE id=$1 AND published_by=$2', [i.published_project_id, req.user!.id]);
    res.json(await vault(req, async (q) => { await q('UPDATE saved_ideas SET consent_at=NULL WHERE id=$1', [i.id]); return detail(q, i.id); }));
  });

  r.use(() => { throw new HttpError(404, 'Not found'); });
  return r;
}
